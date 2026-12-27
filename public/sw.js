const CACHE_PREFIX = "elcamoso-shell-";
const CACHE = CACHE_PREFIX + "v91";
// Bump CACHE whenever a file under /sample-packs/recorded/ is replaced at the same URL.
const WORKLET = "/audio/combustion-processor.js";
// Keep in sync with COMBUSTION_WORKLET_VERSION (checked by src/lib/sound/sw-precache.test.ts).
const WORKLET_URL = WORKLET + "?v=2026-11-08a";
// Everything the sound engine fetches at drive start. Cached on install so a drive never
// depends on the network (checked against the folder by sw-precache.test.ts).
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
    url.pathname.startsWith("/sample-packs/recorded/")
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

async function storePublic(cache, key, res) {
  if (!canStorePublicResponse(res)) return;
  try {
    await cache.put(key, res.clone());
  } catch {
    // A storage/quota error must not stop audio or navigation.
  }
}

function publicFetch(key) {
  return fetch(key, {
    credentials: "omit",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    redirect: "error",
  });
}

async function precachePublic(cache, url, document = false) {
  try {
    if (await cache.match(url)) return;
    const res = await publicFetch(url);
    if (document && !(res.headers.get("content-type") ?? "").toLowerCase().includes("text/html"))
      return;
    await storePublic(cache, url, res);
  } catch {
    // Best effort: fetch assets on demand if an installation request fails.
  }
}

function precacheAudio(cache) {
  const queue = [...AUDIO];
  const worker = async () => {
    for (;;) {
      const url = queue.shift();
      if (url === undefined) return;
      await precachePublic(cache, url);
    }
  };
  return Promise.all(Array.from({ length: PRECACHE_CONCURRENCY }, worker));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.all(SHELL.map((url) => precachePublic(cache, url)));
      // Anonymous SSR gives the existing web app an offline shell. This never
      // fetches the signed-in page, checkout, or link-token URL.
      for (const url of PUBLIC_DOCUMENTS) await precachePublic(cache, url, true);
      // Keep existing audio banks available offline without a burst of parallel
      // downloads starving the car's CPU. No change to the recording list.
      await precacheAudio(cache);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      // In particular purge v90 and earlier: they may contain private SSR HTML.
      // Never use global caches.match() or delete unrelated app cache names.
      await Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

async function navigate(req, url) {
  try {
    // Network-first for deploy freshness. Real navigation is never persisted.
    return await fetch(req, { cache: "no-store" });
  } catch {
    if (!isPublicDocument(url) || hasPrivateRequestHeaders(req)) return Response.error();
    const cache = await caches.open(CACHE);
    return (await cache.match(url.pathname)) ?? Response.error();
  }
}

async function staticAsset(req) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(req);
  if (cached) return cached;
  // Use only an anonymous public fetch to create a cache entry. The normal
  // entitlement layer still controls profile playback; this is not browser DRM.
  const res = await publicFetch(req.url);
  await storePublic(cache, req, res);
  return res;
}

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
