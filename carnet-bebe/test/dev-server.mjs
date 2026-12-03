// Serveur d'essai local : sert public/ et branche /api/* sur la même logique qu'en production,
// avec un magasin en mémoire (les données disparaissent à l'arrêt). Lancer : npm run dev
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { createApi } from "../server/core.mts";
import { fakeStore } from "./fake-store.mjs";

const root = join(fileURLToPath(new URL("..", import.meta.url)), "public");
const api = createApi(fakeStore());
const TYPES = { ".html": "text/html; charset=utf-8", ".png": "image/png" };
const port = Number(process.env.PORT || 8788);

createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost:" + port);
  if (url.pathname.startsWith("/api/")) {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const headers = {};
    for (const name of ["x-carnet-key", "content-type"]) if (req.headers[name]) headers[name] = req.headers[name];
    const out = await api(new Request(url, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined }));
    res.writeHead(out.status, Object.fromEntries(out.headers));
    res.end(Buffer.from(await out.arrayBuffer()));
    return;
  }
  const path = url.pathname === "/" ? "/index.html" : normalize(url.pathname);
  try {
    const file = await readFile(join(root, path));
    res.writeHead(200, { "content-type": TYPES[extname(path)] || "application/octet-stream" });
    res.end(file);
  } catch {
    res.writeHead(404);
    res.end("introuvable");
  }
}).listen(port, () => console.log("Carnet de bébé (essai local) : http://localhost:" + port));
