#!/usr/bin/env bun
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

const BASE_REL = join(".pen-design", "PEN.md");
const SCOPE_COLUMNS = ["scope", "code path", "document", "contract"];

function findBase(start: string): string | null {
  let cur = resolve(start);
  if (!(statSync(cur, { throwIfNoEntry: false })?.isDirectory() ?? false)) {
    cur = dirname(cur);
  }
  for (;;) {
    const cand = join(cur, BASE_REL);
    if (statSync(cand, { throwIfNoEntry: false })?.isFile() ?? false) return cand;
    const parent = dirname(cur);
    if (parent === cur) return null;
    cur = parent;
  }
}

function cells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim().replace(/^`+|`+$/g, ""));
}

function parseScopes(base: string): { rows: Record<string, string>[]; errors: string[] } {
  const rows: Record<string, string>[] = [];
  const errors: string[] = [];
  let inScopes = false;
  let header: string[] | null = null;
  for (const raw of readFileSync(base, "utf8").split("\n")) {
    const line = raw.trim();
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

function globToRegExp(glob: string): RegExp {
  let out = "^";
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i]!;
    if (ch === "*") {
      if (glob[i + 1] === "*") {
        out += ".*";
        i++;
      } else {
        out += "[^/]*";
      }
    } else if (ch === "?") {
      out += "[^/]";
    } else {
      out += ch.replace(/[.+^${}()|[\]\\]/g, "\\$&");
    }
  }
  return new RegExp(out + "$");
}

function matches(
  row: Record<string, string>,
  target: string | undefined,
  targetPath: string | null,
  root: string,
): boolean {
  if (target && target === row["scope"]) return true;
  if (targetPath === null) return false;
  const doc = row["document"]!;
  if (doc && resolve(root, doc) === targetPath) return true;
  const code = row["code path"]!;
  if (!code) return false;
  const rel = relative(root, targetPath).split(sep).join("/");
  const fixed = code.split("*")[0]!.replace(/\/+$/, "");
  if (fixed) {
    const prefix = resolve(root, fixed);
    if (targetPath === prefix || targetPath.startsWith(prefix + sep)) return true;
  }
  const pattern = globToRegExp(code);
  return pattern.test(rel) || pattern.test(`${rel}/`);
}

function main(): number {
  const target = process.argv[2];
  const cwd = process.cwd();
  let targetPath: string | null = null;
  if (!target) {
    targetPath = cwd;
  } else {
    const abs = isAbsolute(target) ? target : resolve(cwd, target);
    if (existsSync(abs) || target.includes("/") || target.endsWith(".pen")) {
      targetPath = abs;
    }
  }

  const base = (targetPath ? findBase(targetPath) : null) ?? findBase(cwd);
  if (base === null) {
    console.log("contract: none");
    console.log("next: read reference/init.md, write .pen-design/PEN.md, rerun scripts/context.ts");
    return 0;
  }

  const root = dirname(dirname(base));
  console.log(`base: ${base}`);

  const { rows, errors } = parseScopes(base);
  for (const error of errors) console.error(`error: ${base}: ${error}`);
  const matched = rows.find((row) => matches(row, target, targetPath, root));
  if (!matched) {
    console.log("scope: none (base only)");
    console.log("read:");
    console.log(`  - ${base}`);
    return errors.length > 0 ? 1 : 0;
  }

  const scope = matched["scope"]!;
  const contract = matched["contract"]!;
  const document = matched["document"]!;
  console.log(`scope: ${scope}`);
  if (document) console.log(`document: ${join(root, document)}`);
  if (!contract) {
    console.log("overlay: none");
    console.log("read:");
    console.log(`  - ${base}`);
    return 0;
  }
  const overlay = resolve(dirname(base), contract);
  if (statSync(overlay, { throwIfNoEntry: false })?.isFile() ?? false) {
    console.log(`overlay: ${overlay}`);
    console.log("read:");
    console.log(`  - ${base}`);
    console.log(`  - ${overlay}`);
  } else {
    console.log(`overlay: missing ${overlay}`);
    console.log("read:");
    console.log(`  - ${base}`);
  }
  return 0;
}

process.exit(main());
