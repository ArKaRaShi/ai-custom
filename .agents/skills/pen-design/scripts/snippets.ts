/**
 * Snippets for pen.dev's `execute` tool, which rejects comments in the code it runs.
 * `Get` also visits imported libraries, on pages that `Pages()` does not list; the audit leaves those to
 * the library's own document.
 */
import type { Contract } from "./contract";

const SCREEN_NAME = "Feature_Screen_State";
const SCREEN_NAME_PARTS = SCREEN_NAME.split("_").length;

export function screenSnippet({ breakpoints }: Contract): string {
  return `SIZES = ${JSON.stringify(breakpoints)};
Screen = (name, breakpoint, props = {}) => {
  const size = SIZES[breakpoint];
  if (!size) throw new Error("Unknown breakpoint " + breakpoint + "; contract has " + Object.keys(SIZES).join(", "));
  if (name.split("_").length !== ${SCREEN_NAME_PARTS}) throw new Error("Screen name must be ${SCREEN_NAME}, got " + name);
  return Insert(Pages().find((page) => page.isActive).id, { ...props, type: "frame", name: name + "_" + breakpoint, width: size.width, height: size.height, clip: true });
};`;
}

export function auditSnippet({ breakpoints, pages }: Contract, required: string[]): string {
  return `const SIZES = ${JSON.stringify(breakpoints)};
const REQUIRED = ${JSON.stringify(required)};
const PAGES = ${JSON.stringify(pages)};
const pageNames = Object.fromEntries(Pages().map((page) => [page.id, page.name]));
const failures = [];
const totals = {};
const covered = {};
let frame = "";
const fail = (kind, text) => {
  totals[kind] = (totals[kind] || 0) + 1;
  failures.push(kind + ": " + text);
};
const colours = (value) => {
  if (typeof value === "string") return value.startsWith("#") ? [value] : [];
  if (Array.isArray(value)) return value.flatMap((item) => colours(item));
  if (!value || typeof value !== "object") return [];
  return colours([value.color, value.colors, value.tint, Object.values(value.uniforms || {})]);
};
const checkBound = (props, label, wireframe) => {
  const report = (property, values) => { if (values.length) fail(property, label + " has unbound " + values.join(", ")); };
  if (!wireframe) for (const property of ["fill", "stroke", "effect"]) report(property, colours(props[property]));
  for (const property of ["gap", "padding", "cornerRadius", "fontSize"]) report(property, [props[property]].flat().filter((value) => typeof value === "number" && value !== 0));
  if (typeof props.fontFamily === "string" && !props.fontFamily.startsWith("$")) report("fontFamily", [props.fontFamily]);
  if (props.type === "text" && props.fontSize === undefined) report("fontSize", ["default 14"]);
  if (props.type === "text" && props.fontFamily === undefined) report("fontFamily", ["default Inter"]);
  for (const [path, override] of Object.entries(props.descendants || {})) checkOverride(override, label + " > " + path, wireframe);
};
const checkOverride = (props, label, wireframe) => {
  checkBound(props, label, wireframe);
  for (const child of props.children || []) checkOverride(child, label + " > " + child.name, wireframe);
};
Get((node, ctx) => {
  if (ctx.depth === 0) return;
  const page = pageNames[ctx.page];
  if (page === undefined || page === PAGES.archive) return;
  const name = node.name + " (" + node.id + ")";
  if (ctx.depth === 1) frame = node.name;
  const label = ctx.depth === 1 ? name : frame + " > " + name;
  if (ctx.depth === 1 && page !== PAGES.components && !/^(Section|Flow)_/.test(node.name || "")) {
    const parts = (node.name || "").split("_");
    const breakpoint = parts[${SCREEN_NAME_PARTS}];
    const size = SIZES[breakpoint];
    if (parts.length !== ${SCREEN_NAME_PARTS + 1} || !size) fail("name", label + " is not ${SCREEN_NAME}_Breakpoint");
    else {
      if (node.width !== size.width || node.height !== size.height) fail("size", label + " is " + node.width + "x" + node.height + ", " + breakpoint + " is " + size.width + "x" + size.height);
      if (node.clip !== true) fail("clip", label + " must set clip: true");
      (covered[parts[0] + "_" + parts[1]] ||= new Set()).add(breakpoint);
    }
  }
  checkBound(node, label, page === PAGES.wireframes);
  if (ctx.problems) fail(ctx.problems, label);
  if (ctx.bounds.width === 0 || ctx.bounds.height === 0) fail("zero size", label);
});
for (const [screen, found] of Object.entries(covered)) {
  const missing = REQUIRED.filter((name) => !found.has(name));
  if (missing.length) fail("missing breakpoint", screen + " has no " + missing.join(", "));
}
if (failures.length === 0) Print("AUDIT PASS " + Object.keys(covered).length + " screens");
else {
  Print("AUDIT FAIL " + failures.length);
  Print(Object.entries(totals).sort((a, b) => b[1] - a[1]).map(([kind, count]) => kind + " " + count).join(", "));
  for (const line of failures.slice(0, 60)) Print(line);
  if (failures.length > 60) Print("... " + (failures.length - 60) + " more");
}`;
}
