#!/usr/bin/env bun
/**
 * Print a pen `execute` snippet built from the contract's `## Breakpoints` table.
 *
 *   bun canvas.ts screen <contract.md>...   defines Screen(name, breakpoint, props)
 *   bun canvas.ts audit <contract.md>... [--require Large,Narrow]
 *
 * Contracts are the files `context.ts` lists, base first; the last table wins.
 */
import { readFileSync } from "node:fs";

interface Breakpoint {
  width: number;
  height: number;
  required: boolean;
}

function fail(message: string): never {
  console.error(`error: ${message}`);
  process.exit(1);
}

function cells(line: string): string[] {
  return line.replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim().replace(/^`+|`+$/g, ""));
}

function breakpointTable(text: string): string[][] {
  const section = text.split(/^## /m).find((part) => part.startsWith("Breakpoints"));
  if (section === undefined) return [];
  return section.split("\n").map((line) => line.trim()).filter((line) => line.startsWith("|")).map(cells);
}

function parseBreakpoints(files: string[]): Record<string, Breakpoint> {
  let table: string[][] = [];
  for (const file of files) {
    const found = breakpointTable(readFileSync(file, "utf8"));
    if (found.length > 0) table = found;
  }
  const [header, , ...rows] = table;
  if (header === undefined || rows.length === 0) fail("no ## Breakpoints table in the given contracts");
  const column = (name: string) => header.findIndex((cell) => cell.toLowerCase() === name);
  const [nameAt, sizeAt, requiredAt] = [column("name"), column("size"), column("required")];
  if (nameAt < 0 || sizeAt < 0 || requiredAt < 0) fail("## Breakpoints needs Name, Size and Required columns");
  return Object.fromEntries(
    rows.map((row) => {
      const size = /^(\d+)\s*[×x]\s*(\d+)$/.exec(row[sizeAt] ?? "");
      if (size === null) fail(`unreadable size "${row[sizeAt]}" for ${row[nameAt]}`);
      return [row[nameAt]!, { width: Number(size[1]), height: Number(size[2]), required: row[requiredAt] === "✓" }];
    }),
  );
}

function screenSnippet(sizes: Record<string, Breakpoint>): string {
  return `SIZES = ${JSON.stringify(sizes)};
Screen = (name, breakpoint, props = {}) => {
  const size = SIZES[breakpoint];
  if (!size) throw new Error("Unknown breakpoint " + breakpoint + "; contract has " + Object.keys(SIZES).join(", "));
  if (name.split("_").length !== 3) throw new Error("Screen name must be Feature_Screen_State, got " + name);
  return Insert(Pages().find((page) => page.isActive).id, { ...props, type: "frame", name: name + "_" + breakpoint, width: size.width, height: size.height, clip: true });
};`;
}

function auditSnippet(sizes: Record<string, Breakpoint>, required: string[]): string {
  return `const SIZES = ${JSON.stringify(sizes)};
const REQUIRED = ${JSON.stringify(required)};
const pageNames = Object.fromEntries(Pages().map((page) => [page.id, page.name]));
const failures = [];
const covered = {};
const literal = (paint) => Array.isArray(paint) ? paint.some(literal) : typeof paint === "string" ? paint.startsWith("#") : !!paint && typeof paint === "object" && (literal(paint.color) || (paint.colors || []).some((stop) => literal(stop.color)));
Get((node, ctx) => {
  if (ctx.depth === 0) return;
  const page = pageNames[ctx.page];
  const label = node.name + " (" + node.id + ")";
  if (page === "Archive") return;
  if (ctx.depth === 1 && page !== "Components" && !/^(Section|Flow)_/.test(node.name || "")) {
    const parts = (node.name || "").split("_");
    const size = SIZES[parts[3]];
    if (parts.length !== 4 || !size) failures.push("name: " + label + " is not Feature_Screen_State_Breakpoint");
    else {
      if (node.width !== size.width || node.height !== size.height) failures.push("size: " + label + " is " + node.width + "x" + node.height + ", " + parts[3] + " is " + size.width + "x" + size.height);
      if (node.clip !== true) failures.push("clip: " + label + " must set clip: true");
      (covered[parts[0] + "_" + parts[1]] ||= new Set()).add(parts[3]);
    }
  }
  if (page !== "Wireframes" && (literal(node.fill) || literal(node.stroke))) failures.push("literal colour: " + label);
  if (ctx.problems) failures.push(ctx.problems + ": " + label);
  if (ctx.bounds.width === 0 || ctx.bounds.height === 0) failures.push("zero size: " + label);
});
for (const [screen, found] of Object.entries(covered)) {
  const missing = REQUIRED.filter((name) => !found.has(name));
  if (missing.length) failures.push("missing breakpoint: " + screen + " has no " + missing.join(", "));
}
Print(failures.length ? "AUDIT FAIL " + failures.length : "AUDIT PASS " + Object.keys(covered).length + " screens");
for (const line of failures.slice(0, 60)) Print(line);`;
}

const [mode, ...args] = process.argv.slice(2);
const requireAt = args.indexOf("--require");
const override = requireAt < 0 ? null : args.splice(requireAt, 2)[1]?.split(",");
if ((mode !== "screen" && mode !== "audit") || args.length === 0) {
  fail("usage: canvas.ts screen|audit <contract.md>... [--require A,B]");
}
const sizes = parseBreakpoints(args);
const required = override ?? Object.keys(sizes).filter((name) => sizes[name]!.required);
const unknown = required.filter((name) => !(name in sizes));
if (unknown.length > 0) fail(`--require names no breakpoint: ${unknown.join(", ")}`);
console.log(mode === "screen" ? screenSnippet(sizes) : auditSnippet(sizes, required));
