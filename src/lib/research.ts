import type { Localized } from './types';

export interface Article {
  id: string;
  type?: string;
  version?: string;
  date?: string;
  pages?: { en?: number; es?: number };
  figures?: number;
  references?: number;
  doi?: string;
  title: Localized;
  summary: Localized;
  keywords?: string[] | Localized;
  files: { en?: string; es?: string };
  covers?: { en?: string; es?: string };
  source?: string;
}
export interface ResearchIndex { author?: string; updated?: string; articles: Article[] }

/** "assets/research/x/y.pdf" → "/research/x/y.pdf" (también acepta rutas ya correctas). */
export function toPublicPath(p?: string): string | undefined {
  if (!p) return undefined;
  if (/^https?:\/\//.test(p)) return p;
  const clean = p.replace(/^\.?\/+/, '').replace(/^assets\/research\//, 'research/').replace(/^public\//, '');
  return '/' + (clean.startsWith('research/') ? clean : `research/${clean}`);
}

let cache: Promise<ResearchIndex> | null = null;
export function loadResearch(): Promise<ResearchIndex> {
  if (!cache) {
    cache = fetch('/research/research.json', { cache: 'no-cache' })
      .then((r) => { if (!r.ok) throw new Error(`research.json: ${r.status}`); return r.json(); })
      .then((j: ResearchIndex) => ({
        ...j,
        articles: (j.articles || []).map((a) => ({
          ...a,
          files: { en: toPublicPath(a.files?.en), es: toPublicPath(a.files?.es) },
          covers: { en: toPublicPath(a.covers?.en), es: toPublicPath(a.covers?.es) },
          source: toPublicPath(a.source),
        })),
      }));
    cache.catch(() => { cache = null; });
  }
  return cache;
}

export async function getArticle(id: string) {
  return (await loadResearch()).articles.find((a) => a.id === id) ?? null;
}

export function pickLang(l: Localized | undefined, lang: string): string {
  if (!l) return '';
  return (l as Record<string, string | undefined>)[lang] || l.en || l.es || Object.values(l)[0] || '';
}
export const fileNameOf = (path?: string) => (path ? decodeURIComponent(path.split('/').pop() || '') : '');

// ---------- BibTeX ----------
export interface BibEntry { key: string; text: string }
let bibCache: Promise<BibEntry[]> | null = null;
export function parseBib(src: string): BibEntry[] {
  const out: BibEntry[] = [];
  const re = /@\w+\s*\{\s*([^,\s]+)\s*,/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    // Encuentra la llave de cierre equilibrada
    let depth = 0, i = src.indexOf('{', m.index);
    for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}' && --depth === 0) break; }
    out.push({ key: m[1], text: src.slice(m.index, i + 1).trim() });
    re.lastIndex = i + 1;
  }
  return out;
}
export function loadBib(): Promise<BibEntry[]> {
  if (!bibCache) {
    bibCache = fetch('/research/citations.bib').then((r) => (r.ok ? r.text() : '')).then(parseBib);
    bibCache.catch(() => { bibCache = null; });
  }
  return bibCache;
}
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/** Busca la entrada BibTeX de un artículo: por DOI, por clave parecida al id o por título. */
export function findBib(entries: BibEntry[], a: Article): BibEntry | undefined {
  if (a.doi) { const d = entries.find((e) => e.text.toLowerCase().includes(a.doi!.toLowerCase())); if (d) return d; }
  const id = norm(a.id);
  const k = entries.find((e) => norm(e.key).includes(id) || id.includes(norm(e.key)));
  if (k) return k;
  const words = a.id.split('-').map(norm).filter((w) => w.length > 2);
  const w = entries.find((e) => words.every((x) => norm(e.key).includes(x)));
  if (w) return w;
  return entries.find((e) => Object.values(a.title).some((t) => t && norm(e.text).includes(norm(t))));
}
