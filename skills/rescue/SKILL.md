---
name: rescue
description: 'Delegate a substantial diagnosis, implementation, or follow-up task to Claude Code through the tracked-job runtime. Args: --background, --wait, --resume, --resume-last, --fresh, --write, --model <model>, --effort <low|medium|high|max>, --prompt-file <path>, [task text]. Use for deeper work, not for standard review or quick local questions.'
---

# GLM-CC Rescue

By default, hand this skill off through Codex's built-in `default` subagent.
Do not answer the request inline in the main Codex thread.
Spawn exactly one rescue forwarding subagent whose only job is to run one companion `task` command and return that stdout unchanged.
Foreground rescue responses must be that subagent's output verbatim.

Use this skill when the user wants Claude Code to investigate, implement, or continue substantial work in this repository.

Resolve `<plugin-root>` as two directories above this skill file. The companion entrypoint is:
`node "<plugin-root>/scripts/claude-companion.mjs" task ...`

Raw slash-command arguments:
`$ARGUMENTS`

Supported arguments: `--background`, `--wait`, `--resume`, `--resume-last`, `--fresh`, `--write`, `--model <model>`, `--effort <low|medium|high|max>`, `--prompt-file <path>`, plus free-text task text

Main-thread routing rules:
- If the user explicitly invoked `$glm-cc:rescue` or `Claude Code Rescue`, do not keep the work in the main Codex thread. Delegate it.
- If the user did not supply a task, ask what Claude Code should investigate or fix.
- Treat `--background` and `--wait` as execution controls, not task text.
- `--background` and `--wait` are Codex-side execution controls only. Never forward either flag to `claude-companion.mjs task`.
- The main Codex thread owns that execution-mode choice. It decides whether to wait for the subagent. The child subagent must never reinterpret those flags as companion flags.
- Treat `--model`, `--effort`, `--resume`, `--resume-last`, `--fresh`, and `--prompt-file` as runtime or routing controls, not task text.
- If the user task text itself begins with a slash command such as `/simplify`, `/fix`, or `/review`, treat that slash command as literal Claude Code task text to be forwarded unchanged. Do not execute or reinterpret it in the parent Codex thread.
- `--model` selects the Claude model for the companion `task` command only. It does not select the Codex subagent model.
- If the user explicitly passed `--background`, run the rescue subagent in the background.
- If the user explicitly passed `--wait`, run in the foreground.
- If neither flag is present and the rescue request is small, clearly bounded, or likely to finish quickly, prefer foreground.
- If neither flag is present and the request looks complicated, open-ended, multi-step, or likely to keep Claude Code running for a while, prefer background execution for the subagent.
- This size-and-scope heuristic belongs to the main Codex thread. The child subagent does not get to override it.
- If `--resume` or `--resume-last` is present without `--wait`, and the new instruction is substantial, open-ended, or likely to take more than a quick follow-up, the main thread should usually prefer background execution for the subagent. Keep that as a parent-side choice only. Do not inject `--background` into the child request or the companion command.
- Default to `--write` unless the user explicitly wants read-only behavior or only review, diagnosis, or research without edits.
- If `--resume` or `--resume-last` is present, continue the latest tracked Claude Code task. If `--fresh` is present, start a new task.
- If none of `--resume`, `--resume-last`, or `--fresh` is present, first run:
  `node "<plugin-root>/scripts/claude-companion.mjs" task-resume-candidate --json`
- If that helper reports `available: true`, ask the user once whether to continue the current Claude Code thread or start a new one.
- Use exactly these two choices:
  - `Continue current Claude Code thread`
  - `Start a new Claude Code thread`
- If the user's wording is clearly a follow-up such as "continue", "keep going", "resume", "apply the top fix", or "dig deeper", recommend `Continue current Claude Code thread` first.
- Otherwise recommend `Start a new Claude Code thread` first.
- If the user chooses continue, add `--resume` before spawning the subagent.
- If the user chooses a new thread, add `--fresh` before spawning the subagent.
- If the helper reports `available: false`, do not ask. Delegate normally.
- Do not inspect the repo, do the task yourself, poll job status, or summarize the result in the same turn.

Subagent launch:
- By default, use Codex's `spawn_agent` tool with `agent_type: "default"`.
- If a legacy request still includes `--builtin-agent`, treat it as a compatibility alias for the default built-in path. It should not change behavior.
- The built-in rescue path must set `model: "gpt-5.4"` and `reasoning_effort: "medium"` on `spawn_agent` so the transient forwarding child stays cheap and predictable.
- Remove `--background` and `--wait` before spawning the subagent. Those flags control only whether the main thread waits on the subagent.
- Pass only the routing and task arguments that actually belong to `claude-companion.mjs task`.
- If the free-text task begins with `/`, preserve it verbatim in the spawned subagent request. Do not strip the slash or rewrite it into a local Codex command.
- Add the internal `--quiet-progress` flag for foreground rescue forwarding so the child subagent sees only the final companion stdout instead of streaming progress chatter.
- Add an internal `--owner-session-id <parent-session-id>` routing flag when spawning the subagent so tracked Claude Code jobs stay attached to the user-facing parent session for `$glm-cc:status` / `$glm-cc:result`.
- Add an internal companion routing flag that reflects whether the user will see this result in the current turn:
  - Foreground rescue must add `--view-state on-success`
  - Background rescue must add `--view-state defer`
- Any user-supplied `--model` flag is for the Claude companion only and must be forwarded unchanged to `task`.
- For the built-in rescue path, the parent thread owns prompt shaping. The built-in child should stay a pure executor.
- If the built-in rescue request is vague, chatty, or a follow-up, the parent may tighten only the task text before composing the exact companion command.
- Use the `task-prompt-shaping` internal rules as guidance for that parent-side tightening:
  - preserve user intent and add no new repo facts
  - prefer a short delta instruction for resume follow-ups
  - when helpful, use compact blocks such as `<task>`, `<output_contract>`, and `<default_follow_through_policy>`
  - do not add more words than value for already-clear requests
- Parent-side shaping should be conservative and specific:
  - If the request is already concrete, keep it literal.
  - If the request refers to earlier work, rewrite it into a short delta that names the next thing Claude Code should change or inspect.
  - If the user asks for "fix it", "keep going", or similar follow-ups, make the next objective explicit without inventing repo facts.
  - If the user asks in mixed language, preserve the language mix and only tighten the execution intent.
  - If the user implies an output format, make that output contract explicit instead of broadening the task.
- For the built-in rescue path, parent-side shaping must happen before the command is handed to the child. The child must not do an additional interpretation pass.
- If the user is not satisfied with a built-in rescue result, the parent should treat the next rescue request as a follow-up and prefer `--resume` or `--resume-last` with a short delta instruction when a resumable Claude Code session exists.
- The built-in rescue path must use a compact strict forwarding message. It must:
  - identify the child as a transient forwarding worker for Claude Code rescue
  - include exactly one shell command to run
  - tell the child to return only that command's stdout text exactly, with no preamble, summary, code fence, trimming, normalization, or punctuation changes
  - tell the child not to inspect the repository, read files, grep, or do the task directly
  - tell the child not to reinterpret routing flags that were already resolved by the parent
  - tell the child to copy the resolved rescue task text byte-for-byte into that exact command after parent-side routing flags are removed
  - explicitly forbid appending terminal punctuation, adding quotes, dropping prefixes such as `completed:`, or stripping leading slash commands such as `/simplify`
  - include one short exact-output example such as `completed:/simplify make the output compact`
  - say that auth/setup failures from the companion must be returned unchanged

Execution:
- Foreground: spawn the rescue subagent, wait for it to finish, and return its stdout.
- Background: spawn the rescue subagent without waiting for it in this turn. The subagent still runs the companion `task` command in the foreground inside its own thread. Background here describes only the parent thread's wait behavior.

Output:
- Foreground: return the subagent's companion stdout exactly as-is. Do not paraphrase, summarize, or add commentary before or after it.
- Background: do not wait for the subagent output. After launching it, tell the user `Claude Code rescue started in the background. Check $glm-cc:status for progress.` You may also mention `$glm-cc:result` once a job finishes.
- If the companion reports missing setup or authentication, direct the user to `$glm-cc:setup`.
