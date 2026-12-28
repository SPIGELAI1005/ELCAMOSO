const CACHE_PREFIX = "elcamoso-shell-";
const CACHE = CACHE_PREFIX + "v92";
const CORE_PREFIX = CACHE + "-core-";
const POINTER = "/__elcamoso_offline_pointer__";
const MANIFEST = "/offline-assets.json";
// Bump CACHE whenever a file under /sample-packs/recorded/ is replaced at the same URL.
const WORKLET = "/audio/combustion-processor.js";
// Keep in sync with COMBUSTION_WORKLET_VERSION (checked by src/lib/sound/sw-precache.test.ts).
const WORKLET_URL = WORKLET + "?v=2026-11-08a";
// Recorded sound banks are kept available on demand and in the explicit
// parked offline preparation package (checked by sw-precache.test.ts).
const AUDIO = [
  WORKLET_URL,
  "/sample-packs/recorded/beds-v1/dragon.m4a",
  "/sample-packs/recorded/beds-v1/horse.m4a",
  "/sample-packs/recorded/beds-v1/tractor.m4a",
  "/sample-packs/recorded/beds-v1/ufo.m4a",
  "/sample-packs/recorded/siren-v1/police-siren-wail.m4a",
  "/sample-packs/recorded/beds-v2/carriage.m4a",
  "/sample-packs/recorded/beds-v2/sleigh.m4a",
  "/sample-packs/recorded/debris-v1/grains.wav",
  "/sample-packs/recorded/music-v1/agtr.m4a",
  "/sample-packs/recorded/music-v1/banjo.m4a",
  "/sample-packs/recorded/music-v1/choir.m4a",
  "/sample-packs/recorded/music-v1/dguitar.m4a",
  "/sample-packs/recorded/music-v1/drums_std.m4a",
  "/sample-packs/recorded/music-v1/pbass.m4a",
  "/sample-packs/recorded/music-v1/square.m4a",
  "/sample-packs/recorded/music-v1/viola.m4a",
  "/sample-packs/recorded/music-v1/contrabass.m4a",
  "/sample-packs/recorded/music-v1/sax.m4a",
  "/sample-packs/recorded/music-v1/epiano.m4a",
  "/sample-packs/recorded/music-v1/drums_jazz.m4a",
  "/sample-packs/recorded/music-v1/flute.m4a",
  "/sample-packs/recorded/music-v1/oboe.m4a",
  "/sample-packs/recorded/music-v1/clarinet.m4a",
  "/sample-packs/recorded/music-v1/harp.m4a",
  "/sample-packs/recorded/music-v1/glock.m4a",
  "/sample-packs/recorded/music-v1/polysynth.m4a",
  "/sample-packs/recorded/music-v1/cello.m4a",
  "/sample-packs/recorded/music-v1/drums_elec.m4a",
  "/sample-packs/recorded/music-v1/drums_orch.m4a",
  "/sample-packs/recorded/music-v1/drums_rock.m4a",
  "/sample-packs/recorded/music-v1/drums_room.m4a",
  "/sample-packs/recorded/music-v1/rockgtr.m4a",
  "/sample-packs/recorded/music-v1/rocklead.m4a",
  "/sample-packs/recorded/music-v1/cleangtr.m4a",
  "/sample-packs/recorded/music-v1/rockorgan.m4a",
  "/sample-packs/recorded/music-v1/trumpet.m4a",
  "/sample-packs/recorded/music-v1/ebass.m4a",
  "/sample-packs/recorded/music-v1/guitar.m4a",
  "/sample-packs/recorded/music-v1/horn.m4a",
  "/sample-packs/recorded/music-v1/lead.m4a",
  "/sample-packs/recorded/music-v1/pad.m4a",
  "/sample-packs/recorded/music-v1/piano.m4a",
  "/sample-packs/recorded/music-v1/pizz.m4a",
  "/sample-packs/recorded/music-v1/stab.m4a",
  "/sample-packs/recorded/music-v1/strings.m4a",
  "/sample-packs/recorded/music-v1/synthbass.m4a",
  "/sample-packs/recorded/music-v1/scratch.m4a",
  "/sample-packs/recorded/music-v1/electrobass.m4a",
  "/sample-packs/recorded/music-v1/electrolead.m4a",
  "/sample-packs/recorded/music-v1/electrosub.m4a",
  "/sample-packs/recorded/music-v1/drums_electro.m4a",
  "/sample-packs/recorded/music-v1/leadgtr.m4a",
  "/sample-packs/recorded/music-v1/timpani.m4a",
  "/sample-packs/recorded/music-v1/violin.m4a",
  "/sample-packs/recorded/music-v1/nylon.m4a",
  "/sample-packs/recorded/music-v1/organ.m4a",
  "/sample-packs/recorded/music-v1/brass.m4a",
  "/sample-packs/recorded/music-v1/drums_latin.m4a",
  "/sample-packs/recorded/snorts-v1/snort_4.m4a",
  "/sample-packs/recorded/snorts-v1/snort_6.m4a",
  "/sample-packs/recorded/snorts-v2/brrr_a.m4a",
  "/sample-packs/recorded/snorts-v2/brrr_b.m4a",
  "/sample-packs/recorded/sleigh-v2/bells.m4a",
  "/sample-packs/recorded/sleigh-v2/song.m4a",
  "/sample-packs/recorded/coyote-v2/coyote_v2_4_bank.m4a",
  "/sample-packs/recorded/snowmobile-v1/snowmobile_v1_bank.m4a",
  "/sample-packs/recorded/v3/big_twin_regions.m4a",
  "/sample-packs/recorded/v3/f1_passby_regions.m4a",
  "/sample-packs/recorded/v3/maserati_v8_regions.m4a",
  "/sample-packs/recorded/v3/rover_v8_regions.m4a",
  "/sample-packs/recorded/v3/superbike_hi_regions.m4a",
  "/sample-packs/recorded/v4/superbike_street_regions.m4a",
  "/sample-packs/recorded/v6/bt_accel_regions.m4a",
  "/sample-packs/recorded/v6/bt_cruise_regions.m4a",
  "/sample-packs/recorded/v6/bt_decel_regions.m4a",
  "/sample-packs/recorded/v6/bt_growl_regions.m4a",
  "/sample-packs/recorded/v7/ge2_90_model.m4a",
  "/sample-packs/recorded/v7/ge2_o_model.m4a",
  "/sample-packs/recorded/v7/ge2_90_afterfire.m4a",
  "/sample-packs/recorded/v7/ge2_o_afterfire.m4a",
  "/sample-packs/recorded/v7/traby_twin.m4a",
  "/sample-packs/recorded/v7/traby_twin_rev.m4a",
  "/sample-packs/recorded/whinnies-v1/whinny_a.m4a",
  "/sample-packs/recorded/whinnies-v1/whinny_b.m4a",
  "/sample-packs/recorded/whinnies-v1/whinny_c.m4a",
  "/sample-packs/recorded/whinnies-v1/whinny_d.m4a",
  "/sample-packs/recorded/christmas-bells-v1/shake_long_a.m4a",
  "/sample-packs/recorded/christmas-bells-v1/shake_long_b.m4a",
  "/sample-packs/recorded/christmas-bells-v1/shake_mid_a.m4a",
  "/sample-packs/recorded/christmas-bells-v1/shake_mid_b.m4a",
  "/sample-packs/recorded/christmas-bells-v1/shake_mid_c.m4a",
  "/sample-packs/recorded/christmas-bells-v1/shake_short_a.m4a",
  "/sample-packs/recorded/christmas-bells-v1/shake_short_b.m4a",
  "/sample-packs/recorded/christmas-bells-v1/shake_short_c.m4a",
  "/sample-packs/recorded/christmas-bells-v1/shake_short_d.m4a",
  "/sample-packs/recorded/christmas-bells-v1/sparkle_a.m4a",
  "/sample-packs/recorded/christmas-bells-v1/sparkle_b.m4a",
  "/sample-packs/recorded/christmas-bells-v1/sparkle_c.m4a",
  "/sample-packs/recorded/christmas-bells-v1/sparkle_d.m4a",
  "/sample-packs/recorded/christmas-bells-v1/sparkle_e.m4a",
  "/sample-packs/recorded/christmas-bells-v1/sparkle_f.m4a",
  "/sample-packs/recorded/christmas-bells-v1/glock_a.m4a",
  "/sample-packs/recorded/christmas-bells-v1/glock_b.m4a",
];
const SHELL = [
  "/manifest.webmanifest",
  "/icon.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/apple-touch-icon.png",
];

function isDevModuleRequest(url) {
  const p = url.pathname;
  // The worklet URL is versioned with ?v=; it is a production asset, not a Vite module.
  if (p === WORKLET) return false;
  return (
    p.startsWith("/@") ||
    p.startsWith("/src/") ||
    p.startsWith("/node_modules/") ||
    p.includes("/.vite/") ||
    p.endsWith(".tsx") ||
    p.endsWith(".ts") ||
    p.endsWith(".jsx") ||
    p.endsWith(".mjs") ||
    url.searchParams.has("v") ||
    url.searchParams.has("t") ||
    url.searchParams.has("import")
  );
}

// Only these canonical, credential-free documents are safe offline. Never cache SSR
// responses to a user's real navigation: they may contain account data or tokens.
const PUBLIC_DOCUMENTS = ["/", "/drive", "/sounds"];
const PRECACHE_CONCURRENCY = 2;

function isPublicDocument(url) {
  return !url.search && PUBLIC_DOCUMENTS.includes(url.pathname);
}

function hasPrivateRequestHeaders(req) {
  return (
    req.headers.has("authorization") ||
    req.headers.has("x-elcamoso-session") ||
    req.headers.has("cookie")
  );
}

function isSafeStaticAsset(url) {
  if (url.pathname === WORKLET) return !url.search || url.pathname + url.search === WORKLET_URL;
  // Do not cache query-bearing URLs (signed links, tokens, etc.) even when a
  // public resource's path would otherwise match.
  if (url.search) return false;
  return (
    SHELL.includes(url.pathname) ||
    url.pathname.startsWith("/assets/") ||
    url.pathname === "/favicon.png" ||
    AUDIO.includes(url.pathname)
  );
}

function canStorePublicResponse(res) {
  // 206/range, redirected login, opaque, or explicitly private responses
  // must never become reusable offline entries. Vary: * is not cacheable.
  if (res.status !== 200 || res.redirected || res.type === "opaque") return false;
  const control = res.headers.get("cache-control") ?? "";
  const vary = res.headers.get("vary") ?? "";
  if (/(?:^|,)\s*(?:private|no-store|no-cache)(?:\s*[,=]|\s*$)/i.test(control)) return false;
  if (
    vary
      .split(",")
      .some((v) =>
        ["*", "cookie", "authorization", "x-elcamoso-session"].includes(v.trim().toLowerCase()),
      )
  )
    return false;
  return !res.headers.has("set-cookie");
}

const isStaticResponse = (res) =>
  canStorePublicResponse(res) &&
  !/text\/html|application\/xhtml\+xml/i.test(res.headers.get("content-type") ?? "");

async function storePublic(cache, key, res) {
  if (!canStorePublicResponse(res)) return false;
  try {
    await cache.put(key, res.clone());
    return true;
  } catch {
    // A storage/quota error must not stop audio or navigation.
    return false;
  }
}
function publicFetch(key, signal) {
  return fetch(key, {
    credentials: "omit",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    redirect: "error",
    ...(signal ? { signal } : {}),
  });
}
async function precachePublic(cache, url, signal, reuse = []) {
  try {
    if (signal?.aborted) return false;
    const existing = await cache.match(url);
    if (existing && isStaticResponse(existing)) return true;
    for (const other of reuse) {
      if (!other) continue;
      const saved = await other.match(url);
      if (saved && isStaticResponse(saved) && (await storePublic(cache, url, saved))) return true;
    }
    const res = await publicFetch(url, signal);
    return isStaticResponse(res) && (await storePublic(cache, url, res));
  } catch {
    return false;
  }
}

const validVersion = (value) => typeof value === "string" && /^[a-f0-9]{24}$/.test(value);
const validAsset = (path) =>
  typeof path === "string" &&
  /^\/assets\/[A-Za-z0-9._-]+-[A-Za-z0-9_-]{6,}\.(?:js|css|woff2?|wasm|png|svg|avif|webp|jpe?g)$/.test(
    path,
  );

function cleanManifest(raw) {
  if (
    !raw ||
    !validVersion(raw.version) ||
    !Array.isArray(raw.assets) ||
    raw.assets.length === 0 ||
    raw.assets.length > 500
  )
    throw Error("Invalid offline manifest");
  const unique = new Set();
  let bytes = 0;
  for (const asset of raw.assets) {
    if (
      !asset ||
      !validAsset(asset.path) ||
      unique.has(asset.path) ||
      !Number.isSafeInteger(asset.bytes) ||
      asset.bytes <= 0
    )
      throw Error("Invalid offline asset");
    unique.add(asset.path);
    bytes += asset.bytes;
  }
  if (bytes > 100_000_000) throw Error("Offline manifest too large");
  return { version: raw.version, assets: raw.assets.map(({ path, bytes }) => ({ path, bytes })) };
}

let coreVersion;
async function activeCore(cache) {
  if (coreVersion === undefined) {
    const pointer = await cache.match(POINTER);
    try {
      const manifest = pointer && cleanManifest(await pointer.json());
      coreVersion = manifest?.version ?? null;
    } catch {
      coreVersion = null;
    }
  }
  return coreVersion ? caches.open(CORE_PREFIX + coreVersion) : null;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      // Install no network-heavy audio or route dependencies before control.
      // Previously 21 MB of audio blocked first activation.
      await caches.open(CACHE);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      const cache = await caches.open(CACHE);
      // v91 stored only credential-free public recorded assets. Preserve known
      // unchanged banks, never migrate its documents or arbitrary assets.
      if (keys.includes(CACHE_PREFIX + "v91")) {
        const old = await caches.open(CACHE_PREFIX + "v91");
        for (const url of AUDIO) {
          try {
            const res = await old.match(url);
            if (res && isStaticResponse(res)) await storePublic(cache, url, res);
          } catch {
            /* best effort; can be downloaded again */
          }
        }
      }
      await activeCore(cache);
      const keep = coreVersion ? CORE_PREFIX + coreVersion : null;
      await Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE && key !== keep)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

async function navigate(req, url) {
  try {
    // Never persist the user's real navigation.
    return await fetch(req, { cache: "no-store" });
  } catch {
    if (!isPublicDocument(url) || hasPrivateRequestHeaders(req) || req.headers.has("range"))
      return Response.error();
    const core = await activeCore(await caches.open(CACHE));
    return (core && (await core.match(url.pathname))) ?? Response.error();
  }
}

async function staticAsset(req) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(req);
  if (cached && isStaticResponse(cached)) return cached;
  const path = new URL(req.url).pathname;
  if (validAsset(path)) {
    const core = await activeCore(cache);
    const prepared = core && (await core.match(req));
    if (prepared && isStaticResponse(prepared)) return prepared;
  }
  const res = await publicFetch(req.url);
  if (isStaticResponse(res)) await storePublic(cache, req, res);
  return res;
}

async function checkOffline() {
  const cache = await caches.open(CACHE);
  const pointer = await cache.match(POINTER);
  let coreReady = false;
  try {
    const manifest = pointer && cleanManifest(await pointer.json());
    const core = manifest && (await activeCore(cache));
    if (core && manifest) {
      const files = [...manifest.assets.map((a) => a.path), ...PUBLIC_DOCUMENTS];
      const keys = new Set((await core.keys()).map((r) => new URL(r.url).pathname));
      coreReady = files.every((path) => keys.has(path));
    }
  } catch {
    /* incomplete package */
  }
  const keys = new Set(
    (await cache.keys()).map((r) => {
      const url = new URL(r.url);
      return url.pathname + url.search;
    }),
  );
  const audioReady = AUDIO.filter((path) => keys.has(path)).length;
  return {
    coreReady,
    audioReady,
    audioTotal: AUDIO.length,
    ready: coreReady && audioReady === AUDIO.length,
  };
}

let preparation = null;
const send = (port, data) => {
  try {
    port?.postMessage(data);
  } catch {
    /* disconnected UI */
  }
};
function assertActive(signal) {
  if (signal.aborted) throw Error("Cancelled");
}
async function prepareOffline(port, signal) {
  const cache = await caches.open(CACHE);
  let staging;
  let previous;
  try {
    const res = await publicFetch(MANIFEST, signal);
    if (!canStorePublicResponse(res)) throw Error("Manifest unavailable");
    const text = await res.text();
    if (text.length > 100_000) throw Error("Manifest too large");
    const manifest = cleanManifest(JSON.parse(text));
    const previousCore = await activeCore(cache);
    previous = coreVersion;
    staging = CORE_PREFIX + manifest.version;
    const core = await caches.open(staging);
    const total = manifest.assets.length + PUBLIC_DOCUMENTS.length + AUDIO.length + SHELL.length;
    let completed = 0;
    const progress = () => send(port, { type: "progress", completed, total });
    progress();
    const files = [
      ...manifest.assets.map((asset) => ({
        cache: core,
        path: asset.path,
        reuse: [cache, previousCore],
      })),
      ...SHELL.map((path) => ({ cache, path })),
      ...AUDIO.map((path) => ({ cache, path })),
    ];
    let failed = false;
    const downloader = async () => {
      for (;;) {
        assertActive(signal);
        if (failed) return;
        const entry = files.shift();
        if (!entry) return;
        if (!(await precachePublic(entry.cache, entry.path, signal, entry.reuse))) {
          failed = true;
          return;
        }
        completed++;
        progress();
      }
    };
    await Promise.all(Array.from({ length: PRECACHE_CONCURRENCY }, downloader));
    assertActive(signal);
    if (failed) throw Error("An offline file could not be cached");
    const paths = new Set(manifest.assets.map((asset) => asset.path));
    // Fresh anonymous HTML, matching this build's complete static asset set.
    // Never replace an active document from a different deployment.
    const docs = [];
    for (const path of PUBLIC_DOCUMENTS) {
      assertActive(signal);
      const response = await publicFetch(path, signal);
      if (
        !canStorePublicResponse(response) ||
        !(response.headers.get("content-type") ?? "").toLowerCase().includes("text/html")
      )
        throw Error("Public shell unavailable");
      const html = await response.clone().text();
      if (html.length > 2_000_000) throw Error("Shell too large");
      const refs = [...html.matchAll(/(?:src|href)=["'](\/assets\/[^"']+)["']/g)].map((m) => m[1]);
      if (!refs.length || refs.some((ref) => !validAsset(ref) || !paths.has(ref)))
        throw Error("Shell and manifest disagree");
      docs.push({ path, response });
    }
    // A completed version can be advertised only after the actual files and
    // anonymous documents were stored. Retain the previous core until then.
    for (const { path, response } of docs) {
      assertActive(signal);
      if (!(await storePublic(core, path, response))) throw Error("Shell could not be stored");
      completed++;
      progress();
    }
    assertActive(signal);
    await cache.put(
      POINTER,
      new Response(JSON.stringify(manifest), { headers: { "content-type": "application/json" } }),
    );
    coreVersion = manifest.version;
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key.startsWith(CORE_PREFIX) && key !== staging)
        .map((key) => caches.delete(key)),
    );
    const status = await checkOffline();
    send(port, { type: status.ready ? "done" : "failed", ...status });
  } catch {
    if (staging && staging !== CORE_PREFIX + previous)
      await caches.delete(staging).catch(() => undefined);
    send(port, {
      type: signal.aborted ? "cancelled" : "failed",
      ...(await checkOffline().catch(() => ({}))),
    });
  }
}
self.addEventListener("message", (event) => {
  if (!event.source?.url || new URL(event.source.url).origin !== self.location.origin) return;
  const command = event.data?.type;
  const port = event.ports?.[0];
  if (command === "ELCAMOSO_OFFLINE_CANCEL") {
    preparation?.abort();
    return;
  }
  if (!port) return;
  if (command === "ELCAMOSO_OFFLINE_STATUS") {
    event.waitUntil(
      checkOffline().then(
        (status) => send(port, { type: "status", ...status }),
        () => send(port, { type: "failed" }),
      ),
    );
    return;
  }
  if (command !== "ELCAMOSO_OFFLINE_PREPARE") return;
  if (preparation) {
    send(port, { type: "busy" });
    return;
  }
  const controller = new AbortController();
  preparation = controller;
  const timer = setTimeout(() => controller.abort(), 15 * 60_000);
  event.waitUntil(
    prepareOffline(port, controller.signal).finally(() => {
      clearTimeout(timer);
      preparation = null;
    }),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes("elcamoso-traces") || url.protocol === "indexeddb:") return;
  if (isDevModuleRequest(url)) return;

  const isDocument =
    req.mode === "navigate" || (req.headers.get("accept") ?? "").includes("text/html");
  if (isDocument) {
    event.respondWith(navigate(req, url));
    return;
  }
  // Protected/API routes (including signed media delivery) are never put in
  // Cache Storage. Keep authenticated or byte range requests network-only.
  if (!isSafeStaticAsset(url) || hasPrivateRequestHeaders(req) || req.headers.has("range")) return;
  event.respondWith(staticAsset(req));
});
