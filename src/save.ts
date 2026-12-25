/** Saved data. Every game on the site shares one storage, so keys carry the game's name. */
const key = (name: string) => `tidemark.${name}`;

export function load<T>(name: string, fallback: T): T {
  try { const text = localStorage.getItem(key(name)); return text ? (JSON.parse(text) as T) : fallback; } catch { return fallback; }
}
export function save(name: string, value: unknown) {
  try { localStorage.setItem(key(name), JSON.stringify(value)); } catch { /* private window or full disk: play on without saving */ }
}

/** A game left half way: which tide is next, and the whole beach as height, moisture, packing and water for each cell. */
export interface Run { version: 1; cells: number; tide: number; pail: number; dug: number; land: Float32Array }

// Beaches are megabytes, so they go in a database of their own.
let opening: Promise<IDBDatabase> | null = null;
const base = () => opening ??= new Promise((done, fail) => { const r = indexedDB.open("tidemark", 1); r.onupgradeneeded = () => r.result.createObjectStore("runs"); r.onsuccess = () => done(r.result); r.onerror = () => fail(r.error); });
async function ask<T>(mode: IDBTransactionMode, what: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  // a database that never answers, as some private windows have, must not keep the game from opening
  const late = new Promise<never>((_, fail) => setTimeout(() => fail(new Error("no answer")), 4000));
  late.catch(() => {});
  try { const store = (await Promise.race([base(), late])).transaction("runs", mode).objectStore("runs"); return await Promise.race([late, new Promise<T>((done, fail) => { const r = what(store); r.onsuccess = () => done(r.result); r.onerror = () => fail(r.error); })]); } catch { return undefined; }
}
export async function loadRun(beach: string, cells: number): Promise<Run | null> {
  const run = await ask<Run>("readonly", (s) => s.get(beach));
  return run?.version === 1 && run.cells === cells && run.land?.length === cells * 4 && Number.isInteger(run.tide) && run.tide >= 0 && Number.isFinite(run.pail) && Number.isFinite(run.dug) ? run : null;
}
export const saveRun = (beach: string, run: Run) => ask("readwrite", (s) => s.put(run, beach));
export const dropRun = (beach: string) => ask("readwrite", (s) => s.delete(beach));
