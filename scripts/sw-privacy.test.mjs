import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";

const sw = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const origin = "https://elcamoso.example";
const currentCache = "elcamoso-shell-v91";
const key = (req) => new URL(typeof req === "string" ? req : req.url, origin).href;

function worker() {
  const handlers = new Map(),
    storage = new Map(),
    fetches = [];
  let online = true,
    skipWaiting = 0,
    claimed = 0;
  let respond = (req, init) =>
    new Response(init.credentials === "omit" ? "anonymous" : "private user", {
      headers: {
        "content-type":
          key(req).endsWith("/drive") || key(req).endsWith("/sounds") || key(req).endsWith("/")
            ? "text/html"
            : "application/octet-stream",
        "cache-control": "public, max-age=0, must-revalidate",
      },
    });
  const caches = {
    async open(name) {
      if (!storage.has(name)) storage.set(name, new Map());
      const data = storage.get(name);
      return {
        async match(req) {
          return data.get(key(req))?.clone();
        },
        async put(req, response) {
          data.set(key(req), response.clone());
        },
      };
    },
    async keys() {
      return [...storage.keys()];
    },
    async delete(name) {
      return storage.delete(name);
    },
  };
  vm.runInNewContext(sw, {
    URL,
    Response,
    Headers,
    Promise,
    caches,
    self: {
      location: { origin },
      addEventListener(type, cb) {
        handlers.set(type, cb);
      },
      skipWaiting: async () => {
        skipWaiting++;
      },
      clients: {
        claim: async () => {
          claimed++;
        },
      },
    },
    fetch: async (req, init = {}) => {
      fetches.push({ path: key(req), ...init });
      if (!online) throw new Error("offline");
      return respond(req, init);
    },
  });
  async function lifecycle(name) {
    await new Promise((resolve, reject) => {
      handlers.get(name)({ waitUntil: (p) => p.then(resolve, reject) });
    });
  }
  async function request(path, { document = false, headers = {}, method = "GET" } = {}) {
    let promise;
    handlers.get("fetch")({
      request: {
        url: key(path),
        method,
        mode: document ? "navigate" : "same-origin",
        headers: new Headers(headers),
      },
      respondWith(p) {
        promise = p;
      },
    });
    return promise;
  }
  return {
    storage,
    caches,
    request,
    lifecycle,
    fetches,
    offline() {
      online = false;
    },
    setResponse(fn) {
      respond = fn;
    },
    activated() {
      return [skipWaiting, claimed];
    },
  };
}

test("installation and offline public navigation use credential-free shell only; old app cache purged", async () => {
  const w = worker();
  await (
    await w.caches.open("elcamoso-shell-v90")
  ).put("/account", new Response("prior account data"));
  await (await w.caches.open("unrelated")).put("/account", new Response("unrelated"));
  await w.lifecycle("install");
  await w.lifecycle("activate");
  assert.deepEqual(w.activated(), [1, 1]);
  assert(!w.storage.has("elcamoso-shell-v90"));
  assert(w.storage.has("unrelated"));
  assert(w.fetches.every((i) => i.credentials === "omit" && i.cache === "no-store"));
  assert.equal(await (await w.request("/drive", { document: true })).text(), "private user");
  w.offline();
  assert.equal(await (await w.request("/drive", { document: true })).text(), "anonymous");
  assert.equal((await w.request("/account", { document: true })).type, "error");
  assert.equal((await w.request("/drive?upgrade=SECRET", { document: true })).type, "error");
  assert.equal(
    (await w.request("/drive", { document: true, headers: { authorization: "Bearer SECRET" } }))
      .type,
    "error",
  );
  assert.equal(
    await (await w.request("/sample-packs/recorded/coyote-v2/coyote_v2_4_bank.m4a")).text(),
    "anonymous",
  );
});

test("online SSR navigations and share/token/payment URLs are never stored", async () => {
  const w = worker();
  for (const path of [
    "/",
    "/drive",
    "/sounds",
    "/garage",
    "/account",
    "/pricing",
    "/share/drive/secret",
    "/auth/callback?token=secret",
    "/drive?upgrade=secret",
  ]) {
    assert.equal(await (await w.request(path, { document: true })).text(), "private user");
  }
  assert.equal(w.storage.size, 0);
  assert(w.fetches.every((i) => i.cache === "no-store" && i.credentials === undefined));
  assert.equal(await w.request("/api/sound-assets/delivery?path=private&sig=secret"), undefined);
  assert.equal(await w.request("/sample-packs/recorded/foo.m4a?token=SECRET"), undefined);
  assert.equal(
    await w.request("/assets/test.js", { headers: { authorization: "Bearer SECRET" } }),
    undefined,
  );
  assert.equal(
    await w.request("/sample-packs/recorded/foo.m4a", { headers: { range: "bytes=0-50" } }),
    undefined,
  );
  assert.equal(await w.request("/api/account", { method: "POST" }), undefined);
});

test("private, no-store, varied, redirected and partial responses are not persisted", async () => {
  const w = worker();
  for (const opts of [
    { headers: { "cache-control": "max-age=300, private" } },
    { headers: { "cache-control": "no-store" } },
    { headers: { "cache-control": "no-cache" } },
    { headers: { vary: "Accept, Cookie" } },
    { headers: { vary: "Authorization" } },
    { headers: { vary: "*" } },
    { headers: { "set-cookie": "session=private" } },
    { status: 206 },
    { status: 404 },
  ]) {
    w.setResponse(() => new Response("unsafe", opts));
    const r = await w.request("/assets/test.js");
    assert.equal(await r.text(), "unsafe");
    assert.equal(w.storage.get(currentCache)?.size, 0);
  }
  w.setResponse(() => {
    const response = new Response("login");
    Object.defineProperty(response, "redirected", { value: true });
    return response;
  });
  assert.equal(await (await w.request("/assets/test.js")).text(), "login");
  assert.equal(w.storage.get(currentCache)?.size, 0);
});

test("public assets are cached anonymously and unrelated caches are not consulted", async () => {
  const w = worker();
  await (
    await w.caches.open("unrelated")
  ).put("/assets/test.js", new Response("unsafe prior cache"));
  assert.equal(await (await w.request("/assets/test.js")).text(), "anonymous");
  assert.equal(w.fetches.length, 1);
  assert.equal(w.fetches[0].credentials, "omit");
  w.offline();
  assert.equal(await (await w.request("/assets/test.js")).text(), "anonymous");
});
