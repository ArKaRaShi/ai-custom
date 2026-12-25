# Init — write the pen contract

Runs once per repo, or once when adding a scope whose design differs. Produces `.pen-design/PEN.md`, plus `.pen-design/<scope>/PEN.md` per differing scope.

## Step 1: Check existing state

- `.pen-design/PEN.md` exists: ask what is stale and update only the named headings; edit an existing file, never overwrite it wholesale.
- Missing: continue.
- No answer mechanism in a headless run: infer from the repo, mark inferred values `[inferred]`, and say so in the first reply.

## Step 2: Scan the repo

- Existing design docs first: `DESIGN.md`, `PRODUCT.md`, `.design/README.md`, `design-system/`, `.impeccable/design*.md`, `docs/diagrams/`. Point the contract at them; never create a competing design-system doc or copy their token values.
- Token source: CSS custom properties (`--color-`, `--space-`, `--radius-`), `tailwind.config.*` theme, `tokens.json`, `theme.ts`.
- Stack and component library: `package.json`, `components.json` (shadcn), imports.
- Scope boundaries: `components/<name>/`, `apps/<name>/`, `packages/<name>/`, `package.json` workspaces.
- Existing `.pen` files, exports, breakpoints in CSS or config, script font fallbacks (e.g. Latin and Thai families).

Scan results are hypotheses; the user confirms them.

## Step 3: Ask once

At most three questions, only where the scan leaves a gap:

1. Single design across the repo, or one scope per folder?
2. Breakpoints — propose scanned values, else 390×844 / 768×1024 / 1440×900.
3. Token source path, when the scan found no candidate and no existing design doc names one.

## Step 4: Write

Copy `templates/PEN.md` to `.pen-design/PEN.md` and fill it. Relative paths resolve from the repo root.

When the answer is one scope per folder:

- Add a `## Scopes` table to the base. One row per scope: `Scope`, `Code path`, `Document`, `Contract`, where `Document` is relative to the repo root and `Contract` is relative to `.pen-design/`.

  ```markdown
  ## Scopes
  | Scope | Code path | Document | Contract |
  | --- | --- | --- | --- |
  | app1 | components/app1/** | .pen-design/app1/app1.pen | app1/PEN.md |
  ```

- Copy `templates/scope-PEN.md` to `.pen-design/<scope>/PEN.md` and keep only the headings that differ from the base. A heading replaces the whole base heading, so copy the base lines that still apply.

`Required` marks the breakpoints every screen needs; the audit fails a screen that misses one. The `- Pages:` line under `## Files` tells the audit which pages hold components, wireframes and archived work; each may carry an order number, such as `03 Components`. Write only values the scan or the user supplied; omit an optional line instead of inventing a value.

## Step 5: Validate

Run `bun <skill-base-dir>/scripts/pen.ts check` from the repo root and fix every error. Done when it exits 0 and the summary lists the written paths.

## Belongs / does not belong

- Belongs: paths, breakpoints, token naming, library, file locations, state lists, local rules.
- Does not belong: token values (hex, px), `.pen` schema or `execute` syntax, taste notes, session logs.
