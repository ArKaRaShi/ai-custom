# Bug fix

Initialize the todo list from these titles:

1. Reproduce
2. Name the mechanism
3. Sweep
4. Fix at the root
5. Prove

### 1. Reproduce

Build the feedback loop with `skill://diagnosing-bugs` (phases 1 and 2). Exit: a command or test you ran goes red on the bug.

### 2. Name the mechanism

Read `skill://principle-fix-root-causes`. List the hypotheses and rule each out with runtime evidence; instrument instead of guessing. Exit: you can name the first wrong decision in the code with the output that shows it, and you have answered whether the state that triggered it is one the system may legitimately be in.

### 3. Sweep

Read `skill://principle-build-the-lever`. Write a rerunnable search (grep, ast-grep, or a test) for the same fault shape across the repo. Exit: you hold the list of every site; each is fixed in this change or has a stated reason to stay.

### 4. Fix at the root

When the fix crosses a function boundary, run `skill://architect` first. Fix at the first wrong decision, not where the symptom surfaced. Exit: the step 1 repro is green and the sweep reports no outstanding site.

### 5. Prove

Read `skill://principle-prove-it-works` and `skill://principle-sequence-verifiable-units`. Verify on the surface where the bug appeared. Stage the failing repro before the fix in history; use `skill://tdd` when a cheap test path exists. Then run `skill://blast-radius` on the fix, and run the same normal inputs through the base commit and the fix. Exit: the repro's fail-then-pass output and a table of normal input, before, and after are in your reply, every unintended difference is fixed, and any wrong-surface or inconclusive check is reported as unverified.

Reply: what was broken, the root cause, the fix, how you verified it.
