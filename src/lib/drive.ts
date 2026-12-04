import { driveJSON } from './google';
import type { Provider } from './provider';
import type { Entry, FolderNode } from './types';

const FOLDER = 'application/vnd.google-apps.folder';
const SHORTCUT = 'application/vnd.google-apps.shortcut';
const FIELDS = 'id,name,mimeType,size,modifiedTime,thumbnailLink,webViewLink,parents,shortcutDetails';
const ALL = 'supportsAllDrives=true&includeItemsFromAllDrives=true';

interface DFile {
  id: string; name: string; mimeType: string; size?: string; modifiedTime?: string; thumbnailLink?: string; webViewLink?: string;
  parents?: string[]; shortcutDetails?: { targetId: string; targetMimeType: string };
}

/** Escapa un texto para la sintaxis de consultas de Drive (q=...). */
export const qEscape = (s: string) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

export function toEntry(f: DFile, parentId?: string): Entry {
  const sc = f.mimeType === SHORTCUT ? f.shortcutDetails : undefined;
  const mime = sc ? sc.targetMimeType : f.mimeType;
  return {
    origin: 'drive',
    id: sc ? sc.targetId : f.id,
    name: f.name,
    mime,
    isFolder: mime === FOLDER,
    size: f.size ? Number(f.size) : undefined,
    modified: f.modifiedTime,
    thumb: f.thumbnailLink,
    webViewLink: f.webViewLink || (mime === FOLDER ? `https://drive.google.com/drive/folders/${sc ? sc.targetId : f.id}` : `https://drive.google.com/file/d/${sc ? sc.targetId : f.id}/view`),
    parentId: parentId ?? f.parents?.[0],
  };
}

export async function getMeta(id: string): Promise<Entry> {
  return toEntry(await driveJSON<DFile>(`/files/${encodeURIComponent(id)}?fields=${FIELDS}&supportsAllDrives=true`));
}

async function query(q: string, pageToken?: string, orderBy = 'folder,name_natural') {
  const p = new URLSearchParams({ q, fields: `nextPageToken,files(${FIELDS})`, pageSize: '200', orderBy });
  if (pageToken) p.set('pageToken', pageToken);
  return driveJSON<{ files: DFile[]; nextPageToken?: string }>(`/files?${p}&${ALL}`);
}
async function queryAll(q: string, max = 5000) {
  const out: DFile[] = []; let tk: string | undefined;
  do { const r = await query(q, tk); out.push(...r.files); tk = r.nextPageToken; } while (tk && out.length < max);
  return out;
}
const inParents = (ids: string[]) => '(' + ids.map((id) => `'${qEscape(id)}' in parents`).join(' or ') + ')';
const chunks = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

export async function driveProvider(rootId: string): Promise<Provider> {
  const root = await driveJSON<DFile>(`/files/${encodeURIComponent(rootId)}?fields=id,name,webViewLink&supportsAllDrives=true`);
  return {
    origin: 'drive',
    rootId,
    rootName: root.name,
    rootLink: root.webViewLink || `https://drive.google.com/drive/folders/${rootId}`,
    async loadTree() {
      // Recorrido por niveles: una consulta por cada 40 carpetas padre.
      const nodes: FolderNode[] = []; const seen = new Set([rootId]);
      let frontier = [rootId];
      while (frontier.length && nodes.length < 5000) {
        const next: string[] = [];
        for (const ch of chunks(frontier, 40)) {
          const found = await queryAll(`trashed=false and (mimeType='${FOLDER}' or mimeType='${SHORTCUT}') and ${inParents(ch)}`);
          for (const f of found) {
            const e = toEntry(f);
            if (!e.isFolder || seen.has(e.id)) continue;
            seen.add(e.id);
            const parentId = f.parents?.find((p) => ch.includes(p)) ?? ch[0];
            nodes.push({ id: e.id, name: e.name, parentId: parentId === rootId ? null : parentId, webViewLink: e.webViewLink });
            next.push(e.id);
          }
        }
        frontier = next;
      }
      return nodes;
    },
    async list(folderId, pageToken) {
      const r = await query(`'${qEscape(folderId)}' in parents and trashed=false`, pageToken);
      return { items: r.files.map((f) => toEntry(f, folderId)), next: r.nextPageToken };
    },
    async search(q, folderIds) {
      const out: Entry[] = [];
      for (const ch of chunks(folderIds, 40)) {
        const found = await queryAll(`name contains '${qEscape(q)}' and trashed=false and ${inParents(ch)}`, 1000);
        out.push(...found.map((f) => toEntry(f, f.parents?.find((p) => ch.includes(p)))));
      }
      return out;
    },
  };
}
