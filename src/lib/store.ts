// Datos del usuario guardados solo en este navegador (localStorage). Todo con try/catch:
// en modo privado o con el almacenamiento lleno simplemente no se guarda.
export function readJSON<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
}
export function writeJSON(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* sin espacio o bloqueado */ }
  try { window.dispatchEvent(new CustomEvent('store', { detail: key })); } catch { /* */ }
}
export function readStr(key: string): string | null { try { return localStorage.getItem(key); } catch { return null; } }
export function writeStr(key: string, v: string | null) {
  try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, v); } catch { /* */ }
}

/** Instantánea mínima para listar favoritos y recientes sin volver a pedir nada. */
export interface Saved { key: string; name: string; mime: string; size?: number; modified?: string; thumb?: string; at: number }

const FAV = 'lib.favorites', REC = 'lib.recents', PROG = 'lib.progress';

/** Solo referencias que la app sabe abrir (research:/local:); descarta las de orígenes antiguos. */
const valid = (list: Saved[]) => list.filter((s) => /^(research|local):./.test(s.key));
export const getFavorites = () => valid(readJSON<Saved[]>(FAV, []));
export const isFavorite = (key: string) => getFavorites().some((f) => f.key === key);
export function toggleFavorite(s: Omit<Saved, 'at'>) {
  const list = getFavorites();
  writeJSON(FAV, list.some((f) => f.key === s.key) ? list.filter((f) => f.key !== s.key) : [{ ...s, at: Date.now() }, ...list]);
}

export const getRecents = () => valid(readJSON<Saved[]>(REC, []));
export function pushRecent(s: Omit<Saved, 'at'>) {
  writeJSON(REC, [{ ...s, at: Date.now() }, ...getRecents().filter((r) => r.key !== s.key)].slice(0, 50));
}

export function loadProgress(key: string): number | null {
  const v = readJSON<Record<string, number>>(PROG, {})[key];
  return v > 0 ? v : null;
}
export function saveProgress(key: string, page: number) {
  const all = readJSON<Record<string, number>>(PROG, {});
  all[key] = page;
  writeJSON(PROG, all);
}
