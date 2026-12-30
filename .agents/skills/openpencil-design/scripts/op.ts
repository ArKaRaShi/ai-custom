#!/usr/bin/env bun
/**
 *   op context [target]                  print the contract files that apply
 *   op check                             validate every contract
 *   op screen [target]                   print code that defines Screen, TextNode, Token and Paint
 *   op arrange [target]                  print code that groups a page's screens into one section per feature
 *   op audit [target] [--require A,B]    print code that audits a document
 *
 * The printed code runs in `openpencil eval`. `target` is a scope name, code path or `.fig` document.
 */
import { checkContracts, resolveContract, type Contract } from "./contract";
import { arrangeSnippet, auditSnippet, screenSnippet } from "./snippets";

const USAGE = "usage: op context|screen|arrange [target] | op audit [target] [--require A,B] | op check";

function fail(...errors: string[]): never {
  for (const error of errors) console.error(`error: ${error}`);
  process.exit(1);
}

/** The contract for `target`, or null when the repo has none. */
function resolveOrFail(target: string | undefined): Contract | null {
  const resolution = resolveContract(target, process.cwd());
  switch (resolution.kind) {
    case "missing":
      return null;
    case "invalid":
      return fail(...resolution.errors);
    case "unscoped":
      return fail(`${target ?? "the current directory"} matches no scope in ${resolution.base}; scopes: ${resolution.scopes.join(", ")}`);
    case "resolved":
      return resolution.contract;
  }
}

function printContext(target: string | undefined): void {
  const contract = resolveOrFail(target);
  if (contract === null) {
    console.log("contract: none");
    console.log("next: read reference/init.md, write .openpencil-design/OPENPENCIL.md, rerun op context");
    return;
  }
  const [base, overlay] = contract.files;
  console.log(`base: ${base}`);
  console.log(`scope: ${contract.scope ?? "none (base only)"}`);
  if (contract.document) console.log(`document: ${contract.document}`);
  if (overlay) console.log(`overlay: ${overlay}`);
  console.log("read:");
  for (const file of contract.files) console.log(`  - ${file}`);
}

function printCheck(): void {
  const report = checkContracts(process.cwd());
  if (report === null) fail("no .openpencil-design/OPENPENCIL.md found");
  for (const warning of report.warnings) console.log(`warn: ${warning}`);
  if (report.errors.length > 0) fail(...report.errors);
  console.log(`ok: ${report.checked} contract${report.checked === 1 ? "" : "s"} checked`);
}

function requiredBreakpoints(contract: Contract, override: string | undefined): string[] {
  const names = Object.keys(contract.breakpoints);
  if (override === undefined) return names.filter((name) => contract.breakpoints[name]!.required);
  const required = override.split(",");
  const unknown = required.filter((name) => !names.includes(name));
  if (unknown.length > 0) fail(`--require names no breakpoint: ${unknown.join(", ")}; contract has ${names.join(", ")}`);
  return required;
}

const [command, ...args] = process.argv.slice(2);

let override: string | undefined;
const requireAt = command === "audit" ? args.indexOf("--require") : -1;
if (requireAt >= 0) {
  override = args.splice(requireAt, 2)[1];
  if (override === undefined) fail(USAGE);
}

const [target, ...extra] = args;
if (extra.length > 0 || target?.startsWith("-") || (command === "check" && target !== undefined)) fail(USAGE);

if (command === "context") {
  printContext(target);
} else if (command === "check") {
  printCheck();
} else if (command === "screen" || command === "arrange" || command === "audit") {
  const contract = resolveOrFail(target) ?? fail("no .openpencil-design/OPENPENCIL.md found; run op context");
  if (command === "screen") {
    console.log(screenSnippet(contract));
  } else if (command === "audit") {
    console.log(auditSnippet(contract, requiredBreakpoints(contract, override)));
  } else {
    if (!contract.sectionPerFeature) fail("this contract groups screens its own way; `op arrange` needs \"- Sections: one per `Feature`\" under ## Files");
    console.log(arrangeSnippet(contract));
  }
} else {
  fail(USAGE);
}
