import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { deliverSignedSoundAsset, resolveSafeAssetPath } from "./delivery-service";
import { signAssetPath } from "./signing";

const KEY = "test-signing-key-only";
const ASSET = "packs/clip.wav";
vi.mock("@/lib/sound-assets/catalog", () => ({
  findSoundAssetByPath: (path: string) =>
    path === "packs/clip.wav"
      ? {
          path,
          tier: "drive_plus",
          contentType: "audio/wav",
          byteLength: 7,
          sha256: "f16d05ec6b29248d2c61adb1e9263f78e4f7bace1b955014a2d17872cfe4064d",
        }
      : undefined,
}));

describe("private audio delivery", () => {
  let scratch: string;
  let storage: string;
  const now = 100_000;
  const expiresAt = now + 60_000;
  beforeEach(async () => {
    scratch = await mkdtemp(join(tmpdir(), "elc-asset-test-"));
    storage = join(scratch, "storage");
    await mkdir(join(storage, "packs"), { recursive: true });
    vi.stubEnv("SOUND_ASSET_SIGNING_SECRET", KEY);
    vi.stubEnv("SOUND_ASSETS_STORAGE_ROOT", storage);
    vi.stubEnv("SOUND_ASSETS_CDN_BASE_URL", "");
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    await rm(scratch, { recursive: true, force: true });
  });

  function deliver(path = ASSET, signature = signAssetPath(path, expiresAt, KEY)) {
    return deliverSignedSoundAsset({ path, expiresAt, signature, now });
  }

  it("uses exact storage identities, not normalized traversal paths", () => {
    expect(resolveSafeAssetPath(ASSET)).toBe(ASSET);
    for (const candidate of [
      "../packs/clip.wav",
      "packs/../clip.wav",
      "/packs/clip.wav",
      "packs//clip.wav",
      "packs/./clip.wav",
      "packs\\clip.wav",
      "C:/clip.wav",
      "packs/%2e%2e/clip.wav",
      "packs/clip.wav?sig=foo",
      "packs/clip.wav#secret",
    ]) {
      expect(() => resolveSafeAssetPath(candidate)).toThrow("Invalid asset path");
    }
  });

  it("returns entitled signed bytes with no-store rather than an expiry-independent HTTP cache", async () => {
    await writeFile(join(storage, ASSET), "fixture");
    const response = await deliver();
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.text()).toBe("fixture");
    await expect(deliver(ASSET, "not-valid")).rejects.toMatchObject({ status: 403 });
    await writeFile(join(storage, ASSET), "changed");
    await expect(deliver()).rejects.toMatchObject({ status: 503 });
  });

  it("rejects a registered path escaping storage via a symlink", async () => {
    const outside = join(scratch, "storage-other");
    await mkdir(outside);
    await writeFile(join(outside, "clip.wav"), "must not read");
    try {
      await symlink(join(outside, "clip.wav"), join(storage, ASSET), "file");
    } catch (error) {
      // Windows test environments may not be granted symlink permission. The
      // production Linux deployment and CI run this assertion.
      if ((error as NodeJS.ErrnoException).code === "EPERM") return;
      throw error;
    }
    await expect(deliver()).rejects.toMatchObject({ status: 400 });
  });
});
