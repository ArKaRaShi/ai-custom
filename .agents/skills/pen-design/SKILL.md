---
name: pen-design
description: "Use when working on a pen.dev canvas: designing a screen or design system, editing nodes in an open .pen document, changing tokens or components, adopting an imported or inherited canvas, or exporting and handing off a design to code."
metadata:
  version: 0.2.0
---

# Pen design

The pen MCP server and the docs it serves own tool names, `.pen` schema, execution syntax, and generation. This skill owns project conventions and the habits that keep a canvas sound, stated as principles that outlast a server update. When the server's current docs conflict with an API detail here, follow the server and say the note is stale.

Local-only files live under `.pen-design/`: contract, documents, exports, snapshots.

## Setup

1. Resolve the contract: `bun <skill-base-dir>/scripts/context.ts <target>` — `<target>` is the scope name, code path, or `.pen` document the user named; omit it for the current directory. `<skill-base-dir>` holds this file. Done when it prints `base:` or `contract: none`.
2. `contract: none`: read `reference/init.md` and write `.pen-design/PEN.md`, then rerun step 1. Done when `bun <skill-base-dir>/scripts/check.ts` exits 0.
3. Read the contract files `context` listed, base first; a heading in an overlay replaces the same base heading. Done when both are read before the first write.
4. Connect to the pen MCP server: list its tools and read the skill docs it exposes (schema, execution, and the guide for this surface). Done when the docs are loaded and the server reports the open document. Without the server, stop and tell the user.
5. If the document is imported or inherited and lacks the contract's tokens or components, read `reference/adopt.md` before designing. Done when audit counts exist or the document already matches the contract.

## Principles

**One token source.** Code tokens or the contract's named source decide values; the canvas mirrors them. Every rendered fill, stroke, text colour, spacing, radius, and type size binds a variable — a new literal or alpha-baked hex is a finding, fixed at the source. Colour themes carry both modes on the token when the contract requires themes.

**Names are roles.** Components take PascalCase role names (`PrimaryButton`, `EmailField`), never tags (`div`, `button`) or appearance. Screens follow the contract pattern, default `Feature_Screen_State` plus breakpoint suffix `_Desktop` / `_Tablet` / `_Mobile`. Every node carries a name; an unnamed wrapper is a wrapper you do not need. Pages are ordered and named.

**Structure before surface.** One screen is one top-level frame with `clip: true`, with sibling frames per contract breakpoint. Components live on a `Components` page; screens instance them. Page-level nodes are screens, components, major containers, and live-preview nodes.

**Reuse before drawing.** Inventory existing components and tokens first; extend the component or library instead of forking, and override content per instance. A structure earns a component when it repeats across three uses or two screens, is an interactive control with states, or belongs to the shared library; a one-off layout wrapper stays a named frame. Build shared primitives once (buttons, inputs, selects, cards, dialogs, tables). Every interactive component ships default, hover, focus, active, disabled, plus loading, empty, and error states when the feature has them.

**Behaviour is data.** `context` states what a node does (data source, validation, states, accessibility); `metadata` carries `type`, `testId`, and `aria`/`copy`/`validation` where they apply. A copied tag is not a context.

**Work the live canvas.** Build one visual unit per call, inspect the rendered result immediately, and say what landed and what is off. Re-read before editing a node read earlier; keep the user's concurrent changes. Collect targets before a batch walk, then mutate. Save at coherent boundaries and report anything left only in memory. Three iterations on one issue without progress: stop and ask.

**Guard component instances.** Inside a reusable component, edit and add; retire a child by disabling it so instance overrides survive. Snapshot to `.pen-design/snapshots/` before headless or batch runs.

**Verify rendered truth.** Before reporting: no clipped or zero-size nodes; every planned breakpoint, state, and theme captured; placeholders cleared; exports written per frame and read back. Code tokens win over canvas drafts. Report main frame and component names exact as in the document.

## References

- `reference/init.md` — first-run contract setup.
- `reference/adopt.md` — bring an imported or inherited canvas up to the contract.
- `reference/mcp-notes.md` — current pen MCP specifics; server docs win; consult when an API call fails or a detail is unclear.
- `templates/PEN.md`, `templates/scope-PEN.md` — contract templates.
- `scripts/context.ts <target>`, `scripts/check.ts` — contract resolution and validation.
