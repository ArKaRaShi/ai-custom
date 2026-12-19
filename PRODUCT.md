# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The owner uses ai-custom across their Macs. AI coding agents consume its configuration and skills and produce outputs for the owner.

## Product Purpose

Keep the owner's authored AI coding skills and OMP configuration available across Macs from one shared repository.

## Operating Context

Each Mac has its own clone. `install.sh` previews changes by default and links shared items into the local agent directories when applied. External skills are installed separately on each Mac; machine-specific configuration and runtime state remain local.

## Capabilities and Constraints

- Authored skills, OMP extensions, rules, and hooks are shared through the repository.
- The installer refuses to apply changes when a differing local item conflicts with a shared item.
- Per-Mac skip lists control which shared items are linked.
- Skills and tools produce outputs in multiple media, including web pages, offline HTML, SVG, Markdown, and terminal text; web is the platform for browser-based surfaces.
- The repository-wide visual foundation is in `foundation/`; individual tools can have their own product context, such as `tools/verification-report/PRODUCT.md`.

## Product Principles

- Preserve local-only configuration and runtime state on each Mac.
- Make changes visible before applying them and avoid overwriting conflicting local work.
- Keep shared authored items distinct from external and local-only items.
- Adapt outputs to their medium while using the shared visual foundation where applicable.
