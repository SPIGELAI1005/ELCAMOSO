import { test } from "node:test";
import assert from "node:assert/strict";
import {
  auditPublicMedia,
  isPublicMedia,
  parseLegacyInventory,
  parsePrivateCatalog,
  parsePublicApprovals,
  runPublicMediaCheck,
} from "./check-public-audio.mjs";

const SHA = "a".repeat(40);
const NEW = "b".repeat(40);
const legacyPath = "public/sample-packs/recorded/bank.wav";
const testPath = "public/sample-packs/caravan-carriage/test.m4a";
const newPath = "public/audio/preview.m4a";
const legacy = parseLegacyInventory(
  [
    [SHA, "recorded-credit-reference", "shared-runtime-review", legacyPath].join("\t"),
    [SHA, "rights-hold-noncommercial", "admin-only-test", testPath].join("\t"),
  ].join("\n"),
);
const row = (path, sha = SHA, mode = "100644") => ({ path, sha, mode });
const rights = {
  provenance: "original",
  source: "Owner-provided original fixture",
  license: "Owned original",
  attribution: "ELCAMOSO",
  commercialUse: true,
  publicClientExtractionPermitted: true,
  reviewedBy: "Fixture reviewer",
  reviewedOn: "2026-12-26",
};
const record = {
  path: newPath,
  gitBlobSha: NEW,
  distribution: "public-preview",
  ...rights,
};
const approved = (assets = []) => parsePublicApprovals({ version: 1, assets });
const privateRecord = {
  ...rights,
  id: "fixture",
  path: "packs/high.wav",
  tier: "drive_plus",
  contentType: "audio/wav",
  gitBlobSha: NEW,
  sha256: "c".repeat(64),
  byteLength: 300,
  distribution: "signed-private",
};

test("current index is covered; existing explicit rights holds stay loud warnings", () => {
  const result = runPublicMediaCheck();
  assert.equal(result.errors.length, 0, result.errors.join("\n"));
  assert(result.warnings.every((w) => w.includes("rights hold")));
  assert(result.legacyCount > 1200);
});

test("unchanged baseline is allowed, but newly added and changed recordings are blocked", () => {
  const result = auditPublicMedia(
    [row(legacyPath), row(testPath), row(newPath, NEW)],
    legacy,
    approved(),
  );
  assert.equal(result.legacyCount, 2);
  assert.equal(result.errors.length, 1);
  assert.equal(result.warnings.length, 1);
  assert.match(result.errors[0], /Unregistered new media/);
  const changed = auditPublicMedia([row(legacyPath, NEW)], legacy, approved());
  assert.match(changed.errors[0], /Changed legacy bytes/);
  assert.equal(auditPublicMedia([row(testPath)], legacy, approved()).warnings.length, 1);
});

test("only exact approved public bytes pass; unsafe license and false distribution fail", () => {
  assert.equal(auditPublicMedia([row(newPath, NEW)], legacy, approved([record])).errors.length, 0);
  assert(auditPublicMedia([row(newPath, SHA)], legacy, approved([record])).errors.length > 0);
  for (const patch of [
    { license: "CC BY-NC 4.0" },
    { license: "Unknown" },
    { commercialUse: false },
    { publicClientExtractionPermitted: false },
    { distribution: "signed-private" },
    { path: "public/../secret.wav" },
    { attribution: "" },
  ])
    assert.throws(() => approved([{ ...record, ...patch }]));
});

test("a legacy noncommercial copy cannot be newly signed off as a public approval", () => {
  const result = auditPublicMedia(
    [row(testPath)],
    legacy,
    approved([{ ...record, path: testPath, gitBlobSha: SHA }]),
  );
  assert.match(result.errors[0], /may not be reclassified/);
  // A new, explicitly reviewed replacement can retire the legacy hold.
  assert.equal(
    auditPublicMedia([row(testPath, NEW)], legacy, approved([{ ...record, path: testPath }])).errors
      .length,
    0,
  );
});

test("signed-private registry cannot point into public or duplicate its bytes under another name", () => {
  const catalog = parsePrivateCatalog({ version: 1, assets: [privateRecord] });
  const result = auditPublicMedia([row(newPath, NEW)], legacy, approved([record]), catalog);
  assert.match(result.errors[0], /Signed-private media also appears in public storage/);
  assert.throws(() =>
    parsePrivateCatalog({ version: 1, assets: [{ ...privateRecord, path: "public/test.wav" }] }),
  );
  assert.throws(() =>
    parsePrivateCatalog({
      version: 1,
      assets: [{ ...privateRecord, distribution: "public-free" }],
    }),
  );
  assert.throws(() =>
    parsePrivateCatalog({ version: 1, assets: [{ ...privateRecord, sha256: "x" }] }),
  );
  assert.equal(auditPublicMedia([row(legacyPath)], legacy, approved(), catalog).errors.length, 0);
});

test("recognizes case-insensitive audio/video extensions and rejects symlinks", () => {
  assert(isPublicMedia("public/banner.MP4"));
  assert(isPublicMedia("public/samplers/clip.OPUS"));
  assert(!isPublicMedia("public/icon.png"));
  assert.match(
    auditPublicMedia([row(legacyPath, SHA, "120000")], legacy, approved()).errors[0],
    /regular/,
  );
});
