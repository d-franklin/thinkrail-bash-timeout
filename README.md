# thinkrail-ext-bash-timeout

A ThinkRail extension that gives every `bash` tool call a **120-second default timeout** in both main chats and subagents.

It re-registers pi's built-in `bash` tool by name, keeping its schema and renderers, and fills `timeout: 120` whenever the model omits the `timeout` parameter. An explicit `timeout` in the call always wins. A command that exceeds its timeout is stopped and returns what it printed before stopping (`Command timed out after N seconds`).

## Layout

```
package.json        ThinkRail extension manifest (name: thinkrail-ext-bash-timeout, API 1.1, server-only)
server/index.ts     the server half: one factory registered as both `extensions` and `childExtensions`
.npmrc              omit=peer
```

No web half: the tool keeps pi's stock bash renderer, so there is no custom card.

## How it works

- **`extensions: [bashTimeout]`** — runs for every main chat. It calls `pi.registerTool({ ...createBashToolDefinition(...), name: "bash", ... })`; pi's tool registry applies extension tools after built-ins by name, so this replaces the built-in `bash`.
- **`childExtensions: [bashTimeout]`** — the same factory for delegated subagent children. ThinkRail loads it through `childInstalledExtensionFactories`; the pi package approach (`noExtensions: true` in `pi-delegation`) never reaches children.
- **Shell settings** — the wrapped `execute` rebuilds pi's bash tool with `createBashToolDefinition(ctx.cwd, { shellPath, commandPrefix })` read from `pi.getSettings()` per call, so `shellPath` and `shellCommandPrefix` still apply (expanding a leading `~`, as pi does).
- **Guidance for the model** — the tool description appends `(default timeout: 120s when omitted)`, the `timeout` parameter description says it defaults to 120 and can be raised, and a `promptGuidelines` entry tells the agent to pass e.g. `timeout: 600` when it expects a command to run longer.

## Install

Declare the folder in `~/.thinkrail/extensions.json` (ThinkRail watches that file and reloads); Settings → Extensions → **Add extension** does the same. The helper script from ThinkRail's `making-thinkrail-extensions` skill also works:

```sh
node <thinkrail-runtime>/skills/host/making-thinkrail-extensions/scripts/extensions.mjs add <folder>
```

On Linux, that helper lives inside ThinkRail's app bundle under `Resources/app/runtime/skills/host/making-thinkrail-extensions/scripts/extensions.mjs`.

Check the outcome in `~/.thinkrail/extensions/status.json` (`state: "loaded"`, `tools: ["bash"]`) or Settings → Extensions. To reload after editing: touch `package.json` or run the helper's `reload <folder>`.

No build step (server-only) and no `node_modules` needed: the host strips types and resolves `@earendil-works/pi-coding-agent` and `typebox` from its own copy.

## Change the timeout

The timeout is the `DEFAULT_TIMEOUT_SECONDS` constant at the top of `server/index.ts` (120). Edit it, then reload (`extensions.mjs reload <folder>`, or touch `package.json`). ThinkRail extension settings are boolean-only, so there is no numeric setting for this value.

## Uninstall

`extensions.mjs remove <folder>` undeclares the folder from `~/.thinkrail/extensions.json` and leaves the folder on disk; or switch the extension off in Settings → Extensions and delete the folder yourself.

## Scope and caveats

- Built-in subagents (`scout`, `worker`, `reviewer`, plan review) set `extensions: true`, so the child half loads. A user-defined subagent gets the timeout only when its definition sets `extensions: true` in its frontmatter.
- Chats open during install pick up the tool when their current turn ends; already-running child sessions are unaffected.
- If the vanilla pi package `@cad0p/pi-bash-timeout` is also installed, ThinkRail's inline extension loads after it and takes the `bash` name in main chats; disable the pi package in Settings → Extensions to keep a single owner.
- The timeout is a default, not a cap: a model call can pass a larger explicit `timeout`.

## Verified

On ThinkRail 0.7 with pi-coding-agent 1.11.0, using a projectless chat calling `{"command": "sleep 200"}` and no `timeout`:

- main chat: `Command timed out after 120 seconds` at +120 s;
- `worker` subagent (child transcript): `Command timed out after 120 seconds`, turn took 123 s total.
