---
name: pen-design
description: "Use for a pen.dev canvas: designing or editing screens in an open .pen document, building or extending components and variants, binding tokens or variables, initializing or adopting the design contract, exporting or verifying frames."
metadata:
  version: 0.5.0
---

# Pen design

The pen MCP server and the docs it serves own tool names, `.pen` schema, execution syntax, and generation. This skill owns project conventions and the habits that keep a canvas sound. When the server's docs conflict with a detail here, follow the server and fix the stale line in `reference/mcp-notes.md`.

Local-only files live under `.pen-design/`: contract, documents, exports, snapshots.

`pen` below means `bun <skill-base-dir>/scripts/pen.ts`, where `<skill-base-dir>` holds this file. `<target>` is the scope name, code path, or `.pen` document the user named; omit it for the current directory.

## Steps

1. Resolve the contract: `pen context <target>`. An error that names the available scopes: ask which one owns the work, or add one with `reference/init.md`. Any other error: fix the contract line it names. Done when it prints `base:` or `contract: none`.
2. `contract: none`: read `reference/init.md` and write `.pen-design/PEN.md`, then rerun step 1. Done when `pen check` exits 0.
3. Read the contract files `context` listed, base first; a heading in an overlay replaces the whole base heading. Done when every listed file is read.
4. Connect to the pen MCP server: list its tools, read the skill docs it exposes (schema, execution, and the guide for this surface), and call `get_app_state` to identify the target document's `uri`. Done when docs are loaded and that `uri` is known. Server unreachable: stop and report it.
5. Read the branch reference below that matches the request before the first write.
6. Screens: run `pen screen <target>` and send its output to `execute`; create every screen with `Screen("Feature_Screen_State", "<breakpoint>", props)`, which sets the name, size and clip. Done when no screen size is typed by hand.
7. Finish: run `pen audit <target>` and send its output to `execute`. A breakpoint set that differs from the contract's `Required` needs the user's agreement first, then `--require A,B`. Done when it prints `AUDIT PASS`; otherwise report each remaining failure and why, and do not call the work done.

| Branch | Reference |
| --- | --- |
| Document imported or inherited, or missing the contract's tokens or components | `reference/adopt.md` |
| Building or extending a component, variant, or state set | `reference/components.md` |
| Any execute or MCP call fails, a schema detail is unclear, or a batch/headless run is ahead | `reference/mcp-notes.md` |

## Always on

**Bind the contract.** Bind to variables that exist in the contract's token source; when a value has none, add it at the source, not only on the canvas. The audit checks that a value is bound, not that it is the right token. Every node carries a role name, following the contract's `Naming`. Components live on the contract's components page and screens instance them. Themes named in contract `Rules` are carried on the tokens.

**Work the live canvas.** Build one visual unit per call, inspect the rendered result immediately, and say what landed and what is off. Re-read a node before editing it; keep the user's concurrent changes. Collect targets during the `Get` walk, then mutate. Save at coherent boundaries and report anything left only in memory. Three iterations on one issue without progress: stop and ask.

**Guard component instances.** Inside a reusable component, edit and add; retire a child by disabling it so instance overrides survive. Snapshot to `.pen-design/snapshots/` before headless or batch runs.

**Verify rendered truth.** Before reporting: `AUDIT PASS` from step 7; every planned state and theme captured; placeholders cleared; exports written per frame and read back. Code tokens win over canvas drafts. Report main frame and component names exact as in the document.
