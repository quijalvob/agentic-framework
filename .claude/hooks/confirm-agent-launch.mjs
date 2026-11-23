#!/usr/bin/env node
/**
 * PreToolUse hook: make the human confirm every subagent launch.
 *
 * Matches the Agent tool (formerly Task). Instead of letting the launch run automatically,
 * it returns permissionDecision "ask", so Claude Code shows a confirmation prompt with
 * the agent type and task description. The human approves or rejects it there.
 *
 * Fails open (exit 0, no output) if stdin can't be parsed, so a broken hook never
 * blocks the session silently.
 */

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

  const toolInput = input?.tool_input ?? {};
  const agent = toolInput.subagent_type || 'general-purpose';
  const description = toolInput.description || '(no description)';

  const output = {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'ask',
      permissionDecisionReason: `Launch agent "${agent}": ${description}. Approve only if the agent, feature and inputs are what you asked for.`,
    },
  };
  process.stdout.write(JSON.stringify(output));
  process.exit(0);
});
