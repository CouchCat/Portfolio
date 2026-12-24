// Key/value settings in localStorage, uploaded photos in IndexedDB. Both only hold this demo's data.
const PREFIX = "demo-newtab.";

export async function load(key, fallback) {
  const raw = localStorage.getItem(PREFIX + key);
  return raw == null ? fallback : JSON.parse(raw);
}

export function save(key, value) {
  localStorage.setItem(PREFIX + key, JSON.stringify(value));
}

const timers = {};
export function saveSoon(key, value, ms = 400) {
  clearTimeout(timers[key]);
  timers[key] = setTimeout(() => save(key, value), ms);
}

// IndexedDB: one object store "blobs" keyed by string.
let dbp;
function db() {
  dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open("demo-newtab", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("blobs");
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const req = fn(d.transaction("blobs", mode).objectStore("blobs"));
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}
export const blobGet = k => tx("readonly", s => s.get(k));
export const blobPut = (k, v) => tx("readwrite", s => s.put(v, k));
export const blobDel = k => tx("readwrite", s => s.delete(k));
