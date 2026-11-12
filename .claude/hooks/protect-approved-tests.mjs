#!/usr/bin/env node
/**
 * PreToolUse hook: stop Claude and its subagents from changing approved tests.
 *
 * tests/ui/ and tests/api/ hold human-approved tests. Agents write to tests/generated/,
 * and a human promotes files from there. This hook blocks:
 *   - Write / Edit / MultiEdit / NotebookEdit on any path under tests/ui/ or tests/api/
 *   - Bash / PowerShell commands where one segment both names one of those folders
 *     and runs a file-changing command (mv, cp, rm, Move-Item, Set-Content, a `>` redirect, ...)
 *
 * Read-only commands such as `npx playwright test tests/ui` are allowed.
 * The shell check is a best-effort pattern match, not a sandbox.
 *
 * Exit code 2 blocks the tool call; stderr is shown to Claude as the reason.
 */
import path from 'node:path';

const PROTECTED = /(^|\/)tests\/(ui|api)(\/|$)/i;
const PROTECTED_IN_COMMAND = /(^|[\s"'=:/(])(\.\/)?tests\/(ui|api)(\/|\b)/i;

const WRITE_COMMANDS = new RegExp(
  '(^|[\\s;&|(])(' +
    [
      // POSIX
      'mv', 'cp', 'rm', 'rmdir', 'mkdir', 'touch', 'tee', 'truncate', 'ln', 'install', 'rsync', 'dd',
      'sed\\s+(-[a-z]*\\s+)*-i', 'perl\\s+(-[a-z]*\\s+)*-i',
      'git\\s+(mv|rm|checkout|restore|apply|stash|reset|clean)',
      // PowerShell cmdlets and aliases
      'move-item', 'copy-item', 'remove-item', 'rename-item', 'new-item', 'set-content', 'add-content',
      'clear-content', 'out-file', 'set-item', 'mi', 'cpi', 'ri', 'rni', 'ni', 'sc', 'ac',
      // cmd.exe
      'del', 'erase', 'move', 'copy', 'xcopy', 'robocopy', 'ren', 'rename', 'rd', 'md',
    ].join('|') +
    ')(?=$|[\\s;&|)])',
  'i',
);

// `>` or `>>` redirect whose target is inside a protected folder (ignores 2>&1 style dups).
const REDIRECT_INTO_PROTECTED = /(^|[^0-9&>])>{1,2}\s*["']?[^\s"';&|]*tests\/(ui|api)(\/|\b)/i;

function block(reason) {
  process.stderr.write(
    `Blocked by .claude/hooks/protect-approved-tests.mjs: ${reason}\n` +
      'tests/ui/ and tests/api/ hold human-approved tests. Write to tests/generated/ instead; ' +
      'a human promotes approved files (see CLAUDE.md).\n',
  );
  process.exit(2);
}

function toSlashes(p) {
  return p.replace(/\\/g, '/');
}

/** On Windows, turn Git Bash / MSYS paths (`/c/Users/...`) into `C:/Users/...`. */
function fromMsys(p) {
  if (process.platform !== 'win32') return p;
  return p.replace(/^\/([a-zA-Z])(\/|$)/, (_, drive, sep) => `${drive.toUpperCase()}:${sep || '/'}`);
}

function checkFilePath(filePath, cwd, projectDir) {
  const absolute = path.resolve(fromMsys(cwd), fromMsys(filePath));
  const relative = toSlashes(path.relative(projectDir, absolute));
  if (!relative.startsWith('..') && PROTECTED.test(relative)) {
    block(`refusing to modify ${relative}.`);
  }
}

function checkCommand(command) {
  const normalized = toSlashes(command);
  // Judge each segment of a chain or pipe on its own, so that
  // `npx playwright test tests/ui && rm -rf test-results` is still allowed.
  const segments = normalized.split(/&&|\|\||[;|\n]/);
  for (const segment of segments) {
    if (!PROTECTED_IN_COMMAND.test(segment)) continue;
    if (WRITE_COMMANDS.test(segment) || REDIRECT_INTO_PROTECTED.test(segment)) {
      block(`refusing to run a file-changing command on tests/ui or tests/api: \`${segment.trim()}\``);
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
    process.exit(0); // Not our input; don't break the session.
  }

  const toolInput = input.tool_input ?? {};
  const cwd = input.cwd || process.cwd();
  const projectDir = fromMsys(process.env.CLAUDE_PROJECT_DIR || cwd);

  switch (input.tool_name) {
    case 'Write':
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit': {
      const filePath = toolInput.file_path ?? toolInput.notebook_path;
      if (typeof filePath === 'string') checkFilePath(filePath, cwd, projectDir);
      break;
    }
    case 'Bash':
    case 'PowerShell': {
      if (typeof toolInput.command === 'string') checkCommand(toolInput.command);
      break;
    }
  }
  process.exit(0);
});
