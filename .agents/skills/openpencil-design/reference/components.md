# Components

Build and extend reusable components on the contract's components page. Reuse before drawing: inventory existing components (`openpencil tool call list_components <doc>`) and variables first, and extend the existing component or library instead of forking.

## 1. Decide whether it earns a component

A structure earns a component when it repeats across three uses or two screens, is an interactive control with states, or belongs to the shared library. A one-off layout wrapper stays a named frame. Build shared primitives once: buttons, inputs, selects, cards, dialogs, tables. Done when each candidate maps to an existing component (extend), a new component with the repeat or role that justifies it, or a named frame.

## 2. Model states as variants

- Required states come from the contract's `Rules`: default, hover, focus, active, disabled, and loading, empty, error where the feature has them.
- Name each variant component by its axis values (`state=default`, `size=sm, state=hover`), then `figma.combineAsVariants([...], page)` and name the set after the component.
- Give matching parts of different variants the same `name` so instance overrides carry across a variant switch.
- Done when the set lists one variant per required state, with no duplicate combination.

## 3. Anatomy and naming

- Name the component in PascalCase by role (`PrimaryButton`, `EmailField`), never by tag or appearance.
- Name every child by its role (`Icon`, `Label`, `Hint`); drop wrappers that earn no name.
- Content that changes per screen is an instance override. Free-form content goes in a slot: `openpencil.createSlot(frame)`.
- Behaviour: `description` on the component; `setPluginData("context", …)` (data source, validation, states, accessibility) and `setPluginData("metadata", …)` (`type`, `testId`) on nodes that need it.
- Done when every node carries a role name and interactive nodes carry context and metadata.

## 4. Size and layout

- Size with `layoutSizingHorizontal` / `layoutSizingVertical` = `"FILL"` or `"HUG"` instead of hardcoded pixels; check every contract breakpoint frame after instancing.
- Done when the component at each contract breakpoint renders with no clipped or zero-size nodes.

## 5. Instances and overrides

- `const instance = component.createInstance(); parent.appendChild(instance)`. Edit its layers through `instance.findOne(...)`; load the font before changing text.
- Switch variants with `instance.setProperties({ state: "disabled" })`.
- Edits to the main component reach its instances. Retire a child with `visible = false`; after a structural change, recheck every instance override.
- A literal override fails the audit on that instance: bind it.
- Done when one real instance keeps its content overrides across a switch to every variant in the state matrix.

## 6. Verify

- Export each state and each breakpoint, and the component on its page and every screen that instances it, then look at the PNGs.
- Done when every required state and breakpoint export exists and the audit passes. Report component names exact as in the document, the states captured, and any exception left.
