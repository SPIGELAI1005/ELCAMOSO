/** A ratchet rather than a blanket waiver of existing technical debt.
 * Existing diagnostics remain visible in the log; any new type/error bucket or
 * increase in an existing lint/error bucket fails the release check.
 * Reduce the checked-in allowances as debt is fixed. Never raise them silently.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { relative } from "node:path";

const baseline = JSON.parse(readFileSync("docs/quality-baseline.json", "utf8"));
const cwd = process.cwd();
const count = (map, key) => (map[key] = (map[key] ?? 0) + 1);
function exec(script, args) {
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (
    result.error ||
    result.status === null ||
    result.status > (script.includes("typescript") ? 2 : 1)
  )
    throw new Error(`Quality tool failed: ${script}\n${result.error ?? result.stderr}`);
  return result;
}
const current = {};
const typecheck = exec("node_modules/typescript/bin/tsc", ["--noEmit", "--pretty", "false"]);
if (typecheck.stdout) console.log(typecheck.stdout.trim());
if (typecheck.stderr) console.error(typecheck.stderr.trim());
current.typescript = {};
for (const line of typecheck.stdout.split(/\r?\n/)) {
  const match = /^(.*?)\(\d+,\d+\): error (TS\d+): (.*)$/.exec(line);
  if (match) count(current.typescript, match.slice(1).join(" | "));
}
if (typecheck.status !== 0 && !Object.keys(current.typescript).length)
  throw new Error("Unrecognized TypeScript failure");

const lint = exec("node_modules/eslint/bin/eslint.js", [".", "--format", "json"]);
current.eslint = {};
const files = JSON.parse(lint.stdout);
for (const file of files) {
  const path = relative(cwd, file.filePath).replaceAll("\\", "/");
  for (const msg of file.messages) {
    if (msg.severity === 2) {
      count(current.eslint, [path, msg.ruleId ?? "fatal"].join(" | "));
    }
  }
}
if (lint.status !== 0 && !Object.keys(current.eslint).length)
  throw new Error("Unrecognized ESLint failure");
let failed = false;
for (const kind of ["typescript", "eslint"]) {
  const sum = (object) => Object.values(object).reduce((a, b) => a + b, 0);
  console.log(
    `[quality] ${kind}: ${sum(current[kind])} diagnostics; baseline ${sum(baseline[kind])}`,
  );
  for (const [key, value] of Object.entries(current[kind])) {
    const allowed = baseline[kind][key] ?? 0;
    if (value > allowed) {
      console.error(`[quality] NEW ${kind} issue: ${key}: ${value} > ${allowed}`);
      failed = true;
    }
  }
}
if (failed) process.exitCode = 1;
