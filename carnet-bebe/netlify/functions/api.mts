import type { Config, Context } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { createApi, type BlobStore } from "../../server/core.mts";

// getStore est appelé à CHAQUE requête, jamais gardé : Netlify fournit le jeton d'accès aux Blobs
// requête par requête, et un magasin conservé finit par répondre « Token expired ».
// Lecture « strong » : une tétée notée sur un téléphone est visible tout de suite sur l'autre
// (par défaut, Netlify Blobs peut mettre jusqu'à une minute à propager une modification).
const api = createApi(() => getStore({ name: "carnet-bebe", consistency: "strong" }) as unknown as BlobStore);

export default async (req: Request, _context: Context) => api(req);

export const config: Config = {
  path: "/api/*",
};
