// Logique du carnet, indépendante de Netlify : elle reçoit un « magasin » (Netlify Blobs en production,
// une simple Map dans les tests) et répond aux requêtes /api/*.
//
// Stockage : un objet par événement, à la clé e/<jour>/<id>. Rien n'est jamais lu-modifié-réécrit :
// deux téléphones qui notent en même temps écrivent deux clés différentes et ne peuvent pas s'écraser.
// Le carnet appartient à la première clé secrète qui le réclame (meta/owner garde son empreinte, jamais la clé).

import { createHash, timingSafeEqual } from "node:crypto";

export interface BlobStore {
  get(key: string, opts?: { type?: "json" | "text" }): Promise<any>;
  set(key: string, value: string, opts?: { onlyIfNew?: boolean }): Promise<{ modified: boolean }>;
  setJSON(key: string, value: unknown): Promise<unknown>;
  delete(key: string): Promise<void>;
  list(opts: { prefix: string }): Promise<{ blobs: { key: string; etag: string }[] }>;
}

export const KEY_RE = /^[A-Za-z0-9_-]{22,64}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const ID_RE = /^[A-Za-z0-9_-]{8,40}$/;
const OWNER = "meta/owner";
const TYPES = new Set(["tt", "pipi", "caca", "temp"]);
const COLORS = new Set(["noir", "vert", "marron", "jaune"]);
const MAX_BODY = 4096;
const MAX_PER_DAY = 400;

const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

/** Ne garde d'un événement que les champs attendus ; null s'il n'a pas la bonne forme. */
export function cleanEvent(d: any): Record<string, unknown> | null {
  if (!d || typeof d !== "object" || !TYPES.has(d.t) || !isNum(d.at) || d.at < 0) return null;
  const e: Record<string, unknown> = { t: d.t, at: Math.round(d.at) };
  if (d.t === "tt") {
    const sides: string[] = [];
    if (Array.isArray(d.sides)) for (const s of d.sides) if ((s === "G" || s === "D") && !sides.includes(s)) sides.push(s);
    e.sides = sides;
    if (d.dur != null) {
      if (!isNum(d.dur) || d.dur < 1 || d.dur > 240) return null;
      e.dur = Math.round(d.dur);
    }
    if (d.ml != null) {
      if (!isNum(d.ml) || d.ml <= 0 || d.ml > 500) return null;
      e.ml = Math.round(d.ml * 10) / 10;
    }
    if (!sides.length && !e.ml) return null;
  } else if (d.t === "temp") {
    if (!isNum(d.v) || d.v < 30 || d.v > 43) return null;
    e.v = Math.round(d.v * 10) / 10;
  } else {
    if (d.q != null) {
      if (d.q !== 1 && d.q !== 2 && d.q !== 3) return null;
      e.q = d.q;
    }
    if (d.t === "caca" && d.c != null) {
      if (!COLORS.has(d.c)) return null;
      e.c = d.c;
    }
  }
  return e;
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
function same(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}
async function readBody(req: Request): Promise<any> {
  const text = await req.text();
  if (text.length > MAX_BODY) return null;
  try { return JSON.parse(text); } catch { return null; }
}
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

// « open » rouvre le magasin à chaque requête : sur Netlify, le jeton d'accès aux Blobs est fourni
// requête par requête et expire. Un magasin gardé d'une requête à l'autre finit par répondre
// « Token expired » et tout le carnet tombe en erreur 500. Seuls l'empreinte et le cache sont gardés.
export function createApi(source: BlobStore | (() => BlobStore)) {
  const open = typeof source === "function" ? source : () => source;
  // L'empreinte du propriétaire ne change jamais une fois posée : on la garde tant que l'instance vit.
  let owner: string | null = null;
  // Événements déjà lus, validés par leur etag : une synchro sans nouveauté ne coûte qu'un « list » par jour.
  const cache = new Map<string, { etag: string; data: Record<string, unknown> | null }>();

  async function auth(store: BlobStore, req: Request): Promise<number> {
    const key = req.headers.get("x-carnet-key") || "";
    if (!KEY_RE.test(key)) return 401;
    if (!owner) owner = (await store.get(OWNER, { type: "text" })) || null;
    if (!owner) return 404;
    return same(owner, sha(key)) ? 200 : 403;
  }

  async function claim(store: BlobStore, req: Request) {
    const key = req.headers.get("x-carnet-key") || "";
    if (!KEY_RE.test(key)) return json({ error: "bad_key" }, 401);
    const kid = sha(key);
    const res = await store.set(OWNER, kid, { onlyIfNew: true });
    if (res.modified) {
      owner = kid;
      return json({ ok: true, created: true });
    }
    owner = (await store.get(OWNER, { type: "text" })) || null;
    if (owner && same(owner, kid)) return json({ ok: true, created: false });
    return json({ error: "already_claimed" }, 409);
  }

  async function readDay(store: BlobStore, day: string) {
    const prefix = "e/" + day + "/";
    const { blobs } = await store.list({ prefix });
    const items = blobs.slice(0, MAX_PER_DAY);
    const rows = await mapLimit(items, 12, async (b) => {
      const hit = cache.get(b.key);
      let data = hit && b.etag && hit.etag === b.etag ? hit.data : undefined;
      if (data === undefined) {
        data = cleanEvent(await store.get(b.key, { type: "json" }));
        if (b.etag) cache.set(b.key, { etag: b.etag, data });
      }
      return data ? { id: b.key.slice(prefix.length), ...data } : null;
    });
    if (cache.size > 5000) cache.clear();
    return rows.filter(Boolean);
  }

  async function sync(store: BlobStore, url: URL) {
    const days = [...new Set((url.searchParams.get("days") || "").split(","))].filter((d) => DAY_RE.test(d)).slice(0, 4);
    if (!days.length) return json({ error: "bad_days" }, 400);
    const out: Record<string, unknown> = {};
    await Promise.all(days.map(async (day) => { out[day] = await readDay(store, day); }));
    return json({ days: out, t: Date.now() });
  }

  async function putEvent(store: BlobStore, req: Request) {
    const body = await readBody(req);
    const data = body && cleanEvent(body.data);
    if (!body || !data || !DAY_RE.test(body.day) || !ID_RE.test(body.id)) return json({ error: "bad_event" }, 400);
    // Le jour est celui du téléphone (heure locale) : on vérifie seulement qu'il colle à l'heure, à un fuseau près.
    if (Math.abs((data.at as number) - Date.parse(body.day + "T12:00:00Z")) > 40 * 3600 * 1000) return json({ error: "bad_day" }, 400);
    const key = "e/" + body.day + "/" + body.id;
    await store.setJSON(key, data);
    cache.delete(key);
    return json({ ok: true });
  }

  async function deleteEvent(store: BlobStore, req: Request) {
    const body = await readBody(req);
    if (!body || !DAY_RE.test(body.day) || !ID_RE.test(body.id)) return json({ error: "bad_event" }, 400);
    const key = "e/" + body.day + "/" + body.id;
    await store.delete(key);
    cache.delete(key);
    return json({ ok: true });
  }

  /** Manifeste d'installation : l'icône d'écran d'accueil rouvre le carnet avec sa clé. */
  function manifest(url: URL) {
    const k = url.searchParams.get("k") || "";
    const start = KEY_RE.test(k) ? "/?k=" + k : "/";
    const body = {
      name: "Carnet de bébé",
      short_name: "Carnet bébé",
      lang: "fr",
      start_url: start,
      scope: "/",
      display: "standalone",
      background_color: "#F1F4F9",
      theme_color: "#B92A56",
      icons: [
        { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    };
    return new Response(JSON.stringify(body), {
      headers: { "content-type": "application/manifest+json; charset=utf-8", "cache-control": "no-store" },
    });
  }

  return async function handle(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const route = req.method + " " + url.pathname.replace(/\/+$/, "");
    try {
      if (route === "GET /api/manifest") return manifest(url);
      const store = open();
      if (route === "POST /api/claim") return await claim(store, req);
      if (route !== "GET /api/sync" && route !== "PUT /api/event" && route !== "DELETE /api/event") return json({ error: "not_found" }, 404);
      const status = await auth(store, req);
      if (status === 404) return json({ error: "unclaimed" }, 404);
      if (status !== 200) return json({ error: "forbidden" }, status);
      if (route === "GET /api/sync") return await sync(store, url);
      if (route === "PUT /api/event") return await putEvent(store, req);
      return await deleteEvent(store, req);
    } catch (err) {
      console.error("carnet", route, err);
      return json({ error: "server" }, 500);
    }
  };
}
