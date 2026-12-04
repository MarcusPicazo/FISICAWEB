export type Origin = 'research' | 'drive' | 'local';
export type Lang4 = 'en' | 'es' | 'it' | 'ca';
export type Localized = Partial<Record<Lang4, string>>;

/** Entrada de la biblioteca (archivo o carpeta) de Drive o de una carpeta local. */
export interface Entry {
  origin: 'drive' | 'local';
  id: string;
  name: string;
  mime: string;
  isFolder: boolean;
  size?: number;
  modified?: string;
  thumb?: string;
  webViewLink?: string;
  parentId?: string;
}

export interface FolderNode { id: string; name: string; parentId: string | null; webViewLink?: string }

export type ViewerKind = 'pdf' | 'image' | 'text' | 'markdown' | 'other';
export function kindOf(f: { mime: string; name: string }): ViewerKind {
  const n = f.name.toLowerCase();
  if (f.mime === 'application/pdf' || n.endsWith('.pdf')) return 'pdf';
  if (f.mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/.test(n)) return 'image';
  if (n.endsWith('.md') || n.endsWith('.markdown') || f.mime === 'text/markdown') return 'markdown';
  if (n.endsWith('.txt') || f.mime === 'text/plain') return 'text';
  return 'other';
}

export function formatSize(bytes?: number): string {
  if (!bytes) return '—';
  const u = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(u.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** i).toFixed(i ? 1 : 0)} ${u[i]}`;
}

/** Referencia serializable en la URL: research:<id>:<lang> · drive:<fileId> · local:<ruta> */
export interface FileRef { origin: Origin; id: string; lang?: 'en' | 'es' }
export function parseRef(s: string | null): FileRef | null {
  if (!s) return null;
  const i = s.indexOf(':');
  if (i < 0) return null;
  const origin = s.slice(0, i) as Origin, rest = s.slice(i + 1);
  if (!rest) return null;
  if (origin === 'research') {
    const [id, lang] = rest.split(':');
    return { origin, id, lang: lang === 'es' ? 'es' : 'en' };
  }
  if (origin === 'drive' || origin === 'local') return { origin, id: rest };
  return null;
}
export function refString(r: FileRef): string {
  return r.origin === 'research' ? `research:${r.id}:${r.lang ?? 'en'}` : `${r.origin}:${r.id}`;
}
export const entryRef = (e: Entry): string => `${e.origin}:${e.id}`;
