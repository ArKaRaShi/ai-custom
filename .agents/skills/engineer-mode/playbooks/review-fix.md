# Review fix

Findings arrive one at a time and each reads like a local defect. Fixing them one by one repairs the instance and leaves its siblings, and the next review finds them. This playbook fixes the shared cause instead.

Initialize the todo list from these titles:

1. Collect
2. Cluster by premise
3. Find the first wrong decision
4. Sweep
5. Fix per cluster
6. Prove the happy path
7. Re-review the delta

### 1. Collect

Run `skill://code-review` or `skill://interrogate`, or take the findings the user pasted. Fix nothing yet. Judge each finding on its merits, bot comments included, and mark it from a run or a `file:line`:

- `fix`: the code does what the finding says, and a user or caller can reach it.
- `dismiss`: the code disproves it. Keep the disproof for the reply.
- `ask`: it concerns security, data loss, or behavior the user will notice. Put these in one question that says who can trigger it, what the user sees with and without the fix, and your recommendation. Work on the `fix` findings meanwhile.

Check every fact a reply will cite, including one the user or the reviewer supplied. When you choose another remedy than the reviewer's, write why theirs falls short.

Exit: every finding has its file, severity, verdict, and evidence.

### 2. Cluster by premise

Read `skill://principle-attack-the-premise`. Group the `fix` findings that share one assumption, and write that assumption as one sentence per cluster. Exit: every `fix` finding sits in a cluster or is marked `local`, and each cluster has its premise sentence.

### 3. Find the first wrong decision

Read `skill://principle-fix-root-causes`. For each cluster, ask why until the answer is a decision in the code rather than a consequence of an earlier one. Exit: each cluster has a one-sentence root cause and the observation that confirms it.

### 4. Sweep

Read `skill://principle-build-the-lever`. For each cluster, write a rerunnable search for its shape across the repo, not only the files the reviewer named. Exit: each cluster has the list of every site; a site the reviewer did not name joins the fix. When the fix guesses from a name or a shape, such as a column-name pattern, its output on the real schema and data is in this session.

### 5. Fix per cluster

Read `skill://principle-sequence-verifiable-units`. Fix one cluster at its root, then run its checks before the next. Exit: the cluster's sweep reports nothing outstanding and its checks pass.

### 6. Prove the happy path

Run `skill://blast-radius` on the change. Then run the same normal inputs through the base commit and your change, on the surface the user sees. Exit: the safety fact is proven or marked `unproven`, and a table of input, before, and after shows every unintended difference fixed.

### 7. Re-review the delta

Run `skill://interrogate` on what changed since step 1, with reviewers that did not write it. Record P3 findings as tickets in the project's tracker; fix only P1 and P2. Exit: the reviewers' report and your rerun of each finding are in this session, and no P1 or P2 remains; otherwise a new round starts at step 1 with the new findings.

Reply: a table of finding, verdict, cluster premise, root cause, fix; the sweep output; the before-and-after table; the checks run.
