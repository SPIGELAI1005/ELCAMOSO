# Premium sound asset protection

**Status:** December 2026 P0 inventory and distribution gate; signed delivery infrastructure remains unprovisioned for existing profiles.

**Related:** `docs/audio/PUBLIC_MEDIA_GOVERNANCE.md`, `docs/audio-asset-requirements.md`, `src/lib/sound-assets/`.

## Current delivery model

The old August audit no longer describes the repository. There are 1,320 audio and five MP4 media paths under `public/` on the audited main branch. Static bytes can be requested directly, irrespective of the profile entitlement check. The signed server catalog is still empty. The exact-byte legacy inventory and gate prevent newly added or replaced media from shipping without source/rights and public distribution review. Existing public bytes are **not cleared** by the baseline; two admin-only Caravan test voice clips are flagged with explicit noncommercial rights holds.

The migration checklist in [Public media governance](audio/PUBLIC_MEDIA_GOVERNANCE.md) deliberately preserves existing free and protected profile audio while requiring genuine source review, private storage, entitlement/fallback tests and production verification before moving paid assets. Do not weaken existing profile entitlements or describe this as DRM.

Procedural code in the browser is inspectable. Keep recorded private assets outside the public directory and validate signed delivery at the private origin/CDN.

## Target model (signed private assets)

Reasonable subscription enforcement — **not DRM**.

```
Client (authenticated)
    │
    ▼
POST /api/sound-assets/manifest
    │  resolve session (optional for FREE-only assets)
    │  filter catalog by entitlement (all_sound_profiles)
    │  issue short-lived signed URLs (30 min default)
    ▼
Manifest JSON { assets: [{ id, url, expiresAt }] }
    │
    ▼
Client prefetch → fetch(url) → decodeAudioData → bounded in-memory cache
    │
    ▼
Engine plays AudioBuffer (procedural mix-under unchanged)
```

**Delivery route:** `GET /api/sound-assets/delivery?path=&exp=&sig=`

- Verifies HMAC signature and expiry.
- Serves the **whole file** once (or redirects to CDN/R2). Does **not** stream per-frame through the app server.
- Signature is only minted after entitlement check in the manifest builder, so premium paths never receive valid URLs without Drive+.

### FREE tier

FREE sample assets (if any) may use the same signing flow or remain on a public CDN path. The catalog marks each asset `tier: "free" | "drive_plus"`. Unauthenticated manifest requests receive FREE assets only.

### Production storage

| Env                          | Purpose                                                                                 |
| ---------------------------- | --------------------------------------------------------------------------------------- |
| `SOUND_ASSET_SIGNING_SECRET` | HMAC secret for signed URLs (required when catalog non-empty)                           |
| `SOUND_ASSETS_STORAGE_ROOT`  | Local directory for dev/single-node file serve                                          |
| `SOUND_ASSETS_CDN_BASE_URL`  | Optional. When set, delivery redirects to `{CDN}/{path}?…` instead of reading from disk |

For object storage (R2, S3), prefer **CDN-signed URLs** at the edge. The manifest service can be extended to call provider APIs; the entitlement gate stays the same.

---

## Tesla browser constraints

- Prefetch manifests **before** drive or on Wi‑Fi when possible.
- Prefer bounded decoded in-memory buffers; do not persist protected bytes without explicit rights/expiry rules and verified purge. Recheck entitlement before new sessions.
- Keep procedural fallback so Drive audio never depends on network mid-session.
- Signed URL TTL (30 min) balances re-auth overhead vs. link sharing window.
- Avoid large manifest payloads; filter by `personality` in the request body when needed.

---

## Limitations (non-negotiable)

Browser-delivered audio **cannot be made impossible to copy**.

| Threat                                 | Mitigation                                            | Residual risk                             |
| -------------------------------------- | ----------------------------------------------------- | ----------------------------------------- |
| DevTools → save URL                    | Short TTL + per-session manifest                      | Determined user can capture during window |
| Screen/audio capture                   | None (out of scope)                                   | Always possible                           |
| Shared signed URL                      | Expiry + optional IP binding later                    | Link works until expiry                   |
| Offline cache after cancel             | Periodic manifest refresh; stale cache OK for session | User keeps buffers until cleared          |
| Procedural profile reverse-engineering | Not targeted                                          | Code visible in bundle                    |

**Goal:** Raise the effort bar for casual redistribution and tie bulk downloads to an active subscription — not forensic DRM.

---

## Implementation map

| File                                       | Role                                                                     |
| ------------------------------------------ | ------------------------------------------------------------------------ |
| `src/lib/sound-assets/types.ts`            | Manifest and catalog types                                               |
| `src/lib/sound-assets/catalog.ts`          | Asset registry backed by reviewed private catalog JSON (currently empty) |
| `src/lib/sound-assets/signing.ts`          | HMAC sign/verify                                                         |
| `src/lib/sound-assets/manifest-service.ts` | Entitlement filter + URL minting                                         |
| `src/routes/api/sound-assets/manifest.ts`  | Authenticated manifest endpoint                                          |
| `src/routes/api/sound-assets/delivery.ts`  | Signed file delivery (whole file)                                        |
| `src/lib/sound-assets/client-loader.ts`    | Browser prefetch + decode helper                                         |

When adding assets: register in `private-catalog.json`, place files under `SOUND_ASSETS_STORAGE_ROOT` (never `public/`), wire `sampleMap` in the engine per `audio-asset-requirements.md`.

---

## Checklist before shipping WAVs

- [ ] Register each private file in `private-catalog.json` with rights provenance, byte identity and correct `tier`
- [ ] Set `SOUND_ASSET_SIGNING_SECRET` in production
- [ ] Confirm no signed-private bytes under `public/` using the governance gate
- [ ] Load test manifest + prefetch on Tesla browser
- [ ] Verify procedural fallback when manifest unavailable
- [ ] Document new personalities in `audio-asset-requirements.md`
