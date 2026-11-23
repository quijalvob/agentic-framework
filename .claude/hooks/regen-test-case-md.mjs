#!/usr/bin/env node
/**
 * PostToolUse hook: regenerate docs/test-cases/md/<feature>.md after a test-case CSV changes.
 *
 * Matches Write/Edit/MultiEdit. When the edited file is docs/test-cases/csv/*.csv, it runs
 * `node tools/csv-to-md.mjs <csv-path>` (see docs/conventions.md section 1a and
 * docs/adr/002 and 003). The CSV is the source of truth; the .md
 * is a generated view that nobody edits by hand.
 *
 * - Success: exit 0 and tell the agent the .md was regenerated (additionalContext).
 * - Generator failure (e.g. malformed CSV): exit 2 so the generator's stderr is fed back
 *   to the agent that wrote the CSV, which can then fix it. The old .md is left untouched.
 * - Not a test-case CSV, or unparseable input: exit 0 silently (fail open).
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => (raw += chunk));
process.stdin.on('end', () => {
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    process.exit(0);
  }

  const filePath = input?.tool_input?.file_path;
  if (typeof filePath !== 'string' || filePath === '') process.exit(0);

  const projectDir = process.env.CLAUDE_PROJECT_DIR || input?.cwd || process.cwd();
  const rel = path.relative(path.resolve(projectDir), path.resolve(filePath)).split(path.sep).join('/');
  if (!/^docs\/test-cases\/csv\/[^/]+\.csv$/i.test(rel)) process.exit(0);

  const generator = path.join(projectDir, 'tools', 'csv-to-md.mjs');
  const result = spawnSync(process.execPath, [generator, path.resolve(filePath)], {
    cwd: projectDir,
    encoding: 'utf8',
    timeout: 25000,
  });

  if (result.error || result.status !== 0) {
    const detail = (result.stderr || '').trim() || result.error?.message || `exit code ${result.status}`;
    process.stderr.write(
      `Regenerating the Markdown view for ${rel} failed, so the .md was not updated.\n${detail}\n` +
        'Fix the CSV (13 columns, exact header, one row per step) so the view can be regenerated.\n',
    );
    process.exit(2);
  }

  const summary = (result.stdout || '').trim() || `${rel.replace(/\.csv$/i, '.md')} regenerated`;
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PostToolUse',
        additionalContext: `Generated view updated: ${summary}. Never edit the .md by hand.`,
      },
    }),
  );
  process.exit(0);
});
