// Carpeta del dispositivo: se lee en el navegador con la File System Access API
// (showDirectoryPicker) o, si no existe (Safari, iPhone), con un <input type="file" multiple>.
// Nada se sube: los archivos se leen solo cuando se abren. El "handle" de la carpeta se guarda
// en IndexedDB para volver a abrirla con un clic (el navegador vuelve a pedir permiso).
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
function setIndex(i: Index | null) { index = i; listeners.forEach((l) => l()); }

export const supportsDirectoryPicker = () => typeof (window as any).showDirectoryPicker === 'function';
/** iPhone/iPad (incluido iPadOS que se presenta como Mac). */
export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/** Elegir una carpeta entera con <input webkitdirectory> (Safari y Firefox de escritorio; no iPhone). */
export const supportsFolderInput = () => !isIOS() && 'webkitdirectory' in document.createElement('input');

const MIME: Record<string, string> = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
  avif: 'image/avif', bmp: 'image/bmp', txt: 'text/plain', md: 'text/markdown', markdown: 'text/markdown', zip: 'application/zip',
  epub: 'application/epub+zip', djvu: 'image/vnd.djvu', tex: 'text/x-tex', bib: 'text/x-bibtex',
};
const mimeOf = (name: string, type?: string) => type || MIME[name.split('.').pop()?.toLowerCase() || ''] || 'application/octet-stream';
const parentOf = (path: string) => { const i = path.lastIndexOf('/'); return i < 0 ? ROOT : path.slice(0, i); };
const skip = (name: string) => name.startsWith('.') || name === 'node_modules';

// ---------- IndexedDB (solo para el handle de la carpeta) ----------
const DB = 'biblioteca', STORE = 'handles', KEY = 'root';
function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return new Promise((res, rej) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => rej(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(STORE, mode);
      const r = fn(tx.objectStore(STORE));
      tx.oncomplete = () => { db.close(); res(r.result as T); };
      tx.onerror = tx.onabort = () => { db.close(); rej(tx.error); };
    };
  });
}
async function saveHandle(h: any) { try { await idb('readwrite', (s) => s.put(h, KEY)); } catch { /* sin IndexedDB: no se recuerda */ } }
async function loadHandle(): Promise<any | null> { try { return (await idb<any>('readonly', (s) => s.get(KEY))) ?? null; } catch { return null; } }
export async function forgetSavedFolder() { try { await idb('readwrite', (s) => s.delete(KEY)); } catch { /* */ } }

/** Nombre de la carpeta recordada (si el navegador la guardó), para el botón "Volver a abrir …". */
export async function savedFolderName(): Promise<string | null> {
  if (!supportsDirectoryPicker()) return null;
  const h = await loadHandle();
  return h?.name ?? null;
}

async function loadFromHandle(dir: any) {
  const folders: FolderNode[] = []; const files: LocalFile[] = [];
  const walk = async (h: any, path: string) => {
    const pending: Promise<void>[] = [];
    for await (const [name, child] of h.entries()) {
      if (skip(name) || files.length > 50000) continue;
      const p = path ? `${path}/${name}` : name;
      if (child.kind === 'directory') {
        folders.push({ id: p, name, parentId: path ? path : null });
        pending.push(walk(child, p));
      } else {
        pending.push(child.getFile().then((file: File) => {
          files.push({
            entry: { origin: 'local', id: p, name, mime: mimeOf(name, file.type), isFolder: false, size: file.size, modified: new Date(file.lastModified).toISOString(), parentId: path || ROOT },
            get: () => child.getFile(),
          });
        }));
      }
    }
    await Promise.all(pending);
  };
  await walk(dir, '');
  setIndex({ name: dir.name, folders, files });
}

export async function openDirectory(): Promise<boolean> {
  let dir: any;
  try { dir = await (window as any).showDirectoryPicker({ mode: 'read', id: 'biblioteca' }); } catch { return false; }
  await loadFromHandle(dir);
  await saveHandle(dir);
  return true;
}

/** Vuelve a abrir la carpeta recordada. interactive=true pide permiso (requiere un clic del usuario). */
export async function reopenSavedFolder(interactive: boolean): Promise<boolean> {
  if (index) return true;
  const h = await loadHandle();
  if (!h) return false;
  try {
    let perm = await h.queryPermission?.({ mode: 'read' });
    if (perm !== 'granted' && interactive) perm = await h.requestPermission?.({ mode: 'read' });
    if (perm !== 'granted') return false;
    await loadFromHandle(h);
    return true;
  } catch {
    return false; // la carpeta se movió o se borró
  }
}

/** Alternativa sin File System Access API: archivos de un <input type="file" multiple> (o webkitdirectory). */
export function openFileList(list: FileList | File[], fallbackName: string) {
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
  setIndex({ name: rootName || fallbackName, folders: [...folders.values()], files });
}

export function closeLocal() { setIndex(null); }

export async function getLocalFile(path: string): Promise<{ entry: Entry; file: File } | null> {
  if (!index) await reopenSavedFolder(false);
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
