/**
 * Non-destructive distribution gate for public media, including audio-bearing video.
 * Baseline is deliberately frozen to the audited release; changed/new bytes require
 * an explicit rights/distribution record. This is a review gate, not browser DRM.
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const BASELINE_PATH = "docs/audio/public-media-legacy.tsv";
const APPROVALS_PATH = "docs/audio/public-media-approvals.json";
const PRIVATE_CATALOG_PATH = "src/lib/sound-assets/private-catalog.json";
// Pins the legacy exception inventory so it cannot silently expand during content
// work. New or replaced assets belong in the explicit approvals manifest.
const BASELINE_SHA256 = "1315d17d9acedd7c3b4cc3981a1bf4e127571aa6295dfd714012fc6799032334";
const DISTRIBUTION = new Set(["public-free", "public-preview", "public-marketing"]);
const PUBLIC_MEDIA =
  /\.(?:wav|mp3|m4a|ogg|flac|aac|webm|aif|aiff|mp4|mov|m4v|opus|oga|aifc|wma|caf|mid|midi)$/i;
const BLOB = /^[a-f0-9]{40}$/;
const CLASSES = new Set([
  "procedural-manifest-unapproved",
  "recorded-credit-reference",
  "recorded-review",
  "sleigh-credit-reference",
  "rumoso-voice-credit-reference",
  "symphony-credit-reference",
  "sample-pack-review",
  "preview-review",
  "video-review",
  "other-media-review",
  "rights-hold-noncommercial",
]);
const INTENDED_ACCESS = new Set([
  "free-profile-labelled",
  "other-profile-labelled-review",
  "shared-runtime-review",
  "music-runtime-review",
  "public-preview",
  "marketing-public",
  "admin-only-test",
  "review",
]);

export function isPublicMedia(path) {
  return typeof path === "string" && path.startsWith("public/") && PUBLIC_MEDIA.test(path);
}
function safePublicPath(path) {
  return (
    isPublicMedia(path) &&
    !path.includes("\\") &&
    !path.split("/").some((p) => !p || p === "." || p === "..")
  );
}

export function parseLegacyInventory(raw) {
  const map = new Map();
  for (const line of raw.split(/\r?\n/)) {
    if (!line || line.startsWith("#")) continue;
    const columns = line.split("\t");
    const [sha, classification, access, path] = columns;
    if (
      columns.length !== 4 ||
      !BLOB.test(sha) ||
      !CLASSES.has(classification) ||
      !INTENDED_ACCESS.has(access) ||
      !safePublicPath(path) ||
      map.has(path)
    ) {
      throw new Error("Malformed or duplicate legacy media inventory row: " + line);
    }
    map.set(path, { sha, classification, access });
  }
  return map;
}

function validRights(record) {
  return (
    ["original", "commissioned", "licensed", "public-domain"].includes(record.provenance) &&
    [record.source, record.license, record.attribution, record.reviewedBy].every(
      (value) => typeof value === "string" && value.trim().length > 0,
    ) &&
    /^\d{4}-\d{2}-\d{2}$/.test(record.reviewedOn ?? "") &&
    Number.isFinite(Date.parse(record.reviewedOn)) &&
    record.commercialUse === true &&
    record.publicClientExtractionPermitted === true
  );
}

function incompatibleLicense(license) {
  return /\b(?:noncommercial|non-commercial|test-only|unknown|unapproved)\b|\bCC[- ]*BY[- ]*NC\b|\bCC[- ]*BY[- ]*ND\b/i.test(
    license,
  );
}

export function parsePrivateCatalog(raw) {
  if (raw?.version !== 1 || !Array.isArray(raw.assets))
    throw new Error("Expected version 1 private sound catalog");
  const map = new Map(),
    ids = new Set();
  for (const asset of raw.assets) {
    if (
      !asset ||
      typeof asset.id !== "string" ||
      !asset.id.trim() ||
      ids.has(asset.id) ||
      typeof asset.path !== "string" ||
      asset.path.startsWith("public/") ||
      !/^[a-zA-Z0-9._/-]+$/.test(asset.path) ||
      asset.path.split("/").some((part) => !part || part === "." || part === "..") ||
      !PUBLIC_MEDIA.test(asset.path) ||
      !["free", "drive_plus"].includes(asset.tier) ||
      typeof asset.contentType !== "string" ||
      !asset.contentType.startsWith("audio/") ||
      asset.distribution !== "signed-private" ||
      !BLOB.test(asset.gitBlobSha) ||
      !/^[a-f0-9]{64}$/.test(asset.sha256 ?? "") ||
      !Number.isSafeInteger(asset.byteLength) ||
      asset.byteLength <= 0 ||
      !validRights(asset) ||
      incompatibleLicense(asset.license) ||
      map.has(asset.path)
    )
      throw new Error(
        "Invalid or duplicate signed sound asset: " + (asset?.path ?? "[missing path]"),
      );
    ids.add(asset.id);
    map.set(asset.path, asset);
  }
  return map;
}

export function parsePublicApprovals(raw) {
  if (raw?.version !== 1 || !Array.isArray(raw.assets))
    throw new Error("Expected version 1 public media approvals");
  const map = new Map();
  for (const record of raw.assets) {
    if (
      !record ||
      !safePublicPath(record.path) ||
      !BLOB.test(record.gitBlobSha) ||
      !DISTRIBUTION.has(record.distribution) ||
      !validRights(record) ||
      map.has(record.path)
    ) {
      throw new Error(
        "Invalid or duplicate public-media approval: " + (record?.path ?? "[missing path]"),
      );
    }
    // A reviewer must resolve source terms before signing off; disallow explicit
    // incompatible labels rather than accepting assertions against known terms.
    if (incompatibleLicense(record.license))
      throw new Error("Incompatible or unverified license in approval: " + record.path);
    map.set(record.path, record);
  }
  return map;
}

export function auditPublicMedia(tree, legacy, approvals, privateCatalog = new Map()) {
  const errors = [];
  const warnings = [];
  let legacyCount = 0,
    reviewedCount = 0;
  const paths = new Set();
  const privateBlobs = new Set([...privateCatalog.values()].map((asset) => asset.gitBlobSha));
  for (const row of tree) {
    const { path, sha, mode } = row;
    if (!isPublicMedia(path)) continue;
    if (paths.has(path)) {
      errors.push("Duplicate or conflicted index entry: " + path);
      continue;
    }
    paths.add(path);
    if (!safePublicPath(path) || !BLOB.test(sha) || !/^100(?:644|755)$/.test(mode)) {
      errors.push("Public media must be a regular, version-controlled file: " + path);
      continue;
    }
    if (
      privateBlobs.has(sha) ||
      [...privateCatalog.keys()].some((storageKey) => path === "public/" + storageKey)
    ) {
      errors.push("Signed-private media also appears in public storage: " + path);
      continue;
    }
    const previous = legacy.get(path);
    const approved = approvals.get(path);
    if (previous?.sha === sha) {
      legacyCount++;
      if (previous.classification === "rights-hold-noncommercial") {
        warnings.push(
          "URGENT legacy rights hold: " +
            path +
            " — test-only/noncommercial; remove or replace the public copy before general release.",
        );
      } else if (approved?.gitBlobSha === sha) {
        reviewedCount++;
      }
      continue;
    }
    if (approved?.gitBlobSha !== sha) {
      errors.push(
        (previous ? "Changed legacy bytes" : "Unregistered new media") +
          ": " +
          path +
          ". Add a reviewed public approval for these exact bytes, or distribute private/premium media through signed delivery.",
      );
      continue;
    }
    reviewedCount++;
  }
  for (const [path, approved] of approvals) {
    if (!tree.some((row) => row.path === path && row.sha === approved.gitBlobSha)) {
      errors.push("Stale public approval (record does not match tracked bytes): " + path);
    }
    if (
      legacy.get(path)?.classification === "rights-hold-noncommercial" &&
      legacy.get(path)?.sha === approved.gitBlobSha
    ) {
      errors.push(
        "Existing noncommercial/test-only bytes may not be reclassified as approved: " + path,
      );
    }
  }
  return { errors, warnings, legacyCount, reviewedCount };
}

function git(cwd, args) {
  return execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
}
function readIndex(cwd) {
  return git(cwd, ["ls-files", "--stage", "-z", "--", "public"])
    .split("\0")
    .filter(Boolean)
    .map((line) => {
      const tab = line.indexOf("\t");
      const [mode, sha, stage] = line.slice(0, tab).split(" ");
      return { mode, sha, stage, path: line.slice(tab + 1) };
    });
}

export function runPublicMediaCheck(cwd = ROOT) {
  const raw = readFileSync(resolve(cwd, BASELINE_PATH), "utf8");
  if (createHash("sha256").update(raw.replace(/\r\n/g, "\n")).digest("hex") !== BASELINE_SHA256)
    throw new Error("Legacy media baseline changed; use a reviewed per-file approval instead.");
  const legacy = parseLegacyInventory(raw);
  const approvals = parsePublicApprovals(
    JSON.parse(readFileSync(resolve(cwd, APPROVALS_PATH), "utf8")),
  );
  const privateCatalog = parsePrivateCatalog(
    JSON.parse(readFileSync(resolve(cwd, PRIVATE_CATALOG_PATH), "utf8")),
  );
  const tree = readIndex(cwd);
  const result = auditPublicMedia(tree, legacy, approvals, privateCatalog);
  // New/modified media in a local working tree must be staged, then reviewed.
  // CI runs on a clean checked-out commit and validates its exact Git blob IDs.
  const untracked = git(cwd, ["ls-files", "--others", "--exclude-standard", "-z", "--", "public"]);
  const modified = git(cwd, ["diff", "--name-only", "--diff-filter=AM", "-z", "--", "public"]);
  for (const path of new Set((untracked + modified).split("\0").filter(isPublicMedia))) {
    result.errors.push("Unstaged media (stage exact bytes before review): " + path);
  }
  return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = runPublicMediaCheck();
    for (const warning of result.warnings) console.warn(warning);
    for (const error of result.errors) console.error(error);
    console.log(
      "Public media: " +
        result.legacyCount +
        " frozen legacy entries; " +
        result.reviewedCount +
        " explicit approvals; " +
        result.errors.length +
        " errors.",
    );
    if (result.errors.length) process.exitCode = 1;
  } catch (error) {
    console.error("Public media audit failed:", error.message);
    process.exitCode = 1;
  }
}
