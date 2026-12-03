// Magasin en mémoire, avec la même forme que le sous-ensemble de Netlify Blobs utilisé par server/core.mts.
export function fakeStore() {
  const data = new Map();
  let rev = 0;
  const put = (key, value) => data.set(key, { value, etag: '"' + ++rev + '"' });
  return {
    data,
    async get(key, opts) {
      const hit = data.get(key);
      if (!hit) return null;
      return opts && opts.type === "json" ? JSON.parse(hit.value) : hit.value;
    },
    async set(key, value, opts) {
      if (opts && opts.onlyIfNew && data.has(key)) return { modified: false };
      put(key, String(value));
      return { modified: true };
    },
    async setJSON(key, value) {
      put(key, JSON.stringify(value));
      return { modified: true };
    },
    async delete(key) {
      data.delete(key);
    },
    async list({ prefix }) {
      const blobs = [];
      for (const [key, hit] of data) if (key.startsWith(prefix)) blobs.push({ key, etag: hit.etag });
      return { blobs };
    },
  };
}
