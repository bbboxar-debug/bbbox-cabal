// Almacenamiento en memoria que imita a @netlify/blobs para los tests de las funciones.
// Soporta lo que usa el código: get, getWithMetadata (con etag), setJSON (onlyIfNew / onlyIfMatch) y list.

export const stores = new Map();

export function getStore({name}) {
  if (!stores.has(name)) stores.set(name, new Map());
  const map = stores.get(name);
  return {
    async get(key) {
      const entry = map.get(key);
      return entry ? structuredClone(entry.value) : null;
    },
    async getWithMetadata(key) {
      const entry = map.get(key);
      return entry ? {data: structuredClone(entry.value), etag: entry.etag, metadata: {}} : null;
    },
    async setJSON(key, value, options = {}) {
      const entry = map.get(key);
      if (options.onlyIfNew && entry) return {modified: false};
      if (options.onlyIfMatch !== undefined && entry?.etag !== options.onlyIfMatch) return {modified: false};
      map.set(key, {value: structuredClone(value), etag: String((entry ? Number(entry.etag) : 0) + 1)});
      return {modified: true};
    },
    async *list() {
      yield {blobs: [...map.keys()].map(key => ({key}))};
    }
  };
}

/** Escribe un valor directo (sin pasar por el código bajo prueba). */
export const seed = (name, key, value) => getStore({name}).setJSON(key, value);
/** Lee un valor directo. */
export const peek = (name, key) => {
  const entry = stores.get(name)?.get(key);
  return entry ? structuredClone(entry.value) : undefined;
};
