import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const OP = join(import.meta.dir, "../scripts/op.ts");
const ENV = { ...process.env, OPENPENCIL_TELEMETRY: "0" };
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

- Pages: \`01 Screens\`, \`Wireframes\`, \`03 Components\`, \`Archive\`
`;

const SCOPES = `## Scopes

| Scope | Code path | Document | Contract |
| --- | --- | --- | --- |
| shop | **/src/shop/** | .openpencil-design/shop.fig | shop/OPENPENCIL.md |
| admin | apps/*/admin/** | | admin/OPENPENCIL.md |
`;

const SECTIONS = "- Sections: one per `Feature`\n";

function base(parts: { scopes?: string; breakpoints?: string; sections?: string } = {}): string {
  return [
    "# Contract\n",
    parts.scopes ?? "",
    "## Sources\n\n- Code tokens: tokens.css\n",
    parts.breakpoints ?? BREAKPOINTS,
    FILES + (parts.sections ?? ""),
    "## Naming\n\n- Tokens: `space/*`\n",
    "## Rules\n\n- Themes: light only\n",
  ].join("\n");
}

function repo(files: Record<string, string>): string {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "openpencil-design-")));
  repos.push(root);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

function scopedRepo(scopes = SCOPES): string {
  return repo({
    ".openpencil-design/OPENPENCIL.md": base({ scopes }),
    ".openpencil-design/shop/OPENPENCIL.md": "## Rules\n\n- Themes: dark\n",
    ".openpencil-design/admin/OPENPENCIL.md": "## Rules\n\n- Themes: dark\n",
    "apps/web/admin/page.ts": "",
  });
}

interface Run {
  exitCode: number;
  stdout: string;
  stderr: string;
}

function run(cwd: string, command: string[]): Run {
  const result = Bun.spawnSync(command, { cwd, env: ENV, stdout: "pipe", stderr: "pipe" });
  return { exitCode: result.exitCode, stdout: result.stdout.toString(), stderr: result.stderr.toString() };
}

const op = (cwd: string, ...args: string[]): Run => run(cwd, ["bun", OP, ...args]);

describe("given a target, when op resolves it, then the right contract applies", () => {
  it("given no contract, when context runs, then it points at init and audit fails", () => {
    const root = repo({ "a.ts": "" });
    const context = op(root, "context");
    expect(context.stdout).toContain("contract: none");
    expect(context.exitCode).toBe(0);
    expect(op(root, "audit").exitCode).toBe(1);
  });

  it.each([
    ["scope name", "shop", "shop"],
    ["document", ".openpencil-design/shop.fig", "shop"],
    ["code path", "web/src/shop/cart/Cart.vue", "shop"],
    ["middle glob", "apps/web/admin/page.ts", "admin"],
  ])("given a %s, when context runs, then it lists base before overlay", (_kind, target, scope) => {
    const root = scopedRepo();
    const result = op(root, "context", target);
    expect(result.stdout).toContain(`scope: ${scope}\n`);
    expect(result.stdout).toContain(
      `read:\n  - ${root}/.openpencil-design/OPENPENCIL.md\n  - ${root}/.openpencil-design/${scope}/OPENPENCIL.md\n`,
    );
  });

  it("given a target outside every scope, when any subcommand runs, then it fails and names the scopes", () => {
    const root = scopedRepo();
    for (const command of ["context", "screen", "audit"]) {
      const result = op(root, command, "src/util.ts");
      expect(result.exitCode).toBe(1);
      expect(result.stderr).toContain("shop, admin");
      expect(result.stdout).toBe("");
    }
  });

  it("given a .pen target, when any subcommand runs, then it fails and points at migration", () => {
    const root = repo({ ".openpencil-design/OPENPENCIL.md": base(), "design.pen": "{}" });
    for (const command of ["context", "screen", "audit"]) {
      const result = op(root, command, "design.pen");
      expect(result.exitCode).toBe(1);
      expect(result.stderr).toContain("reference/migrate.md");
      expect(result.stdout).toBe("");
    }
  });

  it("given a scope whose document is a .pen file, when check runs, then it fails", () => {
    const result = op(scopedRepo(SCOPES.replace("shop.fig", "shop.pen")), "check");
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain("shop.pen is read-only input");
  });

  it("given an unreadable breakpoint size, when check runs, then the error names file, section and cause", () => {
    const root = repo({ ".openpencil-design/OPENPENCIL.md": base({ breakpoints: BREAKPOINTS.replace("390×844", "phone") }) });
    const result = op(root, "check");
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(".openpencil-design/OPENPENCIL.md: ## Breakpoints");
    expect(result.stderr).toContain("phone");
  });
});

describe("given a contract, when it says how screens are grouped, then only one section per feature is accepted", () => {
  it("given another grouping on the Sections line, when check runs, then it fails and names the line", () => {
    const result = op(repo({ ".openpencil-design/OPENPENCIL.md": base({ sections: "- Sections: one per device\n" }) }), "check");
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain("- Sections:");
  });

  it("given no Sections line, when arrange runs, then it fails and prints no code", () => {
    const result = op(repo({ ".openpencil-design/OPENPENCIL.md": base() }), "arrange");
    expect(result.exitCode).toBe(1);
    expect(result.stdout).toBe("");
  });
});

const DOCUMENT = ".openpencil-design/app.fig";

const SETUP = `const [screens] = figma.root.children;
screens.name = "01 Screens";
for (const node of [...screens.children]) node.remove();
for (const name of ["Wireframes", "03 Components", "Archive"]) figma.createPage().name = name;
const collection = figma.variables.createVariableCollection("Tokens");
const define = (name, type, value) => figma.variables.createVariable(name, collection, type).setValueForMode(collection.defaultModeId, value);
define("color/bg", "COLOR", { r: 1, g: 1, b: 1, a: 1 });
define("color/fg", "COLOR", { r: 0, g: 0, b: 0, a: 1 });
define("space/md", "FLOAT", 16);
define("font/size/title", "FLOAT", 20);
define("font/family/sans", "STRING", "Inter");`;

const BOUND_SCREEN = `const screen = Screen("Cart_List_Empty", "Large", { fill: "color/bg" });
screen.setBoundVariable("itemSpacing", Token("space/md"));
await TextNode(screen, "Cart", { family: "font/family/sans", size: "font/size/title", fill: "color/fg" });`;

/** Breaks the contract in one way per node, next to look-alikes the audit must accept. */
const BREAKAGE = `await figma.loadAllPagesAsync();
const [screens, wireframes, components] = figma.root.children;
const screen = screens.children[0];
const button = figma.createComponent();
components.appendChild(button);
button.name = "PrimaryButton";
button.fills = [];
const label = figma.createRectangle();
button.appendChild(label);
label.name = "Inherited";
label.fills = [{ type: "SOLID", color: { r: 0, g: 1, b: 0 } }];
const instance = button.createInstance();
screen.appendChild(instance);
instance.name = "Pay";
instance.children[0].strokes = [{ type: "SOLID", color: { r: 1, g: 0, b: 1 } }];
const raw = figma.createFrame();
screen.appendChild(raw);
raw.name = "Raw";
raw.fills = [{ type: "SOLID", color: { r: 1, g: 0, b: 0 } }];
raw.layoutMode = "VERTICAL";
raw.itemSpacing = 9;
raw.cornerRadius = 4;
const retired = figma.createFrame();
screen.appendChild(retired);
retired.name = "Retired";
retired.visible = false;
const host = figma.createComponent();
components.appendChild(host);
host.name = "Card";
host.fills = [];
const body = figma.createFrame();
host.appendChild(body);
body.name = "Body";
body.fills = [];
openpencil.createSlot(body);
const card = host.createInstance();
screen.appendChild(card);
const content = figma.createRectangle();
card.findOne((node) => node.type === "SLOT").appendChild(content);
content.name = "SlotContent";
content.fills = [{ type: "SOLID", color: { r: 0, g: 0, b: 1 } }];
const wire = figma.createFrame();
wireframes.appendChild(wire);
wire.name = "Cart_List_Wire_Large";
wire.resize(1920, 1080);
wire.clipsContent = true;
wire.fills = [{ type: "SOLID", color: { r: 0.8, g: 0.8, b: 0.8 } }];
const section = figma.createSection();
screens.appendChild(section);
const nested = figma.createFrame();
section.appendChild(nested);
nested.name = "Cart_Pay_Done_Narrow";
nested.resize(300, 844);
nested.clipsContent = true;
nested.fills = [];`;

describe.skipIf(!Bun.which("openpencil"))("given a .fig document, when printed code runs in openpencil eval", () => {
  let root = "";

  const evaluate = (document: string, code: string, ...flags: string[]): Run =>
    run(root, ["openpencil", "eval", document, ...flags, "-c", code]);

  function write(document: string, code: string): void {
    const result = evaluate(document, code, "-w");
    expect(result.stderr + result.stdout).not.toContain("✗");
    expect(result.exitCode).toBe(0);
  }

  function audit(document: string, ...args: string[]): string[] {
    const result = evaluate(document, op(root, "audit", ...args).stdout);
    expect(result.exitCode).toBe(0);
    return result.stdout.trim().split("\n");
  }

  beforeAll(() => {
    root = repo({ ".openpencil-design/OPENPENCIL.md": base(), "empty.html": "<div></div>" });
    expect(run(root, ["openpencil", "import", "empty.html", "-o", DOCUMENT]).exitCode).toBe(0);
    write(DOCUMENT, SETUP);
    write(DOCUMENT, `${op(root, "screen").stdout}\n${BOUND_SCREEN}`);
  }, 60_000);

  it("given a screen built with the helpers, then it has the contract's size and passes the audit", () => {
    const facts = evaluate(DOCUMENT, "const [s] = figma.currentPage.children; return [s.name, s.width, s.height, s.clipsContent]", "--json");
    expect(JSON.parse(facts.stdout)).toEqual(["Cart_List_Empty_Large", 1920, 1080, true]);
    expect(audit(DOCUMENT)).toEqual(["AUDIT PASS 1 screens"]);
  }, 60_000);

  it.each([
    ['Screen("Cart_List", "Large")', "Feature_Screen_State"],
    ['Screen("Cart_List_Empty", "Huge")', "Large, Narrow"],
  ])("given %s, then it throws and writes nothing", (call, message) => {
    const before = readFileSync(join(root, DOCUMENT));
    const result = evaluate(DOCUMENT, `${op(root, "screen").stdout}\n${call};`, "-w");
    expect(result.exitCode).toBe(1);
    expect(result.stderr + result.stdout).toContain(message);
    expect(readFileSync(join(root, DOCUMENT))).toEqual(before);
  }, 60_000);

  it("given literals, overrides and slot content, then only what the document owns or overrides fails", () => {
    copyFileSync(join(root, DOCUMENT), join(root, "broken.fig"));
    write("broken.fig", BREAKAGE);
    const lines = audit("broken.fig");
    const failures = lines.slice(2).join("\n");
    for (const expected of ["#ff0000", "#ff00ff", "#0000ff", "itemSpacing", "cornerRadius", "Cart_Pay_Done_Narrow", "Cart_Pay has no Large"]) {
      expect(failures).toContain(expected);
    }
    expect(failures.match(/#00ff00/g)).toHaveLength(1);
    expect(failures).not.toContain("Retired");
    expect(failures).not.toContain("#cccccc");
    expect(audit("broken.fig", "--require", "Narrow").join("\n")).not.toContain("Cart_Pay has no");
  }, 120_000);
});

/** Loose screens in canvas order Cart_List_Empty, Cart_List_Full, Pay_Form_Default, Cart_Item_Default, and one label. */
const LOOSE = `const add = (name, x, y, width = 1920, height = 1080) => {
  const frame = figma.createFrame();
  figma.currentPage.appendChild(frame);
  frame.name = name;
  frame.resize(width, height);
  frame.x = x;
  frame.y = y;
  frame.clipsContent = true;
  frame.fills = [];
};
add("Cart_Item_Default_Large", 0, 3000);
add("Pay_Form_Default_Large", 6000, 0);
add("Cart_List_Full_Large", 3000, 0);
add("Cart_List_Empty_Large", 0, 0);
add("Section_Cart", 0, -200, 400, 60);`;

const LAYOUT = `return figma.currentPage.children.filter((node) => node.type === "SECTION").map((section) => ({
  name: section.name,
  box: [section.x, section.y, section.width, section.height],
  screens: section.children.map((screen) => [screen.name, screen.x, screen.y]),
}));`;

interface PlacedSection {
  name: string;
  box: [number, number, number, number];
  screens: [string, number, number][];
}

describe.skipIf(!Bun.which("openpencil"))("given a contract with one section per feature, when screens are placed", () => {
  let root = "";

  function write(code: string): string {
    const result = run(root, ["openpencil", "eval", DOCUMENT, "-w", "-c", code]);
    expect(result.stderr + result.stdout).not.toContain("✗");
    expect(result.exitCode).toBe(0);
    return result.stdout;
  }

  function layout(): PlacedSection[] {
    return JSON.parse(run(root, ["openpencil", "eval", DOCUMENT, "--json", "-c", LAYOUT]).stdout) as PlacedSection[];
  }

  /** Screen names per row, top to bottom, each left to right. */
  function rows(section: PlacedSection | undefined): string[][] {
    const byTop = Map.groupBy(section?.screens ?? [], ([, , y]) => y);
    return [...byTop].sort(([a], [b]) => a - b).map(([, row]) => row.sort((a, b) => a[1] - b[1]).map(([name]) => name));
  }

  beforeEach(() => {
    root = repo({ ".openpencil-design/OPENPENCIL.md": base({ sections: SECTIONS }), "empty.html": "<div></div>" });
    expect(run(root, ["openpencil", "import", "empty.html", "-o", DOCUMENT]).exitCode).toBe(0);
    write(SETUP);
    write(LOOSE);
  }, 60_000);

  it("given loose screens, then arrange gives each feature a section, each screen a row, and a repeat moves nothing", () => {
    const audit = (): string => run(root, ["openpencil", "eval", DOCUMENT, "-c", op(root, "audit").stdout]).stdout;
    expect(audit()).toContain("Cart_List_Empty_Large");
    expect(write(op(root, "arrange").stdout)).toContain("Section_Cart");

    const placed = layout();
    expect(placed.map((section) => section.name)).toEqual(["Cart", "Pay"]);
    expect(rows(placed[0])).toEqual([["Cart_List_Empty_Large", "Cart_List_Full_Large"], ["Cart_Item_Default_Large"]]);
    const [cart, pay] = placed.map((section) => section.box);
    expect(cart![1] + cart![3]).toBeLessThan(pay![1]);
    for (const section of placed) {
      for (const [, x, y] of section.screens) {
        expect(x + 1920).toBeLessThan(section.box[2]);
        expect(y + 1080).toBeLessThan(section.box[3]);
      }
    }
    expect(audit()).not.toContain("belongs in section");

    write(op(root, "arrange").stdout);
    expect(layout()).toEqual(placed);
  }, 120_000);

  it("given a frame dragged roughly into place, then arrange keeps the new order and evens the row", () => {
    write(op(root, "arrange").stdout);
    write('const full = figma.currentPage.findOne((node) => node.name === "Cart_List_Full_Large"); full.x = -500; full.y += 40;');
    write(op(root, "arrange").stdout);
    expect(rows(layout()[0])[0]).toEqual(["Cart_List_Full_Large", "Cart_List_Empty_Large"]);
  }, 120_000);

  it("given a new screen, then Screen adds it at the end of its row and the section below makes room", () => {
    write(op(root, "arrange").stdout);
    write(`${op(root, "screen").stdout}\nScreen("Cart_List_Error", "Large"); Screen("Cart_Done_Default", "Large"); Screen("Help_Home_Default", "Large");`);
    const placed = layout();
    expect(placed.map((section) => section.name)).toEqual(["Cart", "Pay", "Help"]);
    expect(rows(placed[0])).toEqual([
      ["Cart_List_Empty_Large", "Cart_List_Full_Large", "Cart_List_Error_Large"],
      ["Cart_Item_Default_Large"],
      ["Cart_Done_Default_Large"],
    ]);
    expect(placed[0]!.box[1] + placed[0]!.box[3]).toBeLessThan(placed[1]!.box[1]);
  }, 120_000);

  it("given a screen in another feature's section, then the audit names its section and arrange moves it", () => {
    write(op(root, "arrange").stdout);
    write('const section = figma.currentPage.children.find((node) => node.name === "Cart"); section.appendChild(figma.currentPage.findOne((node) => node.name === "Pay_Form_Default_Large"));');
    expect(run(root, ["openpencil", "eval", DOCUMENT, "-c", op(root, "audit").stdout]).stdout).toContain("belongs in section Pay");
    write(op(root, "arrange").stdout);
    expect(rows(layout().find((section) => section.name === "Pay"))).toEqual([["Pay_Form_Default_Large"]]);
  }, 120_000);
});
