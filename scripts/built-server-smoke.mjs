import assert from "node:assert/strict";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const built = new URL("../.vercel/output/functions/__server.func/", import.meta.url);
const cwd = process.cwd();
const isolated = await mkdtemp(join(tmpdir(), "elcamoso-built-smoke-"));
try {
  // Copy the packaged server out of the repo so missing dependencies cannot
  // accidentally resolve from the development node_modules or source fonts.
  const packaged = join(isolated, "function");
  await cp(built, packaged, { recursive: true });
  process.chdir(isolated);
  const app = (await import(pathToFileURL(join(packaged, "index.mjs")).href)).default;
  for (const path of ["/", "/drive", "/sounds"]) {
    const response = await app.fetch(new Request("http://elcamoso.local" + path));
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get("content-type") ?? "", /text\/html/, path);
    assert.match(await response.text(), /id="app-root"/, path);
  }
  // An ordinary page must survive any deferred route initialization. No
  // process-level unhandled-rejection suppression is used in this gate.
  await new Promise((resolve) => setTimeout(resolve, 300));
  const result = await app.fetch(new Request("http://elcamoso.local/api/og?v=brand"));
  assert.equal(result.status, 200, "dynamic OG card, not fallback redirect");
  assert.match(result.headers.get("content-type") ?? "", /image\/png/);
  const png = Buffer.from(await result.arrayBuffer());
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  await new Promise((resolve) => setTimeout(resolve, 300));
  console.log("Built public routes and dynamic OG render pass with isolated working directory.");
} finally {
  process.chdir(cwd);
  await rm(isolated, { recursive: true, force: true });
}
