---
name: git-commit
description: Use when generating, drafting, or writing a git commit message. Covers Conventional Commits with or without emoji/unicode symbols, adaptive body, or when asked for an emoji commit, a plain conventional commit, or just "write a commit".
disable-model-invocation: true
---

Draft concise Conventional Commit messages for each proposed change group.

## Repo Attribution Check (do first)

Before drafting, check the repo's instructions already in context (AGENTS.md, CLAUDE.md, CONTRIBUTING.md; open one only when it is not loaded) for a mandated commit trailer.

- Repo specifies one (e.g. `Co-Authored-By: Claude <noreply@anthropic.com>`) → include it verbatim as the last line, every time, regardless of Style or Depth.
- Repo specifies nothing → omit AI attribution trailers.

## Change Scope and Commit Groups

Inspect the complete working tree before proposing commit messages, even when the index is empty. Run `git status --short`, `git diff --cached --stat`, and `git diff --stat`. Read hunks only for files whose intent the path and stat leave unclear. Open untracked files only when their names do not reveal their purpose. Include staged, unstaged, and mixed changes.

Group related changes by intent, proposing one commit group and message for each coherent unit and listing its files or changes. When diffs leave intent unclear, keep changes separate and ask whether the user wants to include them, since an empty staging area does not block this workflow.

Treat empty files and tool or editor config (for example `.vscode/`) as delete-or-ignore candidates, not commit groups. Ask about every unclear or clutter path in one question.

Do not stage or commit while drafting. If the user later stages a group, check its message against that staged diff.

Do not infer a message from `base...HEAD` or session memory. Describe final behavior, not branch-internal churn.

## Message Style

Follow explicit user style instructions first. Otherwise read recent subjects with `git log --format=%s -n 10` and follow their consistent plain or emoji style. When they use both styles or fail to establish a pattern, ask the user to choose before drafting.

After choosing a style: plain uses `<type>(<scope>): <imperative summary>` with no decorative symbols; emoji follows [references/emoji-style.md](references/emoji-style.md).

Keep subjects imperative, under 50 characters when practical, and never over 72. The scope is optional.

Choose body depth independently. Omit it for atomic changes. Use one or two rationale sentences or two to four bullets for distinct changes. Include a body for breaking changes, security fixes, migrations, and reverts. Split groups that need five or more bullets.

## Boundary

Present each proposed message in its own Markdown code block.

## Check Multi-Line Bodies

One-line subjects skip this step. For a commit body, run `markdown-quality` (`bun ~/.agents/skills/markdown-quality/scripts/review.ts --text="<commit-message>" --mode=human --commit`) before presenting. If it is unavailable, check grammar and imperative style manually without stalling.

## Commit After Approval

Commit only when the user asks. Then commit each approved group on its own, in the order proposed, using the first available route:

1. A selective-commit helper offered by the environment, one call per group, limited to that group's paths. It leaves other work in a shared worktree untouched.
2. Otherwise `git add <that group's paths>` then `git commit`, one group at a time.

Stage nothing outside the approved groups. Finish with `git status --short`; the only paths left are the ones the user chose to skip.
