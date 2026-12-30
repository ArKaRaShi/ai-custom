import { describe, it, expect } from "bun:test";
import { findDestructiveCommand, findDestructiveToolCall, sanitizeCommandForInspection } from "../../hooks/pre/guard-destructive";

describe("given guard-destructive pre-hook, when evaluating bash commands, then block dangerous operations and allow harmless quoted contexts", () => {
  it("allows git commits with destructive commands in the message", () => {
    const cmd = 'git commit -m "feat: handle git clean -fd and git reset --hard"';
    expect(findDestructiveCommand(cmd)).toBeUndefined();
  });

  it("allows multiline git commit messages discussing dangerous actions", () => {
    const cmd = 'git commit -m "docs: explain risks\n\n- avoid rm -rf\n- never git push --force"';
    expect(findDestructiveCommand(cmd)).toBeUndefined();
  });

  it("allows echo commands printing destructive snippets", () => {
    expect(findDestructiveCommand('echo "rm -rf node_modules"')).toBeUndefined();
    expect(findDestructiveCommand('echo "git push origin main"')).toBeUndefined();
  });

  it("allows grep and ripgrep searching for destructive commands in codebase", () => {
    expect(findDestructiveCommand('grep -r "rm -rf" src/')).toBeUndefined();
    expect(findDestructiveCommand('rg "git push" deploy.sh')).toBeUndefined();
  });

  it("allows benign git inspection commands", () => {
    expect(findDestructiveCommand("git status")).toBeUndefined();
    expect(findDestructiveCommand("git diff")).toBeUndefined();
    expect(findDestructiveCommand("git log -n 5")).toBeUndefined();
  });

  it("blocks real git clean commands", () => {
    const hit = findDestructiveCommand("git clean -fd");
    expect(hit?.category).toBe("git");
    expect(hit?.label).toContain("git clean");
  });

  it("blocks real git clean in command chaining", () => {
    const hit = findDestructiveCommand("git status && git clean -dfx && npm test");
    expect(hit?.category).toBe("git");
  });

  it("blocks real git reset --hard", () => {
    const hit = findDestructiveCommand("git reset --hard HEAD~1");
    expect(hit?.category).toBe("git");
  });

  it("blocks real git restore . and git checkout .", () => {
    expect(findDestructiveCommand("git restore .")?.category).toBe("git");
    expect(findDestructiveCommand("git checkout .")?.category).toBe("git");
  });

  it("blocks real git push and git push --force", () => {
    expect(findDestructiveCommand("git push origin main")?.category).toBe("git");
    expect(findDestructiveCommand("git push -f origin main")?.category).toBe("git");
  });

  it("allows rm, rm -rf, and sudo rm without confirmation", () => {
    expect(findDestructiveCommand("rm -rf dist build")).toBeUndefined();
    expect(findDestructiveCommand("rm file.txt")).toBeUndefined();
    expect(findDestructiveCommand("sudo rm -f /var/run/app.pid")).toBeUndefined();
  });

  it("blocks SQL DROP and TRUNCATE statements", () => {
    expect(findDestructiveCommand('psql -c "DROP TABLE users CASCADE;"')?.category).toBe("database");
    expect(findDestructiveCommand('mysql -e "TRUNCATE TABLE logs;"')?.category).toBe("database");
    expect(findDestructiveCommand('psql -c "TRUNCATE logs"')?.category).toBe("database");
    expect(findDestructiveCommand('psql -c "select 1; truncate logs"')?.category).toBe("database");
  });

  it("allows the Tailwind truncate class in code", () => {
    const code = 'await Bun.write("Row.vue", `<span class="truncate text-sm">{{ name }}</span><p class="min-w-0 truncate font-bold" />`);';
    expect(findDestructiveToolCall("eval", { language: "js", code })).toBeUndefined();
    expect(findDestructiveCommand(`sed -i '' 's/class="truncate /class="/' Row.vue`)).toBeUndefined();
  });

  it("blocks raw disk writes with dd", () => {
    expect(findDestructiveCommand("dd if=/dev/zero of=/dev/rdisk2 bs=4M")?.category).toBe("disk");
  });
});

describe("given guard-destructive pre-hook, when evaluating gh commands, then confirm destructive writes and allow routine work", () => {
  it("flags gh pr writes and issue delete/transfer", () => {
    const commands: string[] = [
      "gh issue delete 12 --yes",
      "gh issue transfer 12 owner/repo",
      "gh pr create --fill",
      "gh pr merge 7 --squash",
    ];
    for (const command of commands) {
      const hit = findDestructiveCommand(command);
      expect(hit?.category).toBe("github");
    }
  });

  it("allows routine gh issue writes", () => {
    const commands: string[] = [
      'gh issue create --title "x" --body "y"',
      "gh issue edit 12 --add-label ready-for-agent",
      "gh issue close 12",
      "gh issue comment 12 --body done",
      "gh issue reopen 12",
    ];
    for (const command of commands) {
      const hit = findDestructiveCommand(command);
      expect(hit).toBeUndefined();
    }
  });

  it("flags gh label writes and gh api write methods", () => {
    const commands: string[] = [
      "gh label create needs-triage",
      "gh api -X POST repos/o/r/issues -f title=x",
      "gh api --method=PATCH repos/o/r/issues/1",
    ];
    for (const command of commands) {
      const hit = findDestructiveCommand(command);
      expect(hit?.category).toBe("github");
    }
  });

  it("allows read-only gh commands used by git-pr-mr and status checks", () => {
    const commands: string[] = [
      "gh pr view --json baseRefName -q .baseRefName",
      "gh pr diff 7",
      "gh pr checks 7",
      "gh issue list -L 3",
      "gh issue view 12",
      "gh auth status",
      "gh api repos/o/r/issues",
    ];
    for (const command of commands) {
      const hit = findDestructiveCommand(command);
      expect(hit).toBeUndefined();
    }
  });

  it("does not flag gh write text inside echo, grep, or a commit message", () => {
    const commands: string[] = [
      'echo "gh issue create"',
      'rg "gh pr create" docs/',
      'git commit -m "docs: never run gh issue create"',
    ];
    for (const command of commands) {
      const hit = findDestructiveCommand(command);
      expect(hit).toBeUndefined();
    }
  });
});

describe("given guard-destructive pre-hook, when evaluating git history and worktree commands, then flag data loss and allow safe variants", () => {
  it("flags checkout and restore forms that wipe the worktree", () => {
    const commands: string[] = [
      "git checkout -- .",
      "git checkout main .",
      "git checkout main -- .",
      "git checkout -f .",
      "git restore --source=HEAD .",
      "git restore --worktree .",
      "git restore --staged --worktree . && git status",
    ];
    for (const command of commands) {
      expect(findDestructiveCommand(command)?.category).toBe("git");
    }
  });

  it("allows checkout and restore forms that keep worktree changes", () => {
    const commands: string[] = [
      "git restore --staged .",
      "git checkout -b feature",
      "git checkout main",
      "git checkout -- src/app.ts",
      "git restore src/app.ts",
    ];
    for (const command of commands) {
      expect(findDestructiveCommand(command)).toBeUndefined();
    }
  });

  it("flags stash drop/clear and history or ref rewrites", () => {
    const commands: string[] = [
      "git stash drop stash@{1}",
      "git stash clear",
      "git reflog expire --expire=now --all",
      "git reflog delete HEAD@{2}",
      "git filter-branch --tree-filter x HEAD",
      "git filter-repo --path src",
      "git update-ref -d refs/heads/main",
      "git update-ref -m msg -d refs/heads/main",
    ];
    for (const command of commands) {
      expect(findDestructiveCommand(command)?.category).toBe("git");
    }
  });

  it("allows non-destructive stash and ref commands", () => {
    const commands: string[] = ["git stash", "git stash pop", "git stash list", "git reflog", "git update-ref refs/heads/x HEAD"];
    for (const command of commands) {
      expect(findDestructiveCommand(command)).toBeUndefined();
    }
  });
});

describe("given guard-destructive pre-hook, when a quoted payload hides a command substitution, then the substitution is still inspected", () => {
  it("flags substitutions inside commit messages and echo payloads", () => {
    const commands: string[] = [
      'git commit -m "$(git reset --hard)"',
      'echo "$(git clean -fd)"',
      "echo `git reset --hard`",
      "echo $(git branch -D x)",
      'echo "a $(echo $(git clean -fd)) b"',
    ];
    for (const command of commands) {
      expect(findDestructiveCommand(command)?.category).toBe("git");
    }
  });

  it("does not flag single-quoted or escaped substitutions, which are literal text", () => {
    const commands: string[] = [
      "echo '$(git reset --hard)'",
      'echo "\\$(git reset --hard)"',
      "git commit -m 'run $(git clean -fd) later'",
      'echo "it\'s $(date) and don\'t"',
    ];
    for (const command of commands) {
      expect(findDestructiveCommand(command)).toBeUndefined();
    }
  });
});

describe("given guard-destructive pre-hook, when evaluating file truncation, then flag bare truncation and allow ordinary redirects", () => {
  it("flags truncate and bare redirects", () => {
    const commands: string[] = ["truncate -s0 app.log", "truncate --size=0 app.log", "> app.log", ": > app.log", "make; > app.log", "ls && >app.log"];
    for (const command of commands) {
      expect(findDestructiveCommand(command)?.category).toBe("filesystem");
    }
  });

  it("allows ordinary redirects, appends, fd duplication, and /dev/null", () => {
    const commands: string[] = [
      "echo hi > out.txt",
      "ls > out.txt",
      "cat a >> out.txt",
      "cmd 2>&1",
      "cmd > /dev/null 2>&1",
      "> /dev/null",
      "cat > notes.md <<'EOF'\n> quoted line\nEOF",
    ];
    for (const command of commands) {
      expect(findDestructiveCommand(command)).toBeUndefined();
    }
  });
});

describe("given guard-destructive pre-hook, when inspecting non-bash tools, then eval code and TablePlus SQL are guarded", () => {
  it("inspects shell commands inside eval code", () => {
    const found = findDestructiveToolCall("eval", { language: "py", code: 'sh("git reset --hard")' });
    expect(found?.hit.category).toBe("git");
    expect(findDestructiveToolCall("eval", { language: "py", code: "print(1 + 1)" })).toBeUndefined();
  });

  it("flags DROP, TRUNCATE and DELETE without WHERE in execute_query", () => {
    const queries: string[] = ["DROP TABLE users", "truncate table logs", "TRUNCATE logs", 'select 1;\ntruncate "logs"', "DELETE FROM users", "delete from users;", "delete from a;\ndelete from b where id = 1;"];
    for (const query of queries) {
      expect(findDestructiveToolCall("mcp__tableplus_execute_query", { query })?.hit.category).toBe("database");
    }
  });

  it("allows scoped DELETE, plain reads and writes, and ignores read-only queries and other tools", () => {
    const queries: string[] = ["delete from users where id = 1", "DELETE FROM users\nWHERE id = 1;", "select * from users", "update users set a = 1 where id = 2", "insert into t values ('git push')"];
    for (const query of queries) {
      expect(findDestructiveToolCall("mcp__tableplus_execute_query", { query })).toBeUndefined();
    }
    expect(findDestructiveToolCall("mcp__tableplus_execute_read_query", { query: "DROP TABLE users" })).toBeUndefined();
    expect(findDestructiveToolCall("write", { path: "a.txt", content: "git reset --hard" })).toBeUndefined();
  });

  it("does not run shell patterns against SQL text", () => {
    expect(findDestructiveToolCall("mcp__tableplus_execute_query", { query: "select 'git reset --hard'" })).toBeUndefined();
  });
});
