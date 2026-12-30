import type { HookAPI } from "@oh-my-pi/pi-coding-agent/extensibility/hooks";
import { block, type HookMeta } from "../shared/verdict";

export const HOOK_META = {
  id: "guard-destructive",
  category: "BLOCK",
  events: ["tool_call"],
  standards: [],
} satisfies HookMeta;

// Comprehensive safety guard: confirms before commands that can destroy data,
// discard uncommitted work, or overwrite remote git history.
export interface DestructivePattern {
  re: RegExp;
  category: "git" | "github" | "filesystem" | "database" | "disk";
  label: string;
}

export const DESTRUCTIVE_PATTERNS: DestructivePattern[] = [
  // --- GIT DESTRUCTIVE OPERATIONS ---
  { re: /\bgit\s+push\b.*(?:--force|-f\b)/i, category: "git", label: "git push --force (remote history overwrite)" },
  { re: /\bgit\s+push\b/i, category: "git", label: "git push (remote branch update)" },
  { re: /\bgit\s+reset\s+--hard\b/i, category: "git", label: "git reset --hard (discards uncommitted work)" },
  // `git restore --staged .` only unstages, so it stays out: restore options listed here keep the worktree target.
  { re: /\bgit\s+restore\s+(?:(?:--source[= ]\S+|--worktree|--staged\s+--worktree|--worktree\s+--staged|--overlay|--no-overlay|--ignore-unmerged|--recurse-submodules|-[SW]+)\s+)*\.(?=\s*(?:&&|;|\||$))/i, category: "git", label: "git restore/checkout . (wipes all working changes)" },
  { re: /\bgit\s+checkout\s+(?:(?:--force|-f)\s+)?(?:[^\s;&|-][^\s;&|]*\s+)?(?:--\s+)?\.(?=\s*(?:&&|;|\||$))/i, category: "git", label: "git restore/checkout . (wipes all working changes)" },
  { re: /\bgit\s+stash\s+(?:drop|clear)\b/i, category: "git", label: "git stash drop/clear (discards stashed work)" },
  { re: /\bgit\s+(?:reflog\s+(?:expire|delete)|filter-(?:branch|repo)|update-ref\s+(?:[^;&|\n]*\s)?-d)\b/i, category: "git", label: "git history/ref rewrite (loses commits or recovery points)" },
  { re: /\bgit\s+clean\s+-[a-z]*[dfx][a-z]*\b/i, category: "git", label: "git clean (permanently deletes untracked files)" },
  { re: /\bgit\s+branch\s+-D\b/i, category: "git", label: "git branch -D (force delete unmerged branch)" },

  // --- GITHUB WRITES (pull requests, labels, raw API writes) ---
  // Issue creation, edits, comments, and closing are routine agent work. Only an issue
  // operation that removes the issue or its ownership asks first.
  { re: /\bgh\s+issue\s+(?:delete|transfer)\b/i, category: "github", label: "gh issue delete/transfer (removes the issue or its ownership)" },
  { re: /\bgh\s+pr\s+(?:create|edit|close|reopen|comment|merge|ready|review|lock|unlock|update-branch)\b/i, category: "github", label: "gh pr write (creates or changes a pull request)" },
  { re: /\bgh\s+label\s+(?:create|edit|delete|clone)\b/i, category: "github", label: "gh label write (changes repository labels)" },
  { re: /\bgh\s+api\b.*(?:-X|--method)[\s=]+(?:POST|PATCH|PUT|DELETE)\b/i, category: "github", label: "gh api write request (POST, PATCH, PUT, or DELETE)" },

  // --- FILESYSTEM & SYSTEM ---
  { re: /\bchmod\s+-R\s+777\s+\//i, category: "filesystem", label: "world-writable root chmod" },
  { re: /\btruncate\s+-/i, category: "filesystem", label: "truncate file (data loss)" },
  // A redirect with no command (`> file`, `: > file`) empties the file. It only counts at the start of a
  // statement, so `cmd > out.txt` and heredoc bodies stay quiet.
  { re: /(?:^|[;&|])\s*:?\s*>(?![>&])\s*(?!\/dev\/(?:null|stdout|stderr)\b)\S/, category: "filesystem", label: "bare redirect truncates file (data loss)" },

  // --- DATABASE ---
  // `TABLE` is optional in Postgres and MySQL, but `truncate` is also a Tailwind class. Without `TABLE` it only
  // counts where a statement starts: the start of the text, after `;`, or in a client's `-c "..."` / `-e "..."`.
  { re: /\b(?:drop\s+(?:table|database|schema)|truncate\s+table)\b|(?:^|;|\s-[ce]\s*["'])\s*truncate\s+["`\w]/i, category: "database", label: "SQL drop/truncate (data loss)" },
  // A DELETE with a WHERE clause is routine; without one it empties the table.
  { re: /\bdelete\s+from\s+(?:(?!\bwhere\b)[^;])*(?:;|$)/i, category: "database", label: "SQL delete without WHERE (data loss)" },

  // --- DISK & HARDWARE ---
  { re: /\bmkfs(?:\.\w+)?\b/i, category: "disk", label: "format filesystem (mkfs)" },
  { re: /\bdd\s+.*\bof=\/dev\//i, category: "disk", label: "raw disk write (dd)" },
  { re: />\s*\/dev\/(?:disk|sd|nvme)/i, category: "disk", label: "raw disk overwrite" },
];

/**
 * Returns the command substitutions (`$(...)` and backticks) that the shell would
 * still execute inside a quoted payload. Single-quoted text is literal, so it is skipped.
 */
function executableSubstitutions(payload: string): string {
  const found: string[] = [];
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload[i];
    if (ch === "\\" && !inSingle) {
      i++;
    } else if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
    } else if (!inSingle && ch === "$" && payload[i + 1] === "(") {
      let depth = 0;
      let end = i + 1;
      for (; end < payload.length; end++) {
        if (payload[end] === "(") depth++;
        else if (payload[end] === ")" && --depth === 0) break;
      }
      found.push(payload.slice(i, end + 1));
      i = end;
    } else if (!inSingle && ch === "`") {
      const end = payload.indexOf("`", i + 1);
      const stop = end === -1 ? payload.length : end;
      found.push(payload.slice(i, stop + 1));
      i = stop;
    }
  }
  return found.join(" ; ");
}

/**
 * Strips commit messages, echo payloads, and quoted strings that are parameters
 * rather than executable shell commands. This prevents `git commit -m "docs on git clean -fd"`
 * or `echo "git reset --hard"` from falsely triggering destructive guards.
 * Command substitutions inside a stripped payload still run, so they stay in the output.
 */
export function sanitizeCommandForInspection(rawCommand: string): string {
  return rawCommand
    // Strip commit messages: git commit -m "..." or -m '...'
    .replace(/(?:-m|--message)(?:\s+|=)(?:"[\s\S]*?"|'[\s\S]*?'|\S+)/g, executableSubstitutions)
    // Strip echo / printf payloads: echo "..." or echo '...'
    .replace(/\b(?:echo|printf)\s+(?:"[\s\S]*?"|'[\s\S]*?'|[^\n;|&]+)/g, executableSubstitutions)
    // Strip grep search patterns: grep -E "..." or grep '...'
    .replace(/\b(?:grep|rg)\s+(?:-[a-zA-Z0-9_-]+\s+)*(?:"[\s\S]*?"|'[\s\S]*?')/g, executableSubstitutions);
}

export function findDestructiveCommand(command: string): DestructivePattern | undefined {
  const sanitized = sanitizeCommandForInspection(command);
  return DESTRUCTIVE_PATTERNS.find((d) => d.re.test(sanitized));
}

/** SQL is not shell: quotes hold data, so only the database patterns run, on the raw text. */
export function findDestructiveSql(query: string): DestructivePattern | undefined {
  return DESTRUCTIVE_PATTERNS.find((d) => d.category === "database" && d.re.test(query));
}

/**
 * Picks the destructive pattern a tool call would trigger. Besides `bash`, the `eval` tool
 * can run shell commands from code, and TablePlus executes arbitrary SQL, so both are inspected.
 * `write` is not: replacing a file is its normal job.
 */
export function findDestructiveToolCall(toolName: string, input: Record<string, unknown>): { hit: DestructivePattern; text: string } | undefined {
  const bashText = toolName === "bash" ? input.command : toolName === "eval" ? input.code : undefined;
  if (bashText !== undefined) {
    const text = String(bashText).trim();
    const hit = findDestructiveCommand(text);
    return hit && { hit, text };
  }
  if (toolName === "mcp__tableplus_execute_query") {
    if (typeof input.query !== "string") return undefined;
    const text = input.query.trim();
    const hit = findDestructiveSql(text);
    return hit && { hit, text };
  }
  return undefined;
}

export default function guardDestructive(pi: HookAPI): void {
  pi.on("tool_call", async (event, ctx) => {
    const found = findDestructiveToolCall(event.toolName, event.input);
    if (!found) return;
    const { hit, text: cmd } = found;

    if (!ctx.hasUI) {
      return block(HOOK_META, `destructive command (${hit.label}): "${cmd}". Run manually if needed.`);
    }

    const ok = await ctx.ui.confirm(
      `⚠️ Destructive Command (${hit.category.toUpperCase()})`,
      `The agent wants to execute:\n\n${cmd}\n\nRisk: ${hit.label}\n\nDo you want to allow this?`,
    );

    if (!ok) {
      return block(HOOK_META, `user declined ${hit.label}: "${cmd}"`);
    }
  });
}
