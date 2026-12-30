# OpenPencil tool notes (volatile)

Behaviour observed on 0.19.0 that the CLI help does not state. When a newer version differs, trust the run and fix the line here.

## Running code

- `eval` discards changes unless `-w` (write back) or `-o <file>` (write elsewhere). A thrown error writes nothing and exits 1.
- `return` prints the value (`--json` for parsing); `console.log` goes to stdout.
- Pass code as `-c "$(cat file.js)"` or `--stdin < file.js`. A pipe into `--stdin` hung in one agent shell.
- `--page <name>` sets `figma.currentPage`; the default is the first page. Call `await figma.loadAllPagesAsync()` before searching the whole document.
- Editor tools run headless too: `openpencil tool call <name> <doc> --args '<json>' [-w]`.

## Writing nodes

- New nodes carry literals: a frame gets a white fill, a text node Inter 12 in black. Set `fills = []` or bind.
- Auto layout hugs: set `layoutMode` and both sizing modes to `"FIXED"` before `resize`.
- Bind with `node.setBoundVariable(field, variable)` or `openpencil.bindVariable(node, field, variable)`; colours with `figma.variables.setBoundVariableForPaint` / `ForEffect`.
- A literal assigned to a bound number keeps the binding and reverts on the next load. Change the variable, or unbind first with `setBoundVariable(field, null)`. Assigning `fills` drops its binding.
- Binding `fontFamily` leaves the rendered face unchanged: set `fontName` too, after `figma.loadFontAsync`.
- Gradient stop bindings are dropped. Put a gradient in a paint style (`figma.createPaintStyle`, `setFillStyleIdAsync`); the audit accepts styled fills.
- New variable names reject `.`; use `/` groups. Converted documents keep their dotted names.
- Size and corner radius changes made to a main component with `eval` did not reach its instances (opacity did). Check an instance after editing a main component.

## Checking and exporting

- Look at the PNG. A font without glyphs for a script renders it blank or as boxes, with no error: use the contract's family for that script.
- `openpencil fonts <doc>` lists the faces a document uses and how each resolves.
- `export` with no `--node` or an empty one exports the first page.
- Extra checks beyond the audit: `openpencil lint <doc>` (with `--fix`, pass `-o`) and `openpencil tool call analyze_overlaps <doc>`. `lint` on a large document prints thousands of lines; narrow with `--rule`.
- `convert` and `import` overwrite an existing output file without asking.

## When the app or MCP is needed

The CLI covers reading, writing, and exporting files. The running app is required for the live selection, open tabs (`documents`), `undo` / `redo`, and editor settings; omit the file argument and the CLI targets it. `openpencil-mcp` serves MCP clients from that app.
