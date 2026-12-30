# OpenPencil Contract - <project>

<!-- openpencil-design:base 1 -->

Local design state lives under `.openpencil-design/`. Relative paths resolve from the repo root. Read this file before every OpenPencil design task.

## Sources

- Code tokens: <path, e.g. src/styles/tokens.css>
- Component library: <path, or "none">
- Design system docs: <path, or "none">

## Breakpoints

| Name | Size | Default | Required |
| --- | --- | --- | --- |
| Mobile | 390×844 | | ✓ |
| Tablet | 768×1024 | | |
| Desktop | 1440×900 | ✓ | ✓ |

## Files

- Documents: `.openpencil-design/<name>.fig`
- Exports: `.openpencil-design/exports/`
- Snapshots: `.openpencil-design/snapshots/`
- Pages: `01 Screens`, `Wireframes`, `Components`, `Archive`
- Sections: one per `Feature`, the first part of a screen name; one row per screen, states left to right

## Naming

- Components: PascalCase role names, e.g. `PrimaryButton`, `EmailField`
- Screens: `Feature_Screen_State_Breakpoint`, e.g. `Cart_List_Empty_Mobile`
- Low-fidelity screens live on a `Wireframes` page, where literal greys are allowed
- Nodes: a role name on every node; unnamed wrappers removed
- Tokens: `color/bg/*`, `color/fg/*`, `color/border/*`, `space/*`, `radius/*`, `font/size/*`, `font/family/*`

## Rules

- Required states: default, hover, focus, active, disabled, loading, empty, error
- Themes: light only
- Save: every `openpencil eval -w` writes the document
