# Pen Contract — <project>

<!-- pen-design:base 1 -->

Local design state lives under `.pen-design/`. Relative paths resolve from the repo root. Read this file before every pen.dev canvas task.

## Sources

- Code tokens: <path, e.g. src/styles/tokens.css>
- Component library: <path, or "attached library: shadcn", or "none">
- Design system docs: <path, or "none">

## Breakpoints

| Name | Size | Default |
| --- | --- | --- |
| Mobile | 390×844 | |
| Tablet | 768×1024 | |
| Desktop | 1440×900 | ✓ |

## Files

- Documents: `.pen-design/<name>.pen`
- Exports: `.pen-design/exports/`
- Snapshots: `.pen-design/snapshots/`
- Pages: `01 Screens`, `Components`, `Archive`

## Naming

- Screens: `Feature_Screen_State_Breakpoint`, e.g. `LoginPage_Login_Empty_Desktop`
- Tokens: `color.bg.*`, `color.fg.*`, `color.border.*`, `space.*`, `radius.*`, `font.size.*`

## Rules

- Required states: default, hover, focus, active, disabled, loading, empty, error
- Themes: light only
- Save: MCP `save` after each coherent change
