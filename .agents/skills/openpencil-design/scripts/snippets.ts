/**
 * Code for `openpencil eval`: the Figma Plugin API as `figma`, extras as `openpencil`.
 * Each eval is one process, so a caller appends its own statements to the printed code.
 *
 * OpenPencil behaviour the audit depends on:
 * - An instance's layers are real nodes with `I…` ids. Their literals belong to the component unless the
 *   instance's `overrides` names the field. A layer without an `I` id is slot content the instance owns.
 * - A uniform radius can leave `topLeftRadius` at 0, so `cornerRadius` is read first.
 * - Binding `fontFamily` does not change the rendered face; `fontName` does.
 */
import type { Contract } from "./contract";

const SCREEN_NAME = "Feature_Screen_State";
const SCREEN_NAME_PARTS = SCREEN_NAME.split("_").length;

/**
 * Defines `PlaceScreens(screens)`: move each screen into the section named after its feature, then lay out every
 * section on the current page with one row per screen and breakpoint. Canvas position decides the order of
 * sections, rows and states, so running it again moves nothing and a dragged frame keeps its new place.
 */
function placeScreensCode(breakpoints: Contract["breakpoints"]): string {
  return `const SIZES = ${JSON.stringify(breakpoints)};
const isScreen = (node) => {
  const parts = node.name.split("_");
  return node.type === "FRAME" && parts.length === ${SCREEN_NAME_PARTS + 1} && Object.hasOwn(SIZES, parts[${SCREEN_NAME_PARTS}]);
};
const featureOf = (screen) => screen.name.split("_")[0];
// Lines top to bottom, each left to right. A frame less than half a height off its line still belongs to it.
const inReadingOrder = (nodes) => {
  const boxes = nodes.map((node) => ({ node, box: node.absoluteBoundingBox })).sort((a, b) => a.box.y - b.box.y);
  const lines = [];
  for (const entry of boxes) {
    const first = lines.at(-1)?.[0].box;
    if (first && entry.box.y < first.y + first.height / 2) lines.at(-1).push(entry);
    else lines.push([entry]);
  }
  return lines.flatMap((line) => line.sort((a, b) => a.box.x - b.box.x).map((entry) => entry.node));
};
const PlaceScreens = (screens) => {
  const GAP = 80;
  const page = figma.currentPage;
  const moving = new Set(screens.map((screen) => screen.id));
  const groups = inReadingOrder(page.children.filter((node) => node.type === "SECTION")).map((section) => ({
    section,
    screens: inReadingOrder(section.children.filter((node) => isScreen(node) && !moving.has(node.id))),
  }));
  for (const screen of inReadingOrder(screens)) {
    let group = groups.find(({ section }) => section.name === featureOf(screen));
    if (!group) {
      group = { section: figma.createSection(), screens: [] };
      page.appendChild(group.section);
      group.section.name = featureOf(screen);
      groups.push(group);
    }
    group.section.appendChild(screen);
    group.screens.push(screen);
  }
  const filled = groups.filter((group) => group.screens.length > 0);
  const placed = new Set(filled.map(({ section }) => section.id));
  const others = page.children.filter((node) => !placed.has(node.id)).map((node) => node.absoluteBoundingBox);
  let top = others.length ? Math.max(...others.map((box) => box.y + box.height)) + 2 * GAP : 0;
  for (const { section, screens } of filled) {
    const rows = Object.values(Object.groupBy(screens, (screen) => screen.name.split("_").filter((_, i) => i === 1 || i === ${SCREEN_NAME_PARTS}).join("_")));
    let y = GAP;
    let width = 0;
    section.x = 0;
    section.y = top;
    for (const row of rows) {
      let x = GAP;
      for (const screen of row) {
        screen.x = x;
        screen.y = y;
        x += screen.width + GAP;
      }
      width = Math.max(width, x);
      y += Math.max(...row.map((screen) => screen.height)) + GAP;
    }
    section.resizeWithoutConstraints(width, y);
    top += y + 2 * GAP;
  }
};
`;
}

/** Gathers every screen on the current page into its feature's section and prints the result. */
export function arrangeSnippet({ breakpoints }: Contract): string {
  return `${placeScreensCode(breakpoints)}const page = figma.currentPage;
const screensIn = (node) =>
  node.children.flatMap((child) => (child.type === "SECTION" ? screensIn(child) : isScreen(child) ? [child] : []));
PlaceScreens(screensIn(page).filter((screen) => screen.parent.parent.type !== "PAGE" || screen.parent.name !== featureOf(screen)));
for (const section of page.children.filter((node) => node.type === "SECTION")) {
  console.log(section.name + ": " + section.children.filter(isScreen).length + " screens");
}
const others = page.children.filter((node) => node.type !== "SECTION");
if (others.length) console.log("not screens, left in place: " + others.map((node) => node.name).join(", "));`;
}

export function screenSnippet({ breakpoints, sectionPerFeature }: Contract): string {
  return `${sectionPerFeature ? placeScreensCode(breakpoints) : `const SIZES = ${JSON.stringify(breakpoints)};\n`}const Token = (name) => {
  const found = figma.variables.getLocalVariables().find((variable) => variable.name === name);
  if (!found) throw new Error("No variable " + name);
  return found;
};
const Paint = (name) => figma.variables.setBoundVariableForPaint({ type: "SOLID", color: { r: 0, g: 0, b: 0 } }, "color", Token(name));
const Screen = (name, breakpoint, { fill } = {}) => {
  const size = SIZES[breakpoint];
  if (!size) throw new Error("Unknown breakpoint " + breakpoint + "; contract has " + Object.keys(SIZES).join(", "));
  if (name.split("_").length !== ${SCREEN_NAME_PARTS}) throw new Error("Screen name must be ${SCREEN_NAME}, got " + name);
  const page = figma.currentPage;
  const x = page.children.reduce((edge, node) => Math.max(edge, node.x + node.width + 80), 0);
  const frame = figma.createFrame();
  page.appendChild(frame);
  frame.name = name + "_" + breakpoint;
  frame.layoutMode = "VERTICAL";
  frame.primaryAxisSizingMode = "FIXED";
  frame.counterAxisSizingMode = "FIXED";
  frame.resize(size.width, size.height);
  frame.x = x;
  frame.clipsContent = true;
  frame.fills = fill ? [Paint(fill)] : [];
${sectionPerFeature ? "  PlaceScreens([frame]);\n" : ""}  return frame;
};
const TextNode = async (parent, characters, { family, size, fill, style = "Regular" }) => {
  const text = figma.createText();
  parent.appendChild(text);
  const face = Token(family);
  const font = { family: face.resolveForConsumer(text).value, style };
  await figma.loadFontAsync(font);
  text.fontName = font;
  text.characters = characters;
  openpencil.bindVariable(text, "fontFamily", face);
  openpencil.bindVariable(text, "fontSize", Token(size));
  text.fills = [Paint(fill)];
  return text;
};`;
}

export function auditSnippet({ breakpoints, pages, sectionPerFeature }: Contract, required: string[]): string {
  return `const SIZES = ${JSON.stringify(breakpoints)};
const REQUIRED = ${JSON.stringify(required)};
const PAGES = ${JSON.stringify(pages)};
const SECTION_PER_FEATURE = ${sectionPerFeature};
await figma.loadAllPagesAsync();
const failures = [];
const totals = {};
const covered = {};
const fail = (kind, text) => {
  totals[kind] = (totals[kind] || 0) + 1;
  failures.push(kind + ": " + text);
};
const hex = (color) => "#" + [color.r, color.g, color.b, ...(color.a === undefined || color.a === 1 ? [] : [color.a])]
  .map((channel) => Math.round(channel * 255).toString(16).padStart(2, "0")).join("");
// \`only\` is null for a layer the document owns, else the set of fields an instance overrides.
const checkBound = (node, label, wireframe, only) => {
  const wants = (field) => !only || only.has(field);
  const bound = node.boundVariables;
  const unbound = (property, value) => fail(property, label + " has unbound " + value);
  const literal = (field) => {
    if (wants(field) && node[field] && !bound[field]) unbound(field, node[field]);
  };
  if (!wireframe) {
    for (const [property, style] of [["fills", "fillStyleId"], ["strokes", "strokeStyleId"]]) {
      if (!wants(property) || node[style] || node[property] === undefined) continue;
      if (!Array.isArray(node[property])) { unbound(property, "mixed paints"); continue; }
      const colours = node[property].filter((paint) => paint.visible !== false).flatMap((paint) => {
        if (paint.type === "SOLID") return paint.boundVariables?.color ? [] : [hex(paint.color)];
        if (!paint.type.startsWith("GRADIENT")) return [];
        return paint.gradientStops.map((stop) => hex(stop.color));
      });
      if (colours.length) unbound(property, colours.join(", "));
    }
    if (wants("effects") && !node.effectStyleId) {
      const colours = (node.effects || [])
        .filter((effect) => effect.visible !== false && effect.color && !effect.boundVariables?.color)
        .map((effect) => hex(effect.color));
      if (colours.length) unbound("effects", colours.join(", "));
    }
  }
  if (node.layoutMode && node.layoutMode !== "NONE") {
    if (node.layoutMode === "GRID") ["gridRowGap", "gridColumnGap"].forEach(literal);
    else if (node.primaryAxisAlignItems !== "SPACE_BETWEEN") literal("itemSpacing");
    if (node.layoutWrap === "WRAP") literal("counterAxisSpacing");
    ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft"].forEach(literal);
  }
  if (typeof node.cornerRadius === "number") {
    if (node.cornerRadius && !bound.topLeftRadius && (wants("cornerRadius") || wants("topLeftRadius"))) {
      unbound("cornerRadius", node.cornerRadius);
    }
  } else {
    ["topLeftRadius", "topRightRadius", "bottomLeftRadius", "bottomRightRadius"].forEach(literal);
  }
  if (node.type !== "TEXT" || node.textStyleId) return;
  if (wants("fontSize") && !bound.fontSize) unbound("fontSize", String(node.fontSize));
  if (!wants("fontName")) return;
  const family = node.fontName?.family;
  if (!bound.fontFamily) return unbound("fontFamily", family ?? "mixed fonts");
  const [alias] = [bound.fontFamily].flat();
  const variable = figma.variables.getVariableById(alias.id);
  if (!variable) return fail("fontFamily", label + " binds a missing variable");
  const token = variable.resolveForConsumer(node).value;
  if (family && family !== token) fail("font", label + " renders " + family + ", " + variable.name + " is " + token);
};
const outside = (node, parent) => {
  const box = node.absoluteBoundingBox;
  const frame = parent.absoluteBoundingBox;
  return box.x < frame.x - 1 || box.y < frame.y - 1 ||
    box.x + box.width > frame.x + frame.width + 1 || box.y + box.height > frame.y + frame.height + 1;
};
const visit = (node, screen, wireframe, overrides) => {
  if (node.visible === false) return;
  const name = node.name + " (" + node.id + ")";
  const label = node.name === screen.name && node.id === screen.id ? name : screen.name + " > " + name;
  const inherited = overrides !== null && node.id.startsWith("I");
  if (!inherited) {
    if (!["LINE", "VECTOR", "CONNECTOR"].includes(node.type) && (node.width === 0 || node.height === 0)) fail("zero size", label);
    if (node.parent.clipsContent && outside(node, node.parent)) fail("clipped", label);
  }
  if (!inherited && node.type === "INSTANCE") {
    overrides = new Map(node.overrides.map((override) => [override.id, new Set(override.overriddenFields)]));
  }
  const fromInstance = inherited || node.type === "INSTANCE";
  checkBound(node, label, wireframe, fromInstance ? overrides.get(node.id) ?? new Set() : null);
  for (const child of node.children || []) visit(child, screen, wireframe, overrides);
};
const visitTop = (node, page) => {
  if (node.type === "SECTION") return node.children.forEach((child) => visitTop(child, page));
  if (page !== PAGES.components && (SECTION_PER_FEATURE || !/^(Section|Flow)_/.test(node.name))) {
    const label = node.name + " (" + node.id + ")";
    const parts = node.name.split("_");
    const breakpoint = parts[${SCREEN_NAME_PARTS}];
    const size = SIZES[breakpoint];
    if (parts.length !== ${SCREEN_NAME_PARTS + 1} || !size) fail("name", label + " is not ${SCREEN_NAME}_Breakpoint");
    else {
      if (node.width !== size.width || node.height !== size.height) fail("size", label + " is " + node.width + "x" + node.height + ", " + breakpoint + " is " + size.width + "x" + size.height);
      if (node.clipsContent !== true) fail("clip", label + " must set clipsContent");
      if (SECTION_PER_FEATURE && !(node.parent.type === "SECTION" && node.parent.name === parts[0])) {
        fail("section", label + " belongs in section " + parts[0]);
      }
      (covered[parts[0] + "_" + parts[1]] ||= new Set()).add(breakpoint);
    }
  }
  visit(node, node, page === PAGES.wireframes, null);
};
for (const page of figma.root.children) {
  if (page.name !== PAGES.archive) for (const node of page.children) visitTop(node, page.name);
}
for (const [screen, found] of Object.entries(covered)) {
  const missing = REQUIRED.filter((name) => !found.has(name));
  if (missing.length) fail("missing breakpoint", screen + " has no " + missing.join(", "));
}
if (failures.length === 0) console.log("AUDIT PASS " + Object.keys(covered).length + " screens");
else {
  console.log("AUDIT FAIL " + failures.length);
  console.log(Object.entries(totals).sort((a, b) => b[1] - a[1]).map(([kind, count]) => kind + " " + count).join(", "));
  for (const line of failures.slice(0, 60)) console.log(line);
  if (failures.length > 60) console.log("... " + (failures.length - 60) + " more");
}`;
}
