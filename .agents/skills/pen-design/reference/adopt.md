# Adopt — bring an inherited or imported canvas up to the contract

Runs when the open document predates the contract, was imported from HTML, or reports fewer variables or components than the contract expects. Audit first; change in bounded passes so layout stays intact.

## 1. Audit, read-only

Collect counts, one line per category:

- Variables and themes: count, and whether colour tokens carry every theme axis the contract names.
- Components: reusable count, instances, variants; a flat canvas with many `button`/input frames has zero.
- Rendering: the totals `pen audit <target>` prints for unbound values; distinct literal colours; literal colours absent from the token source.
- Names: total nodes; DOM-tag names (`div`, `span`, `button`, `svg`); unnamed nodes; top-level nodes that are neither screens nor components.
- Data: nodes with `context`, distinct context values (a tag repeated as context is a gap), nodes with `metadata`, layout problem count, zero-size containers, placeholder nodes.
- Type and layout: font families per text node against the contract's script fallback; top-level frame sizes against contract breakpoints; `clip` on screens.

Done when every category has a count and the user has seen the summary.

## 2. Agree scope

Bulk edits touch hundreds of nodes. Offer two: the whole canvas, or the screen/area the user works on now. Record the chosen scope, then snapshot the document to `.pen-design/snapshots/<name>-pre-adopt.pen` before any bulk pass. Done when scope is stated and snapshot path exists.

## 3. Define tokens and themes

Map every distinct colour literal to a semantic variable named after the token source (role, not hex); add missing roles to the source first. Derive alpha from an opacity value or a dedicated token instead of baking an 8-digit hex. Define tokens for every spacing, radius, type size and font family in use; merge near-duplicates into the nearest one. Done when each literal from the audit maps to a variable or a named fix.

## 4. Bind one area at a time

Work screen by screen or section by section: replace literals with variable references, fix off-token colours to the nearest token, and render the unit after each batch. Report every off-token fix. Done when `pen audit <target>` reports no unbound value in the scope, or each exception is listed with its reason.

## 5. Rename, then describe

Rename DOM-tag and unnamed nodes to role names based on what the node does; drop wrappers that earn no name. Replace every tag-valued `context` with the node's behaviour, and add `metadata` (`type`, `testId`, plus `aria`, `copy`, `validation` where they apply) to interactive nodes. Infer missing behaviour from surrounding copy and state it as inferred. Done when the scope has no DOM-tag names, no tag-only contexts, and interactive nodes carry metadata.

## 6. Extract components

Group structures that repeat across three uses or two screens, or that are interactive controls with states — buttons, nav items, rows, cards, fields. Follow `components.md` for the component, its states, and its instances; replace occurrences with instances and content overrides. Done when repeated interactive controls are instances, the `components.md` checklist passes, and the screen count that uses each component is listed.

## 7. Repair layout and type

Fix clipped and zero-size nodes reported by the layout check; remove or relocate stray top-level nodes that are not screens; confirm each script uses its declared font family; confirm screens sit on the contract breakpoints. Done when the problem count is zero and every screen matches a contract breakpoint.

## 8. Verify and report

Capture each in-scope screen, save the document, and report before/after counts: variables, components, bound nodes, raw literals, problem nodes. Name any remaining exceptions and anything left unsaved. Done when the report lists every count from step 1 with its after value.
