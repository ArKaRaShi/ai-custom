# Feature

Initialize the todo list from these titles:

1. Trace
2. Settle the design
3. Build in verifiable units
4. Prove and stack

### 1. Trace

Read every subsystem the change touches, and read `skill://principle-subtract-before-you-add`.

Then list every **named thing** you plan to add that other files will use: a function, type, endpoint, table, job, or config key. Search each repo you will change for its **canonical home**, the place that already does that job, in two ways:

- **By purpose:** describe the job in plain words with semantic search (`find` in omp). Without one, grep several synonyms.
- **By data:** grep the column, field, or key it reads or writes.

Open the closest matches before you judge them: naming a file isn't grounding. Then choose what leaves the simplest system after this change, whether that is using the match, changing it, replacing it, or building new. A match is evidence, not an obligation, and a copy across apps is a fair price for letting each domain change on its own. When you replace something, read `skill://principle-migrate-callers-then-delete-legacy-apis`.

Exit: you hold the list of files read and, for each named thing, its closest match as `file:line` or `none found`, and one line on what you chose and why.

### 2. Settle the design

- A requirement that changes a core assumption of an existing design: read `skill://principle-redesign-from-first-principles`, then follow the "Mid-feature requirement changes" gate in the user-level `AGENTS.md` (three options, and wait for the choice).
- Name the data shape first: read `skill://principle-foundational-thinking`, then run `skill://architect`.
- A novel decision with no precedent: read `skill://principle-exhaust-the-design-space`; for a large or contested one, run `skill://arena`.

Exit: you can describe the from-scratch design in one paragraph, every piece of state has one owner, and the types and signatures are written down before the first logic.

### 3. Build in verifiable units

Read `skill://principle-sequence-verifiable-units`. With a spec and tickets, run `/implement`; otherwise cut units yourself. When a unit needs a named thing the Trace list lacks, search and add it before you write it. Exit: each unit ended in a check you ran, and none started before the previous one passed.

### 4. Prove and stack

Read `skill://principle-prove-it-works`. Verify on the surface the user will see. Compare the named things in the diff with the Trace list, and search for any it lacks. Stack the commits so each lands and passes alone. For a contested design, run `skill://interrogate` before shipping. Exit: the reply lists each check run with its result, every new named thing in the diff is on the Trace list, each commit stands alone, and any unverified behavior is named.

Reply: what you built, what you chose and why, each new named thing that had a close match and why you added it anyway, the checks run, open decisions.
