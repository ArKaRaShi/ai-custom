# Migrate - move a `.pen` design to `.fig`

The `.fig` becomes the source of the design; the `.pen` stays on disk, unchanged, as the record of what was converted.

## 1. Agree the switch

Tell the user that later edits land only in the `.fig`, and name what does not come across (step 3). Pick a target path that does not exist yet, beside the `.pen` or under `.openpencil-design/`: `convert` overwrites silently. Done when the user agreed and the target path is free.

## 2. Convert

`openpencil convert <design>.pen -o .openpencil-design/<name>.fig`. Done when `openpencil info` prints pages, node counts and fonts for the `.fig`.

## 3. Compare

- Pages, variables and modes, components: `openpencil pages`, `openpencil variables`, `openpencil info` on the `.fig` against the `.pen` JSON.
- Rendering: export every screen and compare with existing exports of the `.pen`; `openpencil fonts <doc>` for substituted faces.
- Lost in conversion: each node's `context` and `metadata`. The `.pen` is plain JSON, so read them there and reapply to interactive nodes with `setPluginData("context", …)` and `setPluginData("metadata", <JSON>)`. Node ids change, so match by name path.
- Also not converted: layers from imported documents, and script, shader, note and context layers.
- Changed in conversion on 0.19.0, with no warning. Restore from the `.pen` values with `eval`, then reload and count differences: vector stroke weights (reset to 2.6 / 2.2), outside stroke alignment (turns inside), dash patterns, colour variable bindings on icon paints and shadows, and `fill_container` widths inside fit-content parents.
- Seen in exports only: child layers can paint over a parent's outline. Report it.

Done when each difference is fixed or listed for the user.

## 4. Point the project at the `.fig`

Write the contract (`init.md`) with the `.fig` as `Documents`. Converted variables keep their dotted names; record that prefix form under `## Naming`. List the docs, scripts and agent instructions that still name the `.pen` and ask before editing them. Then run the audit; failures go to `adopt.md`. Done when the contract passes `op check` and the audit result is reported.
