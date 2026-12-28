import { createHash } from "node:crypto";
import { readdir, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

const root = ".vercel/output/static";
const assets = [];
for (const name of (await readdir(join(root, "assets"))).sort()) {
  // Only immutable, compiled public client files; never SSR, API, or private media.
  if (
    !/^[A-Za-z0-9._-]+-[A-Za-z0-9_-]{6,}\.(?:js|css|woff2?|wasm|png|svg|avif|webp|jpe?g)$/.test(
      name,
    )
  )
    continue;
  const file = await stat(join(root, "assets", name));
  if (file.isFile()) assets.push({ path: "/assets/" + name, bytes: file.size });
}
const bytes = assets.reduce((sum, asset) => sum + asset.bytes, 0);
if (!assets.length || assets.length > 500 || bytes > 100_000_000)
  throw Error("Offline asset manifest exceeds its bounded contract");
const version = createHash("sha256").update(JSON.stringify(assets)).digest("hex").slice(0, 24);
await writeFile(join(root, "offline-assets.json"), JSON.stringify({ version, assets }));
console.log(
  `Offline package manifest: ${assets.length} public assets, ${bytes} uncompressed bytes.`,
);
