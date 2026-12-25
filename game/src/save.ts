// Saved cities live in the browser's IndexedDB; a compact text form carries them between machines.
import type { MapId } from './sim/map';

export interface Slot { id: string; name: string; map: MapId; pop: number; day: number; /** Calendar of the city; older saves have only `day`. */ clock?: number; at: number; json: string }
const memory = new Map<string, Slot>();   // used when the browser refuses storage
let db: Promise<IDBDatabase | null> | null = null;
const open = () => db ??= new Promise(done => { try { const r = indexedDB.open('buildcontrol', 1); r.onupgradeneeded = () => r.result.createObjectStore('saves', { keyPath: 'id' }); r.onsuccess = () => done(r.result); r.onerror = r.onblocked = () => done(null); } catch { done(null); } });
const run = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> => { const d = await open(); if (!d) return null; return new Promise((ok, no) => { const r = fn(d.transaction('saves', mode).objectStore('saves')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); };

export const saves = {
  /** False when the city is kept only until the page closes. */
  async put(s: Slot): Promise<boolean> { memory.set(s.id, s); try { return (await run('readwrite', q => q.put(s))) !== null; } catch { return false; } },
  async get(id: string): Promise<Slot | undefined> { try { return (await run('readonly', q => q.get(id) as IDBRequest<Slot>)) ?? memory.get(id); } catch { return memory.get(id); } },
  async list(): Promise<Slot[]> { let L: Slot[] | null = null; try { L = await run('readonly', q => q.getAll() as IDBRequest<Slot[]>); } catch { /* fall back to memory */ } return (L ?? [...memory.values()]).sort((a, b) => b.at - a.at); },
  async drop(id: string) { memory.delete(id); try { await run('readwrite', q => q.delete(id)); } catch { /* nothing stored */ } },
};

const HEAD = 'BC1:';
export async function pack(json: string): Promise<string> { const b = new Uint8Array(await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return HEAD + btoa(s); }
export async function unpack(text: string): Promise<string> { const t = text.trim(); if (!t.startsWith(HEAD)) return t; const s = atob(t.slice(HEAD.length)), b = Uint8Array.from(s, c => c.charCodeAt(0)); return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text(); }
