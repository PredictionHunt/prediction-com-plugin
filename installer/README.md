# Prediction.com MCP setup

This one-time setup tool connects your clients to https://mcp.prediction.com/mcp.
The server runs at Prediction.com. You do not need a local server or API key.
This tool only registers the server. If you already installed the Prediction.com
plugin with research skills, use its connection instead of adding a second one.

## Usage after publication

Requires Node.js 22 or newer and npm. Inspect the plan first.

```sh
npx @prediction-com/mcp add --dry-run
npx @prediction-com/mcp add
npx @prediction-com/mcp status
npx @prediction-com/mcp remove
```

Enter one or more client IDs separated by commas. Review the displayed paths
before confirming. Press Enter at either prompt to cancel. Explicit selection
works even if the client has never run. For example, use
`add --client codex,cursor`. Use `--no-login` to skip sign-in prompts.
For unattended setup or removal, supply both `--client` and `--yes`.
This skips confirmation and interactive login. Status and dry runs are local.

| ID | User configuration | Sign in |
| --- | --- | --- |
| claude | ~/.claude.json or $CLAUDE_CONFIG_DIR/.claude.json | Run /mcp in Claude Code and choose prediction |
| codex | ~/.codex/config.toml or $CODEX_HOME/config.toml | Run codex mcp login prediction |
| cursor | ~/.cursor/mcp.json | Enable prediction in MCP settings and choose Connect |
| vscode | ~/.copilot/mcp-config.json or $COPILOT_HOME/mcp-config.json | Run MCP: List Servers, select prediction, then Authenticate |

The VS Code target uses the current shared Copilot profile. Other apps using
that profile may see the same registration. For older releases, use the
[client guides](https://prediction.com/api/docs/mcp). Restart clients if needed.

Interactive setup offers to run the installed Claude Code or Codex login
command when a native executable is available. Check its displayed path first.
The client opens the browser and stores tokens. If the executable is unavailable
or only a Windows command shim exists, follow the manual instructions above.
A failed login leaves setup intact. Repeat add to retry. Search for Fed decision
markets and ask for live prices to verify account access.

## Changes and recovery

The installer reads the selected user configs locally and edits only the
prediction registration. It checks for conflicts before writing and replaces
each file atomically. Close other config editors first. Multiple files do not
form a transaction. If a write fails, run status and remove only newly added
entries. Removal leaves empty containers in place and does not revoke tokens.
Sign out in each client to disconnect. Review customized entries in the client
before modifying them manually.

## Development

From this directory run `npm ci`, `npm test`, then `npm run test:packed`.
Use `node cli.js add --dry-run` to preview a checkout. The packed test installs
a local tarball into a temporary profile. No publishing or real login occurs.
Before publishing, verify browser consent, cancellation and a live price query
in each target client. Use a separate test account and profile.
