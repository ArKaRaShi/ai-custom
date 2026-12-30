# Init - write the OpenPencil contract

Runs once per repo, or once when adding a scope whose design differs. Produces `.openpencil-design/OPENPENCIL.md`, plus `.openpencil-design/<scope>/OPENPENCIL.md` per differing scope.

## Step 1: Check existing state

- `.openpencil-design/OPENPENCIL.md` exists: ask what is stale and update only the named headings; edit an existing file, never overwrite it wholesale.
- Missing: continue.
- No answer mechanism in a headless run: infer from the repo, mark inferred values `[inferred]`, and say so in the first reply.

## Step 2: Scan the repo

- Existing design docs first: `DESIGN.md`, `PRODUCT.md`, `.design/README.md`, `design-system/`, `.impeccable/design*.md`, `docs/diagrams/`, another design tool's contract such as `.pen-design/PEN.md`. Point the contract at them; never create a competing design-system doc or copy their token values.
- Token source: CSS custom properties (`--color-`, `--space-`, `--radius-`), `tailwind.config.*` theme, `tokens.json`, `theme.ts`.
- Stack and component library: `package.json`, `components.json` (shadcn), imports.
- Scope boundaries: `components/<name>/`, `apps/<name>/`, `packages/<name>/`, `package.json` workspaces.
- Existing `.fig` and `.pen` files, exports, breakpoints in CSS or config, script font fallbacks (e.g. Latin and Thai families).

Scan results are hypotheses; the user confirms them.

## Step 3: Ask once

At most three questions, only where the scan leaves a gap:

1. Single design across the repo, or one scope per folder?
2. Breakpoints - propose scanned values, else 390×844 / 768×1024 / 1440×900.
3. Token source path, when the scan found no candidate and no existing design doc names one.

## Step 4: Write

Copy `templates/OPENPENCIL.md` to `.openpencil-design/OPENPENCIL.md` and fill it. Relative paths resolve from the repo root.

When the answer is one scope per folder:

- Add a `## Scopes` table to the base. One row per scope: `Scope`, `Code path`, `Document`, `Contract`, where `Document` is a `.fig` relative to the repo root and `Contract` is relative to `.openpencil-design/`.

```markdown
## Scopes

| Scope | Code path | Document | Contract |
| --- | --- | --- | --- |
| app1 | components/app1/** | .openpencil-design/app1/app1.fig | app1/OPENPENCIL.md |
```

- Copy `templates/scope-OPENPENCIL.md` to `.openpencil-design/<scope>/OPENPENCIL.md` and keep only the headings that differ from the base. A heading replaces the whole base heading, so copy the base lines that still apply.

`Required` marks the breakpoints every screen needs; the audit fails a screen that misses one. The `- Pages:` line under `## Files` tells the audit which pages hold components, wireframes and archived work; each may carry an order number, such as `03 Components`. The `- Sections:` line turns on one section per feature; keep it for a new document, and omit it when the existing canvas groups screens another way, such as by device, then state that grouping under `## Naming`. Write only values the scan or the user supplied; omit an optional line instead of inventing a value.

## Step 5: Create a missing document

A design that already lives in a `.pen` file: `reference/migrate.md`. Otherwise, only when the target path does not exist:

1. Write `<div></div>` to a temporary `.html` file and run `openpencil import <file>.html -o <doc>`.
2. With `openpencil eval <doc> -w`: rename the single page to the contract's screens page, remove its node, `figma.createPage()` the other contract pages, and create the token variables from the token source.

## Step 6: Validate

Run `bun <skill-base-dir>/scripts/op.ts check` from the repo root and fix every error. Done when it exits 0 and the summary lists the written paths.

## Belongs / does not belong

- Belongs: paths, breakpoints, token naming, library, file locations, state lists, local rules.
- Does not belong: token values (hex, px), tool syntax, taste notes, session logs.
