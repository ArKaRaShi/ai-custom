---
name: engineer-mode
description: Route coding work to a playbook and its principles. Use before a bug fix, feature, refactor, review findings, or measurement.
disable-model-invocation: true
---

# Engineer mode

Routes coding work to a playbook and to the `principle-*` skills that govern it. The principle skills are hidden from automatic invocation, so the Principles table is the only way to reach them.

## Steps

1. Match the task to a row in Playbooks. Exit: one playbook chosen, or `no playbook` and the reason.
2. Open the playbook and initialize the todo list from its numbered titles. Exit: the todo titles match the playbook headings.
3. List the principles: those the playbook names, every Principles row whose trigger fits, and every Always row whose task type fits. Exit: the list is written out, with each Always row either included or marked as not fitting.
4. Read each listed principle in full with `skill://<name>`, before the first edit. Exit: you read each one this session.
5. In the first reply, name the playbook and each principle read with the choice it changed. If none applies, write `no principle applies` and the reason. Exit: the reply cites only principles you read this session.
6. After a context compaction, reopen the playbook and the principles its remaining steps name before the next edit, because a summary keeps their names and loses their exit criteria. Exit: you have read the current step's exit again since the compaction.

## Playbooks

|Task|Playbook|
|---|---|
|a bug, error, or regression|`playbooks/bug-fix.md`|
|new behavior, or a new requirement on an existing design|`playbooks/feature.md`|
|findings back from `code-review`, `interrogate`, or a reviewer|`playbooks/review-fix.md`|
|a change of structure that keeps behavior|`playbooks/refactoring.md`|
|a measurement|no playbook; use the Principles table|

## Principles

|Skill|Read when|
|---|---|
|`principle-responsibility-boundaries`|assigning ownership, separating concerns, or choosing dependencies|
|`principle-model-the-domain`|designing data structures, modeling state, or simplifying repeated conditionals|
|`principle-boundary-discipline`|handling untrusted input, validation, errors, persistence, or external integrations|
|`principle-type-system-discipline`|designing types, ids, or states, or reviewing a function signature in a typed language|
|`principle-minimize-reader-load`|code where data flow, state, or indirection hurts comprehension|
|`principle-subtract-before-you-add`|extending, fixing, or refactoring existing behavior|
|`principle-prove-it-works`|choosing verification, or before declaring a code change done|
|`principle-explain-the-number`|measuring, or trusting, reporting, or acting on a speedup, regression, throughput, latency, or evaluation result|
|`principle-fix-root-causes`|debugging a failure or error|
|`principle-attack-the-premise`|two or more fixes sharing one premise failed the same check|
|`principle-build-the-lever`|non-trivial edits, migrations, analyses, or checks that a script can do or prove|
|`principle-test-behavior-not-implementation`|writing, changing, or keeping a test|
|`principle-make-operations-idempotent`|code that runs under retries or restarts, such as Celery tasks, DAGs, and migrations|
|`principle-migrate-callers-then-delete-legacy-apis`|replacing an internal API that has existing callers|
|`principle-redesign-from-first-principles`|integrating a new requirement into an existing design|
|`principle-experience-first`|product, UX, or feature-scope tradeoffs, or an interface that callers or maintainers consume|
|`principle-exhaust-the-design-space`|a novel UI interaction or architectural decision with no precedent in the codebase|
|`principle-outcome-oriented-execution`|planned rewrites and migrations with explicit phase boundaries|
|`principle-foundational-thinking`|before writing logic: choosing core types and data structures, sequencing scaffold-vs-feature work, or deciding what concurrent actors share|
|`principle-separate-before-serializing-shared-state`|concurrent actors that may write the same file, branch, key, or object, such as a load and a save that set the same UI state|
|`principle-sequence-verifiable-units`|multi-step work such as sweeps, migrations, and runs of similar edits, or stacking commits and PRs|
|`principle-encode-lessons-in-structure`|you write the same instruction or lesson a second time|
|`benchmark-checklist`|running a benchmark, or reporting a measured speedup or regression|

## Always

- A task that changes existing code reads `principle-subtract-before-you-add`.
- A task that adds a feature or data shape reads `principle-model-the-domain` and `principle-responsibility-boundaries`.
- Before declaring a code change done, read `principle-prove-it-works` and report only checks actually run.
