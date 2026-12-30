# Adopt - bring an inherited or imported document up to the contract

Runs when the document predates the contract, was converted or imported, or reports fewer variables or components than the contract expects. Audit first; change in bounded passes so layout stays intact.

## 1. Audit, read-only

Collect counts, one line per category:

- Variables and modes: count, and whether colour tokens carry every mode the contract names (`openpencil variables <doc>`).
- Components: components, instances, variant sets (`openpencil info`, `openpencil analyze clusters` for repeats); a flat document with many button or input frames has zero.
- Rendering: the totals `op audit <target>` prints for unbound values; distinct literal colours (`openpencil analyze colors`); literals absent from the token source.
- Names: total nodes; tag or default names (`div`, `span`, `Frame 12`); top-level nodes that are neither screens nor components.
- Behaviour: interactive nodes with and without `getPluginData("context")`.
- Type and layout: font families per text node against the contract's script fallback (`openpencil fonts <doc>`); overlap and overflow count; frame sizes against contract breakpoints.

Done when every category has a count and the user has seen the summary.

## 2. Agree scope

Bulk edits touch hundreds of nodes. Offer two: the whole document, or the screen/area the user works on now. Record the chosen scope, then copy the document to `.openpencil-design/snapshots/<name>-pre-adopt.fig`. Done when scope is stated and the snapshot exists.

## 3. Define tokens and modes

Map every distinct colour literal to a semantic variable named after the token source (role, not hex); add missing roles to the source first. Define tokens for every spacing, radius, type size and font family in use; merge near-duplicates into the nearest one. Done when each literal from the audit maps to a variable or a named fix.

## 4. Bind one area at a time

Work screen by screen or section by section: bind literals to variables, fix off-token colours to the nearest token, and export the unit after each batch. Report every off-token fix. Done when `op audit <target>` reports no unbound value in the scope, or each exception is listed with its reason.

## 5. Rename, then describe

Rename tag and default names to role names based on what the node does; drop wrappers that earn no name. On interactive nodes, `node.setPluginData("context", <behaviour>)` and `node.setPluginData("metadata", <JSON with type, testId, aria, copy, validation>)`; set `description` on components. Infer missing behaviour from surrounding copy and state it as inferred. Done when the scope has no tag or default names and interactive nodes carry context and metadata.

## 6. Extract components

Group structures that repeat across three uses or two screens, or that are interactive controls with states - buttons, nav items, rows, cards, fields. Follow `components.md` for the component, its states, and its instances; replace occurrences with instances and content overrides. Done when repeated interactive controls are instances, the `components.md` checklist passes, and the screen count that uses each component is listed.

## 7. Repair layout and type

Fix the clipped and zero-size nodes the audit reports; remove or relocate stray top-level nodes that are not screens; confirm each script uses a family that has its glyphs; confirm screens sit on the contract breakpoints. When the contract has a `- Sections:` line, delete the frames and texts that only title a row, then run the code `op arrange <target>` prints on each screens page. Done when those counts are zero, every screen matches a contract breakpoint, and the audit reports no `section` failure.

## 8. Verify and report

Export each in-scope screen, and report before/after counts: variables, components, bound nodes, raw literals, problem nodes. Name any remaining exceptions. Done when the report lists every count from step 1 with its after value.
