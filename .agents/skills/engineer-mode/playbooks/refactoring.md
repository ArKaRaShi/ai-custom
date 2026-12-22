# Refactoring

The structure changes and the behavior stays. When the work uncovers a bug or a missing feature, split it out: finish the structural change first, then route the rest to `bug-fix.md` or `feature.md`.

Initialize the todo list from these titles:

1. Pin the behavior
2. Name the target shape
3. Subtract
4. Move in small steps
5. Prove it is unchanged

### 1. Pin the behavior

Read `skill://principle-test-behavior-not-implementation`. Trace the code and its callers, then find or write a test, snapshot, or old-versus-new script that records what callers observe today. A type check or lint is not a pin. Exit: the pin passes on the untouched code, and it fails when you break the behavior on purpose.

### 2. Name the target shape

Read `skill://principle-model-the-domain` and `skill://principle-foundational-thinking`. Describe the modules, types, and call graph you would build today. When the shape crosses a function boundary, run `skill://architect`. Exit: the target is written down with the branches, layers, or invalid states it removes; if it removes none, stop and report that the code should stay as it is.

### 3. Subtract

Read `skill://principle-subtract-before-you-add`. Delete dead code, one-caller wrappers, and redundant checks before adding the new shape. Exit: the pin still passes on the smaller code.

### 4. Move in small steps

Read `skill://principle-sequence-verifiable-units`. When an internal API changes, also read `skill://principle-migrate-callers-then-delete-legacy-apis` and finish both halves in this change. Search strings, templates, and docs for every renamed symbol. Exit: the pin passed after each step, and no old path or caller remains.

### 5. Prove it is unchanged

Read `skill://principle-prove-it-works` and `skill://principle-minimize-reader-load`. Run the same inputs through the base commit and your change, on the surface callers use. Exit: a table of input, before, and after shows no difference, and you can name what a reader no longer has to track; revert any part that saves the reader nothing.

Reply: the structure that changed, the pin, the before-and-after table, what got simpler, what you reverted or split out.
