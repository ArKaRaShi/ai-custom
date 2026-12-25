import { afterAll, describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const PEN = join(import.meta.dir, "../scripts/pen.ts");
const repos: string[] = [];

afterAll(() => {
  for (const repo of repos) rmSync(repo, { recursive: true, force: true });
});

const BREAKPOINTS = `## Breakpoints

| Name | Size | Default | Required |
| --- | --- | --- | --- |
| Large | 1920×1080 | ✓ | ✓ |
| Narrow | 390×844 | | |
`;

const FILES = `## Files

- Pages: \`01 Screens\`, \`Wireframes\`, \`Components\`, \`Archive\`
`;

const SCOPES = `## Scopes

| Scope | Code path | Document | Contract |
| --- | --- | --- | --- |
| shop | **/src/shop/** | .pen-design/shop.pen | shop/PEN.md |
| admin | apps/*/admin/** | | admin/PEN.md |
`;

function base(parts: { scopes?: string; breakpoints?: string; files?: string } = {}): string {
  return [
    "# Contract\n",
    parts.scopes ?? "",
    "## Sources\n\n- Code tokens: tokens.css\n",
    parts.breakpoints ?? BREAKPOINTS,
    parts.files ?? FILES,
    "## Naming\n\n- Tokens: `space.*`\n",
    "## Rules\n\n- Themes: light only\n",
  ].join("\n");
}

function repo(files: Record<string, string>): string {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "pen-design-")));
  repos.push(root);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

function scopedRepo(shop = "## Rules\n\n- Themes: dark\n"): string {
  return repo({
    ".pen-design/PEN.md": base({ scopes: SCOPES }),
    ".pen-design/shop/PEN.md": shop,
    ".pen-design/admin/PEN.md": "## Rules\n\n- Themes: dark\n",
    "apps/web/admin/page.ts": "",
  });
}

function pen(cwd: string, ...args: string[]): { exitCode: number; stdout: string; stderr: string } {
  const result = Bun.spawnSync(["bun", PEN, ...args], { cwd, stdout: "pipe", stderr: "pipe" });
  return { exitCode: result.exitCode, stdout: result.stdout.toString(), stderr: result.stderr.toString() };
}

interface CanvasNode {
  id: string;
  type?: string;
  name?: string;
  children?: CanvasNode[];
  [property: string]: unknown;
}

interface Ctx {
  node: CanvasNode;
  page: string;
  parentCtx?: Ctx;
  depth: number;
  bounds: { width: number; height: number };
}

/**
 * Run a printed snippet against stand-ins for the globals in pen.dev's `execute.md`:
 * `Get(visit)` walks top-down with pages at depth 0 and does not enter instances.
 * It also visits imported pages, which `Pages()` does not list.
 */
function runAudit(snippet: string, pages: Record<string, CanvasNode[]>, imported: CanvasNode[] = []): string[] {
  const printed: string[] = [];
  const roots = Object.entries(pages).map(([name, children], index) => ({ id: `page${index}`, name, children }));
  const walk = (node: CanvasNode, visit: (node: CanvasNode, ctx: Ctx) => void, page: string, parentCtx?: Ctx): void => {
    const ctx: Ctx = { node, page, depth: parentCtx ? parentCtx.depth + 1 : 0, bounds: { width: 10, height: 10 } };
    if (parentCtx) ctx.parentCtx = parentCtx;
    visit(node, ctx);
    for (const child of node.children ?? []) walk(child, visit, page, ctx);
  };
  new Function("Pages", "Get", "Print", snippet)(
    () => roots.map(({ id, name }) => ({ id, name, isActive: id === "page0" })),
    (visit: (node: CanvasNode, ctx: Ctx) => void) => [...roots, { id: "i:page", children: imported }].forEach((root) => walk(root, visit, root.id)),
    (...values: unknown[]) => printed.push(values.join(" ")),
  );
  return printed;
}

function screen(...children: CanvasNode[]): CanvasNode {
  return { id: "s1", type: "frame", name: "Cart_List_Empty_Large", width: 1920, height: 1080, clip: true, children };
}

const plainRepo = repo({ ".pen-design/PEN.md": base() });
const plainAudit = pen(plainRepo, "audit").stdout;
const audit = (pages: Record<string, CanvasNode[]>): string[] => runAudit(plainAudit, pages);

describe("given a target, when pen resolves it, then the right contract applies", () => {
  it("given a base without scopes, when any target is named, then the base alone applies", () => {
    const result = pen(plainRepo, "context", "src/anything.ts");
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("scope: none (base only)");
    expect(result.stdout).toContain(`  - ${plainRepo}/.pen-design/PEN.md`);
  });

  it("given no contract, when context runs, then it points at init and audit fails", () => {
    const root = repo({ "a.ts": "" });
    expect(pen(root, "context").stdout).toContain("contract: none");
    expect(pen(root, "context").exitCode).toBe(0);
    expect(pen(root, "audit").exitCode).toBe(1);
  });

  it.each([
    ["scope name", "shop", "shop"],
    ["document", ".pen-design/shop.pen", "shop"],
    ["leading glob", "web/src/shop/cart/Cart.vue", "shop"],
    ["leading glob at the root", "src/shop/Cart.vue", "shop"],
    ["leading glob on the folder itself", "web/src/shop", "shop"],
    ["leading glob under a dot folder", ".worktrees/x/src/shop/Cart.vue", "shop"],
    ["middle glob", "apps/web/admin/page.ts", "admin"],
  ])("given a %s, when context runs, then it lists base before overlay", (_kind, target, scope) => {
    const root = scopedRepo();
    const result = pen(root, "context", target);
    expect(result.stdout).toContain(`scope: ${scope}\n`);
    expect(result.stdout).toContain(`read:\n  - ${root}/.pen-design/PEN.md\n  - ${root}/.pen-design/${scope}/PEN.md\n`);
    expect(result.exitCode).toBe(0);
  });

  it.each(["web/src/shopping/Cart.vue", "apps/web/public/page.ts", "src/util.ts", "nosuch"])(
    "given %s outside every scope, when any subcommand runs, then it fails and names the scopes",
    (target) => {
      const root = scopedRepo();
      for (const command of ["context", "screen", "audit"]) {
        const result = pen(root, command, target);
        expect(result.exitCode).toBe(1);
        expect(result.stderr).toContain("shop, admin");
        expect(result.stdout).toBe("");
      }
    },
  );
});

describe("given contract Markdown, when pen reads it, then every subcommand understands it the same way", () => {
  it("given example tables in a code fence, when read, then they are ignored", () => {
    const example = "```markdown\n## Scopes\n\n| Scope | Code path | Document | Contract |\n| --- | --- | --- | --- |\n| ghost | a/** | | ghost.md |\n\n## Breakpoints\n\n| Name | Size | Default | Required |\n| --- | --- | --- | --- |\n| Fake | 1×1 | | ✓ |\n```\n";
    const root = repo({ ".pen-design/PEN.md": example + base(), "a/b.ts": "" });
    expect(pen(root, "check").exitCode).toBe(0);
    expect(pen(root, "context", "a/b.ts").stdout).toContain("scope: none (base only)");
    expect(pen(root, "screen", "a/b.ts").stdout).not.toContain("Fake");
  });

  it.each([
    ["an unreadable size", BREAKPOINTS.replace("390×844", "phone"), "phone"],
    ["a missing column", BREAKPOINTS.replaceAll(" Size |", " Dimensions |"), "size"],
    ["no table", "## Breakpoints\n\nTo be decided.\n", "no table"],
    ["an unknown Required mark", BREAKPOINTS.replace("| ✓ | ✓ |", "| ✓ | yes |"), "yes"],
  ])("given %s, when check or audit runs, then the error names file, section and cause", (_kind, breakpoints, cause) => {
    const root = repo({ ".pen-design/PEN.md": base({ breakpoints }) });
    for (const command of ["check", "audit"]) {
      const result = pen(root, command);
      expect(result.exitCode).toBe(1);
      expect(result.stderr).toContain(".pen-design/PEN.md: ## Breakpoints");
      expect(result.stderr).toContain(cause);
    }
  });

  it("given an overlay Files heading without Pages, when audit runs, then the error names the overlay", () => {
    const result = pen(scopedRepo("## Files\n\n- Documents: x.pen\n"), "audit", "shop");
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(".pen-design/shop/PEN.md: ## Files");
  });

  it("given a missing overlay, when context runs, then it fails instead of applying the base", () => {
    const root = repo({ ".pen-design/PEN.md": base({ scopes: SCOPES }) });
    const result = pen(root, "context", "shop");
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(".pen-design/shop/PEN.md");
  });

  it("given a valid contract set, when check runs, then it counts the contracts", () => {
    const result = pen(scopedRepo(), "check");
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("ok: 3 contracts checked");
  });
});

describe("given a contract, when screen output runs, then it inserts frames at the contract's size", () => {
  const make = (name: string, breakpoint: string): Record<string, unknown> => {
    let inserted: Record<string, unknown> = {};
    const snippet = pen(plainRepo, "screen").stdout;
    new Function("Pages", "Insert", "args", `var SIZES, Screen; ${snippet}; Screen(...args);`)(
      () => [{ id: "p", name: "01 Screens", isActive: true }],
      (_parent: string, node: Record<string, unknown>) => { inserted = node; },
      [name, breakpoint, { fill: "$color.bg" }],
    );
    return inserted;
  };

  it("given a valid name, then name, size and clip are set", () => {
    expect(make("Cart_List_Empty", "Narrow")).toEqual({
      type: "frame", name: "Cart_List_Empty_Narrow", width: 390, height: 844, clip: true, fill: "$color.bg",
    });
  });

  it("given a bad name or breakpoint, then it throws", () => {
    expect(() => make("Cart_List", "Narrow")).toThrow("Feature_Screen_State");
    expect(() => make("Cart_List_Empty", "Huge")).toThrow("Large, Narrow");
  });
});

describe("given a canvas, when audit output runs, then it reports what breaks the contract", () => {
  it("given a bound screen, then it passes", () => {
    const text = { id: "t", type: "text", name: "Title", fontSize: "$font.size.title", fontFamily: "$font.family.sans", fill: "$color.fg" };
    const stack = { id: "f", type: "frame", name: "Stack", gap: "$space.md", padding: ["$space.sm", 0], cornerRadius: 0, children: [text] };
    expect(audit({ "01 Screens": [screen(stack)] })).toEqual(["AUDIT PASS 1 screens"]);
  });

  it("given a wrong name, size or clip, then each fails", () => {
    const lines = audit({ "01 Screens": [{ id: "a", type: "frame", name: "Cart" }, { ...screen(), width: 100, clip: false }] }).join("\n");
    expect(lines).toContain("name: Cart (a)");
    expect(lines).toContain("100x1080");
    expect(lines).toContain("clip: Cart_List_Empty_Large (s1)");
  });

  it("given a required breakpoint is missing, then it fails, and --require replaces the set", () => {
    const narrow = { ...screen(), name: "Cart_List_Empty_Narrow", width: 390, height: 844 };
    expect(audit({ "01 Screens": [narrow] }).join("\n")).toContain("Cart_List has no Large");
    const overridden = pen(plainRepo, "audit", "--require", "Narrow").stdout;
    expect(runAudit(overridden, { "01 Screens": [narrow] })).toEqual(["AUDIT PASS 1 screens"]);
    expect(pen(plainRepo, "audit", "--require", "Huge").exitCode).toBe(1);
    expect(pen(plainRepo, "audit", "--require").exitCode).toBe(1);
  });

  it.each([
    ["gap", { gap: 12 }, "12"],
    ["padding", { padding: ["$space.md", 7] }, "7"],
    ["cornerRadius", { cornerRadius: [0, 0, 8, 8] }, "8"],
    ["fontSize", { type: "text", fontSize: 13, fontFamily: "$font.family.sans" }, "13"],
    ["fontFamily", { type: "text", fontSize: "$font.size.body", fontFamily: "Inter" }, "Inter"],
    ["fontSize", { type: "text", fontFamily: "$font.family.sans" }, "14"],
    ["fontFamily", { type: "text", fontSize: "$font.size.body" }, "Inter"],
    ["fill", { fill: "#ff0000" }, "#ff0000"],
    ["fill", { fill: { type: "mesh_gradient", colors: ["$color.a", "#00ff00"] } }, "#00ff00"],
    ["stroke", { stroke: [{ type: "gradient", colors: [{ color: "#0000ff", position: 0 }] }] }, "#0000ff"],
    ["effect", { effect: { type: "shadow", color: "#00000040", blur: 4 } }, "#00000040"],
  ])("given an unbound %s, then the failure names frame, node, property and value", (property, props, value) => {
    const [total, , failure] = audit({ "01 Screens": [screen({ id: "n", type: "frame", name: "Target", ...props })] });
    expect(total).toBe("AUDIT FAIL 1");
    for (const part of [property, value, "Cart_List_Empty_Large", "Target (n)"]) expect(failure).toContain(part);
  });

  it("given literals in instance overrides, then the failure names the overridden child", () => {
    const instance = {
      id: "r", type: "ref", name: "Button", ref: "c", gap: 5,
      descendants: {
        label: { fill: "#ff0000", content: "Pay" },
        slot: { type: "frame", children: [{ id: "x", type: "text", name: "New", fontSize: 11, fontFamily: "$font.family.sans" }] },
      },
    };
    const lines = audit({ "01 Screens": [screen(instance)] });
    expect(lines[0]).toBe("AUDIT FAIL 3");
    const failures = lines.slice(2).join("\n");
    expect(failures).toContain("label");
    expect(failures).toContain("#ff0000");
    expect(failures).toContain("11");
  });

  it("given an imported library, then its nodes are skipped and overrides on its instances are not", () => {
    const library = [{ id: "i:c", type: "frame", name: "PButton", gap: 7, children: [{ id: "i:l", type: "text", name: "Label", fontSize: 13 }] }];
    const instance = { id: "r", type: "ref", name: "Pay", ref: "i:c", descendants: { "i:l": { fill: "#ff0000" } } };
    expect(runAudit(plainAudit, { "01 Screens": [screen()] }, library)).toEqual(["AUDIT PASS 1 screens"]);
    const lines = runAudit(plainAudit, { "01 Screens": [screen(instance)] }, library);
    expect(lines[0]).toBe("AUDIT FAIL 1");
    expect(lines[2]).toContain("#ff0000");
  });

  it("given many failures, then the second line totals them per kind", () => {
    const nodes = Array.from({ length: 80 }, (_, index) => ({ id: `n${index}`, type: "frame", name: "Row", gap: 4 }));
    const lines = audit({ "01 Screens": [screen(...nodes, { id: "z", type: "frame", name: "Z", padding: 3 })] });
    expect(lines[0]).toBe("AUDIT FAIL 81");
    expect(lines[1]).toContain("gap 80");
    expect(lines[1]).toContain("padding 1");
    expect(lines.at(-1)).toContain("21 more");
  });

  it("given a wireframe, then literal colours pass and literal spacing fails", () => {
    expect(audit({ Wireframes: [{ ...screen(), fill: "#cccccc" }] })).toEqual(["AUDIT PASS 1 screens"]);
    expect(audit({ Wireframes: [{ ...screen(), gap: 4 }] })[0]).toBe("AUDIT FAIL 1");
  });

  it("given numbered pages in the contract, then their roles still apply", () => {
    const files = FILES.replace("`Components`", "`03 Components`").replace("`Archive`", "`04 Archive`");
    const numbered = pen(repo({ ".pen-design/PEN.md": base({ files }) }), "audit").stdout;
    const button = { id: "b", type: "frame", name: "Button" };
    expect(runAudit(numbered, { "03 Components": [button], "04 Archive": [{ ...button, gap: 9 }] })).toEqual(["AUDIT PASS 0 screens"]);
    expect(runAudit(numbered, { Components: [button] })[0]).toBe("AUDIT FAIL 1");
  });
});
