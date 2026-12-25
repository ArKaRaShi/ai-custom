# Components

Build and extend reusable components on the contract's `Components` page. Reuse before drawing: inventory existing components and variables first, and extend the existing component or library instead of forking.

Schema and property names here are volatile: the server's live docs own them. Confirm against `read_skill` before the first sizing pass or batch, and record drift in `mcp-notes.md`.

## 1. Decide whether it earns a component

A structure earns a component when it repeats across three uses or two screens, is an interactive control with states, or belongs to the shared library. A one-off layout wrapper stays a named frame. Build shared primitives once: buttons, inputs, selects, cards, dialogs, tables. Done when each candidate maps to an existing component (extend), a new component with the repeat or role that justifies it, or a named frame.

## 2. Model states as variants

- Required states come from the contract's `Rules`: default, hover, focus, active, disabled, and loading, empty, error where the feature has them.
- Declare a `variants` node whose `reusable` lists the axes (for example `{ state: ["default", "hover", "disabled"] }`); each variant is a frame with `reusable` set to its axis values (`{ state: "hover" }`). A variant that omits an axis matches any value of it.
- Insert the `variants` node and its first variant in the same execute call: a `variants` node left without variants fails and changes nothing. Delete the whole `variants` node to remove it.
- Instances reference the variants node with `{ type: "ref", ref: variantsId, variant: { state: "hover" } }`; omitted axes take their first value.
- Give matching parts of different variants the same `name`, or overrides stop carrying across a variant switch.
- Done when the component's state matrix lists one variant per required state, no duplicate state frames sit outside the variants node, and every variant was inserted successfully.

## 3. Anatomy and naming

- Name the component in PascalCase by role (`PrimaryButton`, `EmailField`), never a tag or appearance.
- Name every child by its role (`Icon`, `Label`, `Hint`); drop wrappers that earn no name.
- Mark swappable or optional parts as slots or nested instances; content that changes per screen is overridden by the instance, not forked into a new component.
- Put behaviour in `context` (data source, validation, states, accessibility) and `metadata` (`type`, `testId`, plus `aria`/`copy`/`validation`) on nodes that need it; a repeated tag is not a context.
- Done when every node carries a role name and interactive nodes carry context and metadata.

## 4. Size and layout

- Size with `fill_container` and `fit_content` instead of hardcoded pixels; check every contract breakpoint frame after instancing.
- Pass `{ resolveInstances: true }` on a visitor when checking bounds and `ctx.problems` inside instances, and read `ctx.bounds` instead of guessing positions.
- Done when the component at each contract breakpoint renders with no clipped or zero-size nodes.

## 5. Instances and overrides

- An instance path is `instanceId/childId`; descendant overrides carry across variant switches by path or unique name.
- Create an instance with `Copy` or `ref`; pass a `descendants` map keyed by child id, path, or unique descendant name to override content on the instance. Apply descendant overrides in the `Copy`/`ref` call itself, not as later `Update`s on copied ids. The component keeps defaults.
- Inside the reusable component, edit and add; retire a child by setting `enabled: false` so instance overrides survive. `Delete` and `Move` on a child orphan overrides. When structure must change, use `Replace` and recheck every instance override.
- Switch variants with `Update(instanceId, { variant: { state: "disabled" } })`; the map replaces the previous one, so list every axis that must not fall back to its first value.
- `Update` cannot change `id`, `type`, or `ref`.
- Done when one real instance keeps its content overrides across a switch to every variant in the state matrix.

## 6. Verify

- Screenshot each state and each breakpoint with `TakeScreenshot([nodeId], "detail")`; without `"detail"` the image caps at 400 px.
- Capture the component on `Components` and every screen that instances it, and read exports back.
- Save at a coherent boundary; report component names exact as in the document, the states captured, and any exception left.
- Done when every required state and breakpoint screenshot exists, overrides survive a variant switch, and no layout problems remain.
