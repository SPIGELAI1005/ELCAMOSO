import { createHash } from "node:crypto";
import { readFile, realpath } from "node:fs/promises";
import path from "node:path";

import { findSoundAssetByPath } from "@/lib/sound-assets/catalog";
import { getSoundAssetSigningSecret, verifySignedDelivery } from "@/lib/sound-assets/signing";

export class SoundAssetDeliveryError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "SoundAssetDeliveryError";
    this.status = status;
  }
}

function resolveStorageRoot(): string | null {
  const root = process.env["SOUND_ASSETS_STORAGE_ROOT"]?.trim();
  return root || null;
}

/** Asset identities are literal POSIX storage keys, not normalized user paths. */
export function resolveSafeAssetPath(relativePath: string): string {
  if (
    !relativePath ||
    relativePath.includes("\\") ||
    relativePath.includes("%") ||
    relativePath.includes("?") ||
    relativePath.includes("#") ||
    relativePath.includes("\0") ||
    relativePath.split("/").some((part) => !part || part === "." || part === "..") ||
    path.isAbsolute(relativePath) ||
    /^[a-zA-Z]:/.test(relativePath)
  ) {
    throw new SoundAssetDeliveryError("Invalid asset path", 400);
  }
  return relativePath;
}

function isInsideStorage(root: string, file: string): boolean {
  const relative = path.relative(root, file);
  return (
    Boolean(relative) &&
    relative !== ".." &&
    !relative.startsWith(".." + path.sep) &&
    !path.isAbsolute(relative)
  );
}

export async function deliverSignedSoundAsset(input: {
  path: string;
  expiresAt: number;
  signature: string;
  now?: number;
}): Promise<Response> {
  const secret = getSoundAssetSigningSecret();
  if (!secret) {
    throw new SoundAssetDeliveryError("Sound asset delivery is not configured", 503);
  }

  const safePath = resolveSafeAssetPath(input.path);
  const descriptor = findSoundAssetByPath(safePath);
  if (!descriptor) {
    throw new SoundAssetDeliveryError("Asset not found", 404);
  }

  const valid = verifySignedDelivery({
    path: safePath,
    expiresAt: input.expiresAt,
    signature: input.signature,
    secret,
    ...(input.now !== undefined ? { now: input.now } : {}),
  });
  if (!valid) {
    throw new SoundAssetDeliveryError("Invalid or expired signature", 403);
  }

  const cdnBase = process.env["SOUND_ASSETS_CDN_BASE_URL"]?.trim();
  if (cdnBase) {
    const base = cdnBase.replace(/\/$/, "");
    const redirectUrl = `${base}/${safePath}?exp=${input.expiresAt}&sig=${encodeURIComponent(input.signature)}`;
    return new Response(null, {
      status: 302,
      headers: {
        location: redirectUrl,
        "cache-control": "private, no-store",
      },
    });
  }

  const storageRoot = resolveStorageRoot();
  if (!storageRoot) {
    throw new SoundAssetDeliveryError("Asset storage is not configured", 503);
  }

  let fileBytes: Buffer;
  try {
    // Reject symlink escapes as well as lexical traversal. Storage is owned by
    // this deployment, not writable by client uploads.
    const realRoot = await realpath(storageRoot);
    const realFile = await realpath(path.join(realRoot, safePath));
    if (!isInsideStorage(realRoot, realFile)) {
      throw new SoundAssetDeliveryError("Invalid asset path", 400);
    }
    fileBytes = await readFile(realFile);
  } catch (error) {
    if (error instanceof SoundAssetDeliveryError) throw error;
    throw new SoundAssetDeliveryError("Asset file missing", 404);
  }

  if (
    (descriptor.byteLength !== undefined && descriptor.byteLength !== fileBytes.byteLength) ||
    (descriptor.sha256 &&
      createHash("sha256").update(fileBytes).digest("hex") !== descriptor.sha256)
  ) {
    throw new SoundAssetDeliveryError("Asset integrity check failed", 503);
  }

  const responseBody = new Uint8Array(fileBytes).buffer as ArrayBuffer;
  return new Response(responseBody, {
    status: 200,
    headers: {
      "content-type": descriptor.contentType,
      "content-length": String(fileBytes.byteLength),
      "cache-control": "private, no-store",
    },
  });
}
