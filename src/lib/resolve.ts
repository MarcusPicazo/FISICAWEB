// Convierte una referencia de la URL (research:/drive:/local:) en algo que el visor puede mostrar.
import { driveFetch, getToken } from './google';
import { getMeta } from './drive';
import { getLocalFile } from './local';
import { fileNameOf, getArticle, pickLang } from './research';
import { kindOf, refString, type FileRef, type ViewerKind } from './types';

export interface ViewFile {
  key: string;          // origen + id, para progreso/favoritos/recientes
  title: string;
  name: string;
  mime: string;
  kind: ViewerKind;
  size?: number;
  thumb?: string;
  webViewLink?: string;
  /** URL pública (artículos): PDF.js la lee por rangos. */
  url?: string;
  /** Contenido descargado (Drive/local). */
  load?: () => Promise<Blob>;
}

export class NeedsLocalFolder extends Error {}

export async function resolveRef(ref: FileRef, lang: string): Promise<ViewFile> {
  const key = refString(ref);
  if (ref.origin === 'research') {
    const a = await getArticle(ref.id);
    const l = ref.lang ?? 'en';
    const url = a?.files[l] || a?.files.en || a?.files.es;
    if (!a || !url) throw new Error('not found');
    return { key, title: `${pickLang(a.title, l)} (${l.toUpperCase()})`, name: fileNameOf(url), mime: 'application/pdf', kind: 'pdf', url, thumb: a.covers?.[l] };
  }
  if (ref.origin === 'drive') {
    await getToken();
    const e = await getMeta(ref.id);
    return {
      key, title: e.name, name: e.name, mime: e.mime, kind: kindOf(e), size: e.size, thumb: e.thumb, webViewLink: e.webViewLink,
      load: () => driveFetch(`/files/${encodeURIComponent(ref.id)}?alt=media&supportsAllDrives=true`).then((r) => r.blob()),
    };
  }
  void lang;
  const f = await getLocalFile(ref.id);
  if (!f) throw new NeedsLocalFolder();
  return { key, title: f.entry.name, name: f.entry.name, mime: f.entry.mime, kind: kindOf(f.entry), size: f.entry.size, load: async () => f.file };
}

/** Descarga con nombre de archivo, desde URL pública o desde los bytes. */
export async function downloadView(v: ViewFile) {
  const a = document.createElement('a');
  a.download = v.name;
  let revoke: string | null = null;
  if (v.url) a.href = v.url;
  else if (v.load) { revoke = a.href = URL.createObjectURL(await v.load()); }
  document.body.appendChild(a); a.click(); a.remove();
  if (revoke) setTimeout(() => URL.revokeObjectURL(revoke!), 10_000);
}
