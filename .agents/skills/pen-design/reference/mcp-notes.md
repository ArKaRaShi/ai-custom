# Pen MCP notes (volatile)

Server-specific facts not carried by the server's live skill docs, which win when they differ; fix or delete any line that drifts.

## Reading and saving

- Server skill: `read_skill()` with no args; referenced docs `read_skill({ path: "pen-schema.md" })`, `read_skill({ path: "execute.md" })`, `read_skill({ path: "guide/<name>.md" })`.
- App state: `get_app_state()` lists open documents and their `file://` URIs; pass the `uri` of the document you mean to `execute`.
- Save: `mcp__pencil_save` writes the `.pen` document; closing a document with unsaved changes is refused.
- `execute` edits stay in memory until saved.

## Execute essentials

- Snippet JS runs per call; globals persist only when declared without `const`/`let`. Comments in the snippet are rejected.
- Reads: `Pages()`, `Selection()`, `GetVariables()`, `Get(path, visit)` or `Get(visit)`, `Print(...)`, `FindEmptySpace(...)`.
- Writes: `Insert`, `Copy`, `Update`, `Replace`, `Move`, `Delete`, `SetVariables`; ids are strings, never node objects.
- Collect targets during the `Get` walk, then mutate after it; a bare visitor-less `Get` fails.
- `SetVariables` merges by default; pass `replace: true` only to rebuild the whole set. Themed values are `{ value, theme }` arrays, e.g. `theme: { mode: "light" | "dark" }`.
- `Update` cannot change `id`, `type`, or `ref`; use `Replace` to swap structure.
- `Insert`/`Copy`/`Replace` return the new id string. `Copy` and `ref` use a `descendants` map keyed by child id to override content.
- Variants: a `variants` node with `reusable` axes holds variant components (`reusable: { size: "lg" }`); instance with `{ type: "ref", ref: variantsId, variant: {...} }`. Insert the `variants` node and its first variant in the same call; a `variants` node without variants is invalid. Switch an instance with `Update(instanceId, { variant: {...} })`.
- Sizing: `fill_container` and `fit_content` are strings on `width`/`height`; `fit_content` needs `layout` on the node, `fill_container` needs `layout` on the parent.

## Component safety

- Inside a reusable component, `Delete` and `Move` orphan instance overrides; set `enabled: false` on the child instead.
- A component instance path is `instanceId/childId`; descendant overrides carry across variant switches by path or unique name.

## Verifying and exporting

- `TakeScreenshot([smallestNodeId], "detail")`; without `"detail"` the image is capped at 400 px.
- A visitor sees `ctx.problems` (`"partially clipped"` / `"fully clipped"`) and `ctx.bounds`; pass `{ resolveInstances: true }` to inspect inside instances.
- `Export(ids, format, outputPath, options)` writes files; formats include `png`, `jpeg`, `webp`, `pdf`, `svg`, `html-tailwind`, `html-css`.
- `pen` CLI is separate from MCP: auth via `pen status` / `pen login` (`PEN_CLI_KEY` in CI); `pen --in X.pen --out X.pen --prompt ...` runs the designer agent, `pen --export ...` exports, `pen interactive` attaches a shell. Snapshot before CLI runs.
