import test from "node:test";
import assert from "node:assert/strict";
import { createApi, cleanEvent } from "../server/core.mts";
import { fakeStore } from "./fake-store.mjs";

const KEY = "AbCdEfGhIjKlMnOpQrStUv";       // 22 caractères
const OTHER = "ZyXwVuTsRqPoNmLkJiHgFe";
const DAY = "2026-12-03";
const AT = Date.parse("2026-12-03T18:35:00+01:00");

function call(api, method, path, { key = KEY, body } = {}) {
  const headers = {};
  if (key) headers["x-carnet-key"] = key;
  if (body) headers["content-type"] = "application/json";
  return api(new Request("https://carnet.test" + path, { method, headers, body: body ? JSON.stringify(body) : undefined }));
}

test("un carnet non créé répond 404, puis appartient à la première clé", async () => {
  const api = createApi(fakeStore());
  assert.equal((await call(api, "GET", "/api/sync?days=" + DAY)).status, 404);
  assert.equal((await call(api, "POST", "/api/claim")).status, 200);
  assert.equal((await call(api, "POST", "/api/claim")).status, 200, "la même clé peut réclamer deux fois");
  assert.equal((await call(api, "POST", "/api/claim", { key: OTHER })).status, 409);
  assert.equal((await call(api, "GET", "/api/sync?days=" + DAY, { key: OTHER })).status, 403);
  assert.equal((await call(api, "GET", "/api/sync?days=" + DAY, { key: "trop-court" })).status, 401);
  assert.equal((await call(api, "GET", "/api/sync?days=" + DAY, { key: null })).status, 401);
});

test("la clé n'est jamais stockée, seulement son empreinte", async () => {
  const store = fakeStore();
  const api = createApi(store);
  await call(api, "POST", "/api/claim");
  for (const { value } of store.data.values()) assert.ok(!value.includes(KEY));
});

test("noter, relire, modifier, supprimer", async () => {
  const store = fakeStore();
  const api = createApi(store);
  await call(api, "POST", "/api/claim");
  const put = (id, data, day = DAY) => call(api, "PUT", "/api/event", { body: { day, id, data } });
  assert.equal((await put("evenement-1", { t: "tt", at: AT, sides: ["G"], dur: 12 })).status, 200);
  assert.equal((await put("evenement-2", { t: "pipi", at: AT + 60000, q: 2 })).status, 200);

  let res = await (await call(api, "GET", "/api/sync?days=" + DAY + ",2026-12-02")).json();
  assert.equal(res.days[DAY].length, 2);
  assert.deepEqual(res.days["2026-12-02"], []);
  assert.deepEqual(res.days[DAY].find((e) => e.id === "evenement-1"), { id: "evenement-1", t: "tt", at: AT, sides: ["G"], dur: 12 });

  await put("evenement-1", { t: "tt", at: AT, sides: ["G", "D"], ml: 4 });
  res = await (await call(api, "GET", "/api/sync?days=" + DAY)).json();
  assert.deepEqual(res.days[DAY].find((e) => e.id === "evenement-1").sides, ["G", "D"], "la modification est relue malgré le cache");

  assert.equal((await call(api, "DELETE", "/api/event", { body: { day: DAY, id: "evenement-2" } })).status, 200);
  res = await (await call(api, "GET", "/api/sync?days=" + DAY)).json();
  assert.deepEqual(res.days[DAY].map((e) => e.id), ["evenement-1"]);
});

test("une seconde instance (autre téléphone, autre serveur) voit les mêmes données", async () => {
  const store = fakeStore();
  const a = createApi(store), b = createApi(store);
  await call(a, "POST", "/api/claim");
  await call(a, "PUT", "/api/event", { body: { day: DAY, id: "evenement-1", data: { t: "temp", at: AT, v: 36.8 } } });
  const res = await (await call(b, "GET", "/api/sync?days=" + DAY)).json();
  assert.equal(res.days[DAY][0].v, 36.8);
});

test("les écritures mal formées sont refusées", async () => {
  const api = createApi(fakeStore());
  await call(api, "POST", "/api/claim");
  const put = (body) => call(api, "PUT", "/api/event", { body });
  const ok = { t: "pipi", at: AT };
  assert.equal((await put({ day: DAY, id: "court", data: ok })).status, 400);
  assert.equal((await put({ day: "03/12/2026", id: "evenement-1", data: ok })).status, 400);
  assert.equal((await put({ day: "2026-11-20", id: "evenement-1", data: ok })).status, 400, "jour incohérent avec l'heure");
  assert.equal((await put({ day: DAY, id: "evenement-1", data: { t: "temp", at: AT, v: 50 } })).status, 400);
  assert.equal((await put({ day: DAY, id: "evenement-1", data: { t: "tt", at: AT, sides: [] } })).status, 400);
  assert.equal((await put({ day: DAY, id: "evenement-1", data: { t: "biberon", at: AT } })).status, 400);
  assert.equal((await put({ day: DAY, id: "evenement-1", data: { ...ok, note: "x".repeat(5000) } })).status, 400, "corps trop gros");
  assert.equal((await call(api, "PUT", "/api/event", { key: OTHER, body: { day: DAY, id: "evenement-1", data: ok } })).status, 403);
  assert.equal((await call(api, "GET", "/api/autre")).status, 404);
});

test("cleanEvent ne garde que les champs attendus", () => {
  assert.deepEqual(cleanEvent({ t: "caca", at: AT, q: 3, c: "vert", pirate: "<script>" }), { t: "caca", at: AT, q: 3, c: "vert" });
  assert.deepEqual(cleanEvent({ t: "tt", at: AT, sides: ["D", "D", "X", "G"] }), { t: "tt", at: AT, sides: ["D", "G"] });
  assert.equal(cleanEvent({ t: "caca", at: AT, c: "rose" }), null);
  assert.equal(cleanEvent(null), null);
});

test("le manifeste rouvre le carnet avec sa clé", async () => {
  const api = createApi(fakeStore());
  const res = await call(api, "GET", "/api/manifest?k=" + KEY, { key: null });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).start_url, "/?k=" + KEY);
  const bad = await (await call(api, "GET", '/api/manifest?k="><script>', { key: null })).json();
  assert.equal(bad.start_url, "/");
});

test("le magasin est rouvert à chaque requête, car le jeton Netlify Blobs expire", async () => {
  const base = fakeStore();
  let valid = null;
  // Comme sur Netlify : un magasin ouvert pour une requête cesse de fonctionner une fois son jeton expiré.
  const open = () => {
    const mine = {};
    valid = mine;
    const guard = (fn) => async (...args) => {
      if (valid !== mine) throw new Error("Failed to decode token: Token expired");
      return fn(...args);
    };
    return { get: guard(base.get), set: guard(base.set), setJSON: guard(base.setJSON), delete: guard(base.delete), list: guard(base.list) };
  };
  const api = createApi(open);
  assert.equal((await call(api, "POST", "/api/claim")).status, 200);
  valid = null; // le jeton de la requête précédente a expiré
  assert.equal((await call(api, "PUT", "/api/event", { body: { day: DAY, id: "evenement-1", data: { t: "pipi", at: AT } } })).status, 200);
  valid = null;
  const res = await call(api, "GET", "/api/sync?days=" + DAY);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).days[DAY].length, 1);
});
