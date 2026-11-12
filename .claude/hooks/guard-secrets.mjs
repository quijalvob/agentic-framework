#!/usr/bin/env node
/**
 * PreToolUse hook: keep secrets out of Claude's context and out of the repo.
 *
 * Blocks Claude and every subagent from:
 *   1. Reading, writing or searching secret files with the file tools (Read, Write, Edit,
 *      MultiEdit, NotebookEdit, Grep): .env and .env.* (except .env.example/.sample/.template),
 *      anything under .auth/, and key files (*.pem, *.key, *.p12, *.pfx, id_rsa, id_ed25519, ...).
 *   2. Shell commands (Bash, PowerShell) that touch those files, except harmless existence
 *      checks (ls, dir, Test-Path, test, git check-ignore, git status, git ls-files).
 *   3. Shell commands that dump or name secret environment variables
 *      (printenv, env, Get-ChildItem env:, $env:ADMIN_PASSWORD, process.env.X_TOKEN, ...).
 *   4. Writing a real secret into a file or a command: any password/secret/token/key value
 *      from .env, plus well-known credential formats (JWTs, GitHub/AWS/Anthropic/Slack tokens,
 *      private keys). Fake passwords used in negative tests are fine.
 *
 * The secret value itself is never printed. Exit code 2 blocks the call; stderr is the reason.
 * Pattern-based, best effort: it is a guard rail, not a sandbox.
 */
import fs from 'node:fs';
import path from 'node:path';

const ALLOWED_ENV_FILES = /^\.env\.(example|sample|template)$/i;
const SECRET_BASENAMES = /^(id_rsa|id_dsa|id_ecdsa|id_ed25519)(\.pub)?$/i;
const SECRET_EXTENSIONS = /\.(pem|key|p12|pfx|jks|keystore)$/i;
const SECRET_KEY_NAME = /(PASS(WORD)?|PWD|SECRET|TOKEN|API_?KEY|PRIVATE_?KEY|CREDENTIAL)/i;
const SECRET_VAR_IN_COMMAND = /\b[A-Z0-9_]*(PASSWORD|PASSWD|SECRET|TOKEN|API_?KEY|PRIVATE_?KEY)[A-Z0-9_]*\b/;
const ENV_DUMP = /^\s*(printenv|env|export\s+-p|declare\s+-x|set)\s*$|\b(Get-ChildItem|gci|dir|ls)\s+env:|\[Environment\]::GetEnvironmentVariables/i;

const CREDENTIAL_PATTERNS = [
  ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['a login token (JWT)', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
  ['a GitHub token', /\b(gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,})\b/],
  ['an AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['an Anthropic API key', /\bsk-ant-[A-Za-z0-9_-]{20,}/],
  ['a Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
];

// Commands that only check that a file exists or is ignored, without reading it.
const SAFE_COMMANDS = /^\s*(ls|dir|test|\[|Test-Path|git\s+(check-ignore|status|ls-files))(\s|$)/i;

function block(reason) {
  process.stderr.write(
    `Blocked by .claude/hooks/guard-secrets.mjs: ${reason}\n` +
      'Secrets live in .env and .auth/ and must never be read into the conversation or written into files. ' +
      'Code reads them at runtime through utils/env.ts; test cases and reports describe them ("valid admin password from .env") instead of quoting them.\n',
  );
  process.exit(2);
}

const toSlashes = (p) => p.replace(/\\/g, '/');

function isSecretPath(p) {
  if (!p) return false;
  const clean = toSlashes(String(p).trim().replace(/^["'`]+|["'`]+$/g, ''));
  if (!clean) return false;
  const parts = clean.split('/').filter(Boolean);
  const base = parts.at(-1) ?? '';
  if (parts.some((seg) => seg.toLowerCase() === '.auth')) return true;
  if (/^\.env(\..+)?$/i.test(base) && !ALLOWED_ENV_FILES.test(base)) return true;
  if (/\.env$/i.test(base) && base.length > 4 && !ALLOWED_ENV_FILES.test(base)) return true; // e.g. local.env
  return SECRET_BASENAMES.test(base) || SECRET_EXTENSIONS.test(base);
}

/** Password/secret/token values from .env, so we can recognise them without printing them. */
function loadSecretValues(projectDir) {
  const values = [];
  for (const name of ['.env', '.env.local']) {
    let text;
    try {
      text = fs.readFileSync(path.join(projectDir, name), 'utf8');
    } catch {
      continue;
    }
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (!m || !SECRET_KEY_NAME.test(m[1])) continue;
      const value = m[2].trim().replace(/^(['"])(.*)\1$/, '$2');
      if (value.length >= 6) values.push({ key: m[1], value });
    }
  }
  return values;
}

function checkTextForSecrets(text, where, secretValues) {
  if (typeof text !== 'string' || !text) return;
  for (const { key, value } of secretValues) {
    if (text.includes(value)) block(`${where} contains the value of ${key} from .env.`);
  }
  for (const [label, pattern] of CREDENTIAL_PATTERNS) {
    if (pattern.test(text)) block(`${where} contains what looks like ${label}.`);
  }
}

function checkCommand(command, secretValues) {
  checkTextForSecrets(command, 'This command', secretValues);
  const segments = toSlashes(command).split(/&&|\|\||[;|\n]/);
  for (const segment of segments) {
    if (ENV_DUMP.test(segment)) block(`\`${segment.trim()}\` would print environment variables.`);
    if (SECRET_VAR_IN_COMMAND.test(segment)) {
      block(`\`${segment.trim()}\` refers to a secret variable (${segment.match(SECRET_VAR_IN_COMMAND)[0]}).`);
    }
    const tokens = segment.split(/[\s"'`=<>()]+/).filter(Boolean);
    const touched = tokens.find(isSecretPath);
    if (touched && !SAFE_COMMANDS.test(segment)) {
      block(`\`${segment.trim()}\` touches the secret file ${touched}.`);
    }
  }
}

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => (raw += chunk));
process.stdin.on('end', () => {
  let input;
  try {
    input = JSON.parse(raw || '{}');
  } catch {
    process.exit(0);
  }
  const t = input.tool_input ?? {};
  const projectDir = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const secretValues = loadSecretValues(projectDir);

  switch (input.tool_name) {
    case 'Read':
      if (isSecretPath(t.file_path)) block(`refusing to read ${toSlashes(t.file_path)}.`);
      break;
    case 'Write':
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit': {
      const target = t.file_path ?? t.notebook_path;
      if (isSecretPath(target)) block(`refusing to write ${toSlashes(target)}.`);
      const texts = [t.content, t.new_string, t.new_source, ...(Array.isArray(t.edits) ? t.edits.map((e) => e?.new_string) : [])];
      for (const text of texts) checkTextForSecrets(text, `The new content for ${toSlashes(String(target))}`, secretValues);
      break;
    }
    case 'Grep':
      if (isSecretPath(t.path)) block(`refusing to search ${toSlashes(t.path)}.`);
      if (typeof t.glob === 'string' && /(^|[/{,*])\.env|\.auth|\.(pem|key|p12|pfx)\b/i.test(t.glob) && !/\.env\.(example|sample|template)/i.test(t.glob)) {
        block(`refusing to search secret files (glob ${t.glob}).`);
      }
      break;
    case 'Bash':
    case 'PowerShell':
      if (typeof t.command === 'string') checkCommand(t.command, secretValues);
      break;
  }
  process.exit(0);
});
