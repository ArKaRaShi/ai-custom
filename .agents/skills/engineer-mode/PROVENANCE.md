# Provenance

The `principle-*` skills, `benchmark-checklist`, and the bug-fix, feature, and refactoring playbooks derive from the pstack plugin by Lauren Tan, published under the MIT license at [cursor/plugins `pstack/skills`](https://github.com/cursor/plugins/tree/main/pstack/skills). The copyright and permission notice is in `LICENSE-pstack.md`. Keep it with any copy of these skills.

| Skill or file | Relation to pstack |
| --- | --- |
| `principle-foundational-thinking` | Copied verbatim. |
| The other `principle-*` skills that have a pstack counterpart, including `principle-build-the-lever` | Adapted into our template. The ideas and much of the text are pstack's. |
| `benchmark-checklist` | Adapted. |
| `playbooks/bug-fix.md`, `playbooks/feature.md`, `playbooks/refactoring.md` | Adapted from pstack's Bug fix, Feature, and Refactoring playbooks. Steps are shortened and name our skills. |
| The canonical-home search in `playbooks/feature.md` | Written here. "Canonical home" comes from `interrogate/references/code-quality-review.md` and "Naming a file isn't grounding" from `architect/SKILL.md`, both in the author's older fork, [poteto/plugins `pstack/skills`](https://github.com/poteto/plugins/tree/main/pstack/skills). The `main` branch of cursor/plugins has neither (checked on 2026-12-23 at `48669ee`). |
| `principle-responsibility-boundaries` | Written here. pstack has no skill with this name. |
| `playbooks/review-fix.md` | Written here. The `fix`, `dismiss`, and `ask` verdicts come from `references/bugbot-triage.md` in pstack's `poteto-mode`. |
| `blast-radius` | Not part of this repo. The playbooks call pstack's own skill, installed from `externals.txt`. |
| `SKILL.md` | Written here as a router. It follows the shape of pstack's `poteto-mode`, but the user-level `AGENTS.md` loads it instead of a slash command. |

Compared with the `main` branch of that repository on 2026-12-21: `principle-attack-the-premise` and `principle-build-the-lever`. Compared on 2026-12-22 at version 0.15.51: `poteto-mode` and its Bug fix, Feature, and Refactoring playbooks. The other principle skills were last compared on 2026-11-06.

pstack's `principle-laziness-protocol` is not ported. It overlaps `principle-subtract-before-you-add`, and its "minimize the diff" and "fewer lines" rules conflict with the principles that add types and structure.
