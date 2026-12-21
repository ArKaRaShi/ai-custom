# Review fix

Findings arrive one at a time and each reads like a local defect. Fixing them one by one repairs the instance and leaves its siblings, and the next review finds them. This playbook fixes the shared cause instead.

Initialize the todo list from these titles:

1. Collect
2. Cluster by premise
3. Find the first wrong decision
4. Sweep
5. Fix per cluster
6. Re-review the delta

### 1. Collect

Run `skill://code-review` or `skill://interrogate`, or take the findings the user pasted. Fix nothing yet. Exit: you hold every finding, each with its file and severity.

### 2. Cluster by premise

Read `skill://principle-attack-the-premise`. Group findings that share one assumption, and write that assumption as one sentence per cluster. Exit: every finding sits in a cluster or is marked `local`, and each cluster has its premise sentence.

### 3. Find the first wrong decision

Read `skill://principle-fix-root-causes`. For each cluster, ask why until the answer is a decision in the code rather than a consequence of an earlier one. Exit: each cluster has a one-sentence root cause and the observation that confirms it.

### 4. Sweep

Read `skill://principle-build-the-lever`. For each cluster, write a rerunnable search for its shape across the repo, not only the files the reviewer named. Exit: each cluster has the list of every site; a site the reviewer did not name joins the fix.

### 5. Fix per cluster

Read `skill://principle-sequence-verifiable-units`. Fix one cluster at its root, then run its checks before the next. Exit: the cluster's sweep reports nothing outstanding and its checks pass.

### 6. Re-review the delta

Review only what changed since step 1. Record P3 findings as tickets in the project's tracker; fix only P1 and P2. Exit: no P1 or P2 remains, or a new round starts at step 2 with the new findings.

Reply: a table of finding, cluster premise, root cause, fix; the sweep output; the checks run.
