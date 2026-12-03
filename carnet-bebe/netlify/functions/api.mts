import type { Config, Context } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { createApi, type BlobStore } from "../../server/core.mts";

// Lecture « strong » : une tétée notée sur un téléphone est visible tout de suite sur l'autre
// (par défaut, Netlify Blobs peut mettre jusqu'à une minute à propager une modification).
let api: ((req: Request) => Promise<Response>) | undefined;

export default async (req: Request, _context: Context) => {
  api ??= createApi(getStore({ name: "carnet-bebe", consistency: "strong" }) as unknown as BlobStore);
  return api(req);
};

export const config: Config = {
  path: "/api/*",
};
