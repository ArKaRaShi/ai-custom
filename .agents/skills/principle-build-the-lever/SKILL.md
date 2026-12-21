---
name: principle-build-the-lever
description: Use for non-trivial edits, migrations, analyses, or checks. Build the tool that does or proves the work.
disable-model-invocation: true
---

# Build the Lever

**Principle:** When the work is not trivial, build the tool that does it or proves it (a codemod, script, generator, or rerunnable check) instead of working by hand.

**Why:** A hand edit is a claim. A tool is an artifact a reviewer can rerun, and it finds the instances you did not think to look for.

## The Pattern

- Do the first unit by hand, then build the tool and prove it by rerunning it on that unit. Make it safe to rerun.
- Prefer a deterministic tool to fan-out. When you do fan out, write the recipe, the verification contract, and the fences as one skill the delegates read and cannot edit.
- Build the smallest script that does or proves the job, never a framework.
- Commit it when the work outlives the session.

## The Tests

- Does the diff contain a script, codemod, generator, or check a reviewer can rerun?
- Does the tool give the same result when it runs twice?
- Is it the smallest tool that does the job?

**Constraint:** The bar is triviality, not repetition. Skip the tool for a couple of obvious edits.

## Source

Adapted from [pstack](https://github.com/cursor/plugins/tree/main/pstack/skills/principle-build-the-lever), copyright 2026 Lauren Tan, MIT licensed. See [LICENSE](LICENSE).
