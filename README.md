# glm-cc-plugin-codex

Use GLM-CC from inside Codex.

`glm-cc-plugin-codex` is a local fork of Sendbird's Codex plugin that runs inside Codex and lets you use Claude Code against Z.AI's Anthropic-compatible endpoint for review, rescue, and tracked background workflows.

This repository is maintained by Sendbird and follows the overall shape of [openai/codex-plugin-cc](https://github.com/openai/codex-plugin-cc), but in the opposite direction: Codex hosts the plugin and delegates work to Claude Code.

## What You Get

- `$glm-cc:review` for a normal read-only Claude Code review
- `$glm-cc:adversarial-review` for a steerable challenge review
- `$glm-cc:rescue`, `$glm-cc:status`, `$glm-cc:result`, and `$glm-cc:cancel` to delegate work and manage tracked jobs
- `$glm-cc:setup` to verify Claude Code readiness, hook installation, and review-gate state

## How This Differs From Upstream

The goal is to stay close to the upstream OpenAI plugin's UX, but Claude Code and Codex expose different runtime surfaces.

| Topic | `openai/codex-plugin-cc` | This repository |
| --- | --- | --- |
| Host app | Claude Code hosts the plugin | Codex hosts the plugin |
| User command surface | Claude slash commands such as `/codex:review` | Codex skills such as `$glm-cc:review` |
| Delegated runtime | Codex app-server + broker | Fresh `claude -p` subprocess per invocation |
| Review gate subject | Reviews the previous Claude response before Claude stops | Reviews the previous Codex response before Codex stops |
| Rescue path | Plugin-local Codex rescue agent inside Claude | Built-in Codex subagent forwarding path |
| Model / effort flags | Codex model names and Codex effort controls | Claude model names and Claude effort values: `low`, `medium`, `high`, `max` |

## Where This Goes Further

In addition to mirroring the upstream command surface, this repository adds a few implementation-focused optimizations:

- The stop-time review gate computes a turn baseline and skips Claude review entirely when the most recent Codex turn made no net edits, which helps avoid unnecessary token spend.
- Nested helper sessions suppress stop-time review and unread-result prompts, so the review gate stays attached to the user-facing Codex thread instead of recursive child runs.
- Background Claude jobs track unread/viewed state and session ownership, which makes `$glm-cc:status`, `$glm-cc:result`, and follow-up rescue flows safer for concurrent work.
- The installer is idempotent and manages the personal marketplace entry and hooks together, so install and reinstall are a single step.

## Requirements

- Codex with hook support
- Node.js 18 or later
- Claude Code CLI installed
- `~/.zai.env` present with `ZAI_API_KEY=...`

## Install

Use the local-checkout install path below. It installs the plugin into `~/.codex/plugins/glm-cc`, creates or updates `~/.agents/plugins/marketplace.json`, enables `glm-cc@local-plugins` in `~/.codex/config.toml`, and installs Codex hooks.

### Shell Script

```bash
curl -fsSL "https://raw.githubusercontent.com/rota2000/glm-cc-plugin-codex/main/scripts/install.sh" | bash
```

### Update

Rerun the install command. The installer is safe to run again and will refresh the installed copy in place.

```bash
curl -fsSL "https://raw.githubusercontent.com/rota2000/glm-cc-plugin-codex/main/scripts/install.sh" | bash
```

### Uninstall

```bash
curl -fsSL "https://raw.githubusercontent.com/rota2000/glm-cc-plugin-codex/main/scripts/uninstall.sh" | bash
```

### Manual Install

If you want to work from a local checkout instead of the one-shot installer:

```bash
mkdir -p ~/.codex/plugins
git clone https://github.com/rota2000/glm-cc-plugin-codex.git ~/.codex/plugins/glm-cc
cd ~/.codex/plugins/glm-cc
node scripts/local-plugin-install.mjs install --plugin-root ~/.codex/plugins/glm-cc
```

If Claude Code is not installed yet:

```bash
npm install -g @anthropic-ai/claude-code
```

Then run:

```text
$glm-cc:setup
```

After install, you should see:

- the `$glm-cc:*` skills listed in Codex
- the `~/.zai.env` configuration detected by `$glm-cc:setup`

One simple first run is:

```text
$glm-cc:review --background
$glm-cc:status
$glm-cc:result
```

## Usage

### `$glm-cc:review`

Runs a normal Claude Code review on your current work.

Use it when you want:

- a review of your current uncommitted changes
- a review of your branch compared to a base branch like `main`

It supports `--base <ref>`, `--scope <auto|working-tree|branch>`, `--wait`, `--background`, and `--model <model>`.

Examples:

```text
$glm-cc:review
$glm-cc:review --base main
$glm-cc:review --background
```

This command is read-only. When run in the background, use `$glm-cc:status` to check progress and `$glm-cc:cancel` to stop it.

### `$glm-cc:adversarial-review`

Runs a steerable review that questions the chosen implementation and design.

Use it when you want:

- a review before shipping that challenges the direction, not just the code details
- review focused on design choices, tradeoffs, hidden assumptions, and alternative approaches
- pressure-testing around specific risk areas like auth, data loss, rollback, race conditions, or reliability

It uses the same target selection as `$glm-cc:review`, including `--base <ref>`, and also accepts extra focus text after the flags.

Examples:

```text
$glm-cc:adversarial-review
$glm-cc:adversarial-review --base main challenge whether this was the right caching and retry design
$glm-cc:adversarial-review --background look for race conditions and question the chosen approach
```

This command is read-only. It does not fix code.

### `$glm-cc:rescue`

Hands a task to Claude Code through the built-in Codex rescue forwarding path.

Use it when you want Claude Code to:

- investigate a bug
- try a fix
- continue a previous Claude task
- take a cheaper or faster pass with a smaller Claude model

It supports `--background`, `--wait`, `--resume`, `--resume-last`, `--fresh`, `--write`, `--model <model>`, `--effort <low|medium|high|max>`, and `--prompt-file <path>`.

Examples:

```text
$glm-cc:rescue investigate why the tests started failing
$glm-cc:rescue fix the failing test with the smallest safe patch
$glm-cc:rescue --resume apply the top fix from the last run
$glm-cc:rescue --model sonnet --effort medium investigate the flaky integration test
$glm-cc:rescue --background investigate the regression
```

### `$glm-cc:status`

Shows running and recent Claude Code jobs for the current repository.

Examples:

```text
$glm-cc:status
$glm-cc:status task-abc123
```

### `$glm-cc:result`

Shows the final stored Claude Code output for a finished job.

When available, it also includes the Claude session ID so you can reopen that run directly with:

```bash
claude --resume <session-id>
```

Examples:

```text
$glm-cc:result
$glm-cc:result task-abc123
```

### `$glm-cc:cancel`

Cancels an active background Claude Code job.

Examples:

```text
$glm-cc:cancel
$glm-cc:cancel task-abc123
```

### `$glm-cc:setup`

Checks whether Claude Code is installed and authenticated.

It also verifies:

- hook installation
- current review-gate state for this workspace

#### Enabling Review Gate

```text
$glm-cc:setup --enable-review-gate
$glm-cc:setup --disable-review-gate
```

When the review gate is enabled, the plugin uses a `Stop` hook to run a targeted Claude Code review based on Codex's previous response. If that review finds issues, the stop is blocked so Codex can address them first.

> [!WARNING]
> The review gate can create a long-running Codex/Claude loop and may drain usage limits quickly. Only enable it when you plan to actively monitor the session.

## Typical Flows

### Review Before Shipping

```text
$glm-cc:review --background
$glm-cc:status
$glm-cc:result
```

### Challenge A Design Choice

```text
$glm-cc:adversarial-review --background question the retry, rollback, and caching strategy
```

### Hand A Problem To Claude Code

```text
$glm-cc:rescue fix the failing test with the smallest safe patch
```

### Continue A Previous Claude Task

```text
$glm-cc:rescue --resume apply the top fix from the last run
```

## License

Apache-2.0
