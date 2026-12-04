// Carpeta de la computadora: se lee en el navegador con la File System Access API
// (showDirectoryPicker) o, si no existe (Safari, iPhone), con un <input type="file">.
// Nada se sube: los archivos se leen solo cuando se abren.
import type { Provider } from './provider';
import type { Entry, FolderNode } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */
export const ROOT = '/';
interface LocalFile { entry: Entry; get: () => Promise<File> }
interface Index { name: string; folders: FolderNode[]; files: LocalFile[] }

let index: Index | null = null;
const listeners = new Set<() => void>();
export const getLocalIndex = () => index;
export const onLocalChange = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
function setIndex(i: Index) { index = i; listeners.forEach((l) => l()); }

export const supportsDirectoryPicker = () => typeof (window as any).showDirectoryPicker === 'function';

const MIME: Record<string, string> = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
  avif: 'image/avif', bmp: 'image/bmp', txt: 'text/plain', md: 'text/markdown', markdown: 'text/markdown', zip: 'application/zip',
  epub: 'application/epub+zip', djvu: 'image/vnd.djvu', tex: 'text/x-tex', bib: 'text/x-bibtex',
};
const mimeOf = (name: string, type?: string) => type || MIME[name.split('.').pop()?.toLowerCase() || ''] || 'application/octet-stream';
const parentOf = (path: string) => { const i = path.lastIndexOf('/'); return i < 0 ? ROOT : path.slice(0, i); };
const skip = (name: string) => name.startsWith('.') || name === 'node_modules';

export async function openDirectory(): Promise<boolean> {
  let dir: any;
  try { dir = await (window as any).showDirectoryPicker({ mode: 'read' }); } catch { return false; }
  const folders: FolderNode[] = []; const files: LocalFile[] = [];
  const walk = async (h: any, path: string) => {
    for await (const [name, child] of h.entries()) {
      if (skip(name) || files.length > 50000) continue;
      const p = path ? `${path}/${name}` : name;
      if (child.kind === 'directory') {
        folders.push({ id: p, name, parentId: path ? path : null });
        await walk(child, p);
      } else {
        const file: File = await child.getFile();
        files.push({
          entry: { origin: 'local', id: p, name, mime: mimeOf(name, file.type), isFolder: false, size: file.size, modified: new Date(file.lastModified).toISOString(), parentId: path || ROOT },
          get: () => child.getFile(),
        });
      }
    }
  };
  await walk(dir, '');
  setIndex({ name: dir.name, folders, files });
  return true;
}

/** Alternativa sin File System Access API: lista de archivos de un <input type="file" (webkitdirectory)>. */
export function openFileList(list: FileList) {
  const folders = new Map<string, FolderNode>(); const files: LocalFile[] = [];
  let rootName = '';
  for (const f of Array.from(list)) {
    const rel = (f as any).webkitRelativePath || f.name;
    const parts = rel.split('/');
    if (parts.length > 1) { rootName ||= parts[0]; parts.shift(); }
    if (parts.some(skip)) continue;
    const path = parts.join('/');
    for (let i = 1; i < parts.length; i++) {
      const id = parts.slice(0, i).join('/');
      if (!folders.has(id)) folders.set(id, { id, name: parts[i - 1], parentId: i > 1 ? parts.slice(0, i - 1).join('/') : null });
    }
    files.push({
      entry: { origin: 'local', id: path, name: f.name, mime: mimeOf(f.name, f.type), isFolder: false, size: f.size, modified: new Date(f.lastModified).toISOString(), parentId: parentOf(path) },
      get: async () => f,
    });
  }
  setIndex({ name: rootName || 'Archivos', folders: [...folders.values()], files });
}

export async function getLocalFile(path: string): Promise<{ entry: Entry; file: File } | null> {
  const f = index?.files.find((x) => x.entry.id === path);
  return f ? { entry: f.entry, file: await f.get() } : null;
}

export function localProvider(): Provider | null {
  const i = index; if (!i) return null;
  return {
    origin: 'local', rootId: ROOT, rootName: i.name,
    loadTree: async () => i.folders,
    async list(folderId) {
      const sub: Entry[] = i.folders.filter((f) => (f.parentId ?? ROOT) === folderId)
        .map((f) => ({ origin: 'local', id: f.id, name: f.name, mime: 'inode/directory', isFolder: true, parentId: folderId }));
      return { items: [...sub, ...i.files.filter((f) => f.entry.parentId === folderId).map((f) => f.entry)] };
    },
    async search(q, folderIds) {
      const set = new Set(folderIds); const s = q.toLowerCase();
      const dirs: Entry[] = i.folders.filter((f) => set.has(f.parentId ?? ROOT) && f.name.toLowerCase().includes(s))
        .map((f) => ({ origin: 'local', id: f.id, name: f.name, mime: 'inode/directory', isFolder: true, parentId: f.parentId ?? ROOT }));
      return [...dirs, ...i.files.filter((f) => set.has(f.entry.parentId!) && f.entry.name.toLowerCase().includes(s)).map((f) => f.entry)];
    },
  };
}
