/**
 * The only reader of OpenPencil contracts: `.openpencil-design/OPENPENCIL.md` plus one overlay per scope.
 * A heading in an overlay replaces the whole base heading.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";

export interface Breakpoint {
  width: number;
  height: number;
  required: boolean;
}

/** Page names by the role the audit gives them. */
export interface PageRoles {
  components: string;
  wireframes: string;
  archive: string;
}

export interface Contract {
  /** Contract files to read, base first. */
  files: string[];
  scope: string | null;
  document: string | null;
  breakpoints: Record<string, Breakpoint>;
  pages: PageRoles;
  /** Every screen sits in a section named after its feature. False when the contract groups screens its own way. */
  sectionPerFeature: boolean;
}

export type Resolution =
  | { kind: "missing" }
  | { kind: "invalid"; errors: string[] }
  | { kind: "unscoped"; base: string; scopes: string[] }
  | { kind: "resolved"; contract: Contract };

export interface CheckReport {
  errors: string[];
  warnings: string[];
  checked: number;
}

interface Scope {
  name: string;
  codePath: string;
  document: string;
  contract: string;
}

type Sections = Map<string, string[]>;
type Row = Record<string, string>;

const HEADINGS = ["Sources", "Breakpoints", "Files", "Naming", "Rules"];

function isFile(path: string): boolean {
  return statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;
}

function findBase(start: string): string | null {
  const isDirectory = statSync(start, { throwIfNoEntry: false })?.isDirectory() ?? false;
  for (let dir = isDirectory ? start : dirname(start); ; dir = dirname(dir)) {
    const candidate = join(dir, ".openpencil-design", "OPENPENCIL.md");
    if (isFile(candidate)) return candidate;
    if (dir === dirname(dir)) return null;
  }
}

function rootOf(base: string): string {
  return dirname(dirname(base));
}

function label(base: string, file: string): string {
  return relative(rootOf(base), file).split(sep).join("/");
}

/** Trimmed lines per `## ` heading, without fenced code. */
function readSections(file: string): Sections {
  const sections: Sections = new Map();
  let current: string[] | null = null;
  let fenced = false;
  for (const raw of readFileSync(file, "utf8").split("\n")) {
    const line = raw.trim();
    if (line.startsWith("```")) {
      fenced = !fenced;
    } else if (!fenced && line.startsWith("## ")) {
      current = [];
      sections.set(line.slice(3).trim(), current);
    } else if (!fenced) {
      current?.push(line);
    }
  }
  return sections;
}

function readTable(lines: string[], columns: string[], where: string, errors: string[]): Row[] {
  const [header, ...body] = lines
    .filter((line) => line.startsWith("|"))
    .map((line) => line.replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim().replace(/^`+|`+$/g, "")));
  if (header === undefined) {
    errors.push(`${where} has no table`);
    return [];
  }
  const keys = header.map((cell) => cell.toLowerCase());
  const missing = columns.filter((column) => !keys.includes(column));
  if (missing.length > 0) {
    errors.push(`${where} table is missing columns: ${missing.join(", ")}`);
    return [];
  }
  const rows: Row[] = [];
  for (const cells of body) {
    if (cells.every((cell) => /^[-: ]*$/.test(cell))) continue;
    if (cells.length === keys.length) rows.push(Object.fromEntries(keys.map((key, index) => [key, cells[index]!])));
    else errors.push(`${where} row has ${cells.length} cells, expected ${keys.length}`);
  }
  if (rows.length === 0 && errors.length === 0) errors.push(`${where} table has no rows`);
  return rows;
}

function readScopes(base: string, errors: string[]): Scope[] {
  const lines = readSections(base).get("Scopes");
  if (lines === undefined) return [];
  const where = `${label(base, base)}: ## Scopes`;
  const scopes = readTable(lines, ["scope", "code path", "document", "contract"], where, errors).map((row) => ({
    name: row["scope"]!,
    codePath: row["code path"]!,
    document: row["document"]!,
    contract: row["contract"]!,
  }));
  for (const scope of scopes) {
    if (scope.document.endsWith(".pen")) errors.push(`${where}: ${scope.name}: ${penInput(scope.document)}`);
  }
  return scopes;
}

/** A write through the OpenPencil CLI replaces a `.pen` file with `.fig` bytes, so no contract targets one. */
function penInput(document: string): string {
  return `${document} is read-only input; convert it (reference/migrate.md) and use the .fig`;
}

function readBreakpoints(lines: string[], where: string, errors: string[]): Record<string, Breakpoint> {
  const breakpoints: Record<string, Breakpoint> = {};
  for (const row of readTable(lines, ["name", "size", "required"], where, errors)) {
    const size = /^(\d+)\s*[×x]\s*(\d+)$/.exec(row["size"]!);
    const required = row["required"]!;
    if (size === null) errors.push(`${where} has unreadable size "${row["size"]}" for ${row["name"]}`);
    else if (required !== "" && required !== "✓") errors.push(`${where} Required must be ✓ or empty, got "${required}"`);
    else breakpoints[row["name"]!] = { width: Number(size[1]), height: Number(size[2]), required: required === "✓" };
  }
  return breakpoints;
}

/** A page may carry an order number, as in `03 Components`. An unlisted role keeps its plain name. */
function readPages(lines: string[], where: string, errors: string[]): PageRoles {
  const line = lines.find((candidate) => candidate.startsWith("- Pages:"));
  if (line === undefined) errors.push(`${where} needs a "- Pages:" line`);
  const names = [...(line ?? "").matchAll(/`([^`]+)`/g)].map((match) => match[1]!);
  const named = (role: string): string => names.find((name) => name.replace(/^\d+\s+/, "") === role) ?? role;
  return { components: named("Components"), wireframes: named("Wireframes"), archive: named("Archive") };
}

function readSectionPerFeature(lines: string[], where: string, errors: string[]): boolean {
  const line = lines.find((candidate) => candidate.startsWith("- Sections:"));
  if (line === undefined) return false;
  if (!line.includes("`Feature`")) errors.push(`${where} "- Sections:" must name \`Feature\`; for any other grouping, omit the line`);
  return true;
}

function overlayPath(base: string, scope: Scope, errors: string[]): string | null {
  const where = `${label(base, base)}: ## Scopes ${scope.name || "(empty name)"}`;
  const overlay = resolve(dirname(base), scope.contract);
  if (!scope.name) errors.push(`${where}: Scope is empty`);
  else if (!scope.contract) errors.push(`${where}: Contract is empty`);
  else if (!overlay.startsWith(dirname(base) + sep)) errors.push(`${where}: Contract escapes .openpencil-design/: ${scope.contract}`);
  else if (overlay === base) errors.push(`${where}: Contract points at the base contract`);
  else if (!isFile(overlay)) errors.push(`${where}: missing overlay ${label(base, overlay)}`);
  else return overlay;
  return null;
}

function loadContract(base: string, scope: Scope | null, errors: string[]): Contract | null {
  const overlay = scope && overlayPath(base, scope, errors);
  const files = overlay ? [base, overlay] : [base];
  const sections = files.map(readSections);
  const effective = (heading: string): { lines: string[]; where: string } | null => {
    const owner = sections.findLastIndex((candidate) => candidate.has(heading));
    if (owner >= 0) return { lines: sections[owner]!.get(heading)!, where: `${label(base, files[owner]!)}: ## ${heading}` };
    errors.push(`${label(base, base)}: ## ${heading} is missing`);
    return null;
  };
  const breakpoints = effective("Breakpoints");
  const pages = effective("Files");
  if (breakpoints === null || pages === null) return null;
  return {
    files,
    scope: scope?.name ?? null,
    document: scope?.document ? join(rootOf(base), scope.document) : null,
    breakpoints: readBreakpoints(breakpoints.lines, breakpoints.where, errors),
    pages: readPages(pages.lines, pages.where, errors),
    sectionPerFeature: readSectionPerFeature(pages.lines, pages.where, errors),
  };
}

function covers(scope: Scope, path: string, root: string): boolean {
  if (scope.document && resolve(root, scope.document) === path) return true;
  const folder = scope.codePath.replace(/\/(\*\*)?$/, "");
  if (!folder) return false;
  const target = relative(root, path).split(sep).join("/");
  return new Bun.Glob(folder).match(target) || new Bun.Glob(`${folder}/**`).match(target);
}

/** `target` is a scope name, a code path or a `.fig` document; the current directory when omitted. */
export function resolveContract(target: string | undefined, cwd: string): Resolution {
  if (target?.endsWith(".pen")) return { kind: "invalid", errors: [penInput(target)] };
  const absolute = resolve(cwd, target ?? "");
  const isPath = target === undefined || existsSync(absolute) || /\/|\.fig$/.test(target);
  const base = findBase(isPath ? absolute : cwd);
  if (base === null) return { kind: "missing" };

  const errors: string[] = [];
  const scopes = readScopes(base, errors);
  if (errors.length > 0) return { kind: "invalid", errors };
  const scope =
    scopes.find((candidate) => candidate.name === target) ??
    (isPath ? scopes.find((candidate) => covers(candidate, absolute, rootOf(base))) : undefined);
  if (scope === undefined && scopes.length > 0) {
    return { kind: "unscoped", base, scopes: scopes.map((candidate) => candidate.name) };
  }
  const contract = loadContract(base, scope ?? null, errors);
  return contract === null || errors.length > 0 ? { kind: "invalid", errors } : { kind: "resolved", contract };
}

function findOverlays(base: string): string[] {
  return readdirSync(dirname(base), { recursive: true, encoding: "utf8" })
    .filter((entry) => basename(entry) === "OPENPENCIL.md")
    .map((entry) => join(dirname(base), entry))
    .filter((file) => file !== base);
}

/** Validate the base and every overlay; null when there is no contract. */
export function checkContracts(cwd: string): CheckReport | null {
  const base = findBase(cwd);
  if (base === null) return null;
  const root = rootOf(base);
  const errors: string[] = [];
  const warnings: string[] = [];

  const headings = readSections(base);
  for (const name of HEADINGS) if (!headings.has(name)) errors.push(`${label(base, base)}: ## ${name} is missing`);
  for (const name of headings.keys()) {
    if (name !== "Scopes" && !HEADINGS.includes(name)) errors.push(`${label(base, base)}: ## ${name} is not a contract heading`);
  }

  loadContract(base, null, errors);
  const scopes = readScopes(base, errors);
  const listed = new Set<string>();
  for (const scope of scopes) {
    loadContract(base, scope, errors);
    const overlay = overlayPath(base, scope, errors);
    if (overlay !== null) listed.add(overlay);
    if (scope.document && !existsSync(join(root, scope.document))) {
      warnings.push(`scope ${scope.name}: document not created yet: ${scope.document}`);
    }
    const segments = scope.codePath.split("/");
    const firstGlob = segments.findIndex((segment) => /[*?[{]/.test(segment));
    const fixed = segments.slice(0, firstGlob < 0 ? undefined : firstGlob).join("/");
    if (!existsSync(join(root, fixed))) {
      errors.push(`${label(base, base)}: ## Scopes ${scope.name}: code path does not exist: ${fixed}`);
    }
  }

  const overlays = findOverlays(base);
  for (const overlay of overlays) {
    const names = [...readSections(overlay).keys()];
    if (!listed.has(overlay)) errors.push(`${label(base, overlay)}: not listed in the base ## Scopes`);
    if (names.length === 0) errors.push(`${label(base, overlay)}: overrides no heading; delete it and its scope row`);
    for (const name of names) {
      if (!HEADINGS.includes(name)) errors.push(`${label(base, overlay)}: ## ${name} is not overridable`);
    }
  }
  return { errors: [...new Set(errors)], warnings, checked: overlays.length + 1 };
}
