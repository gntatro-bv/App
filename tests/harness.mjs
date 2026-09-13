import { build } from "esbuild";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Bundle a TypeScript module and import it, so tests can exercise the
 * app's real source rather than a copy. esbuild is already present as a
 * Vite dependency, so this adds nothing to install.
 */
export async function load(entry) {
  const out = join(mkdtempSync(join(tmpdir(), "t-")), "bundle.mjs");
  await build({
    entryPoints: [entry],
    bundle: true,
    format: "esm",
    outfile: out,
    logLevel: "error",
  });
  return import(out);
}

let pass = 0;
let fail = 0;
const failures = [];

export function ok(cond, msg) {
  if (cond) {
    pass++;
    console.log(`  ✓ ${msg}`);
  } else {
    fail++;
    failures.push(msg);
    console.log(`  ✗ FAIL: ${msg}`);
  }
}

export function section(name) {
  console.log(`\n— ${name} —`);
}

export function done() {
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) {
    console.log("failed:\n  " + failures.join("\n  "));
    process.exit(1);
  }
}
