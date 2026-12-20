#!/usr/bin/env bun
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

const BASE_HEADINGS: Record<string, true> = {
  Sources: true,
  Breakpoints: true,
  Files: true,
  Naming: true,
  Rules: true,
};
const REQUIRED = Object.keys(BASE_HEADINGS);
const SCOPE_COLUMNS = ["scope", "code path", "document", "contract"];

function findPenDir(start: string): string | null {
  let cur = resolve(start);
  if (!(statSync(cur, { throwIfNoEntry: false })?.isDirectory() ?? false)) {
    cur = dirname(cur);
  }
  for (;;) {
    const cand = join(cur, ".pen-design");
    if (statSync(cand, { throwIfNoEntry: false })?.isDirectory() ?? false) return cand;
    const parent = dirname(cur);
    if (parent === cur) return null;
    cur = parent;
  }
}

function headings(text: string): string[] {
  const found: string[] = [];
  let fenced = false;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("```")) {
      fenced = !fenced;
      continue;
    }
    if (!fenced && line.startsWith("## ")) found.push(line.slice(3).trim());
  }
  return found;
}

function cells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim().replace(/^`+|`+$/g, ""));
}

function parseScopes(text: string): { rows: Record<string, string>[]; errors: string[] } {
  const rows: Record<string, string>[] = [];
  const errors: string[] = [];
  let inScopes = false;
  let header: string[] | null = null;
  let fenced = false;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("```")) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    if (line.startsWith("## ")) {
      inScopes = line.slice(3).trim().toLowerCase() === "scopes";
      header = null;
      continue;
    }
    if (!inScopes || !line.startsWith("|")) continue;
    const row = cells(line);
    if (row.every((c) => /^[-: ]*$/.test(c))) continue;
    if (header === null) {
      header = row.map((c) => c.toLowerCase());
      const missing = SCOPE_COLUMNS.filter((c) => !header!.includes(c));
      if (missing.length > 0) {
        errors.push(`## Scopes table missing columns: ${missing.join(", ")}`);
        return { rows, errors };
      }
      continue;
    }
    if (row.length !== header.length) {
      errors.push(`## Scopes row has ${row.length} cells, expected ${header.length}`);
      continue;
    }
    const record: Record<string, string> = {};
    header.forEach((key, i) => {
      record[key] = row[i]!;
    });
    rows.push(record);
  }
  return { rows, errors };
}

function findContracts(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full, { throwIfNoEntry: false })?.isDirectory() ?? false) {
      out.push(...findContracts(full));
    } else if (entry === "PEN.md") {
      out.push(full);
    }
  }
  return out;
}

function main(): number {
  const penDir = findPenDir(process.cwd());
  if (penDir === null) {
    console.error("error: no .pen-design directory found");
    return 1;
  }
  const root = dirname(penDir);
  const base = join(penDir, "PEN.md");
  const errors: string[] = [];
  const warnings: string[] = [];
  const rel = (p: string) => relative(root, p).split(sep).join("/");

  if (!(statSync(base, { throwIfNoEntry: false })?.isFile() ?? false)) {
    console.error(`error: missing ${rel(base)}`);
    return 1;
  }

  const baseText = readFileSync(base, "utf8");
  const baseHeadings = headings(baseText);
  for (const name of REQUIRED) {
    if (!baseHeadings.includes(name)) errors.push(`${rel(base)}: missing heading ## ${name}`);
  }
  for (const name of baseHeadings) {
    if (!BASE_HEADINGS[name] && name !== "Scopes") {
      errors.push(`${rel(base)}: unknown heading ## ${name}`);
    }
  }

  const listedOverlays = new Set<string>();
  const parsed = parseScopes(baseText);
  errors.push(...parsed.errors.map((e) => `${rel(base)}: ${e}`));
  if (baseHeadings.includes("Scopes") && parsed.rows.length === 0 && parsed.errors.length === 0) {
    errors.push(`${rel(base)}: ## Scopes has no rows`);
  }
  for (const row of parsed.rows) {
    const scope = row["scope"]!;
    if (!scope) {
      errors.push(`${rel(base)}: Scopes row with empty Scope`);
      continue;
    }
    const contract = row["contract"]!;
    if (!contract) {
      errors.push(`${rel(base)}: scope ${scope} has no Contract`);
    } else {
      const overlay = resolve(penDir, contract);
      if (overlay !== resolve(penDir) && !overlay.startsWith(resolve(penDir) + sep)) {
        errors.push(`scope ${scope}: Contract escapes .pen-design/: ${contract}`);
      } else if (overlay === resolve(base)) {
        errors.push(`scope ${scope}: Contract points at the base contract`);
      } else if (!(statSync(overlay, { throwIfNoEntry: false })?.isFile() ?? false)) {
        errors.push(`scope ${scope}: missing overlay ${rel(overlay)}`);
      } else {
        listedOverlays.add(overlay);
      }
    }
    const doc = row["document"]!;
    if (doc && !existsSync(resolve(root, doc))) {
      warnings.push(`scope ${scope}: document not created yet: ${doc}`);
    }
    const fixed = row["code path"]!.split("*")[0]!.replace(/\/+$/, "");
    if (fixed && !existsSync(resolve(root, fixed))) {
      errors.push(`scope ${scope}: code path does not exist: ${fixed}`);
    }
  }

  let checked = 1;
  for (const overlay of findContracts(penDir)) {
    if (resolve(overlay) === resolve(base)) continue;
    if (!listedOverlays.has(resolve(overlay))) {
      errors.push(`${rel(overlay)}: overlay not listed in base ## Scopes`);
    }
    const overlayHeadings = headings(readFileSync(overlay, "utf8"));
    if (overlayHeadings.length === 0) {
      errors.push(`${rel(overlay)}: overlay overrides no headings; point Contract at the base or delete it`);
    }
    for (const name of overlayHeadings) {
      if (!BASE_HEADINGS[name]) {
        errors.push(`${rel(overlay)}: heading ## ${name} is not overridable`);
      }
    }
    checked += 1;
  }

  for (const w of warnings) console.log(`warn: ${w}`);
  if (errors.length > 0) {
    for (const e of errors) console.error(`error: ${e}`);
    return 1;
  }
  console.log(`ok: ${checked} contract${checked === 1 ? "" : "s"} checked`);
  return 0;
}

process.exit(main());
