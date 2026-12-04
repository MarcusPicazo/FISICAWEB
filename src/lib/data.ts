import {
  addDoc, collection, deleteDoc, doc, getDoc, getDocs, limit, onSnapshot, query, serverTimestamp,
  setDoc, updateDoc, where, writeBatch, arrayRemove, arrayUnion,
} from 'firebase/firestore';
import { deleteObject, getBlob, getDownloadURL, ref, uploadBytes, uploadBytesResumable } from 'firebase/storage';
import { useEffect, useState } from 'react';
import { db, storage, auth } from './firebase';
import { INITIAL_COLLECTIONS, type FileVersion, type Folder, type LibFile } from './types';

export const filesCol = collection(db, 'files');
export const foldersCol = collection(db, 'folders');

function toFile(id: string, d: any): LibFile {
  return {
    title: '', fileName: '', mime: '', authors: [], year: null, publisher: '', language: '', topic: '', tags: [], version: '',
    notes: '', visibility: 'private', folderId: 'otros', size: 0, pages: null, hash: '', storagePath: '', thumbPath: null,
    trashed: false, trashedAt: null, uploadedAt: null, updatedAt: null, versionCount: 1, ...d, id,
  };
}

/** Todos los archivos (admin) o solo los públicos (visitantes). */
export function useFiles(isAdmin: boolean) {
  const [files, setFiles] = useState<LibFile[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const q = isAdmin ? filesCol : query(filesCol, where('visibility', '==', 'public'), where('trashed', '==', false));
    return onSnapshot(q, (s) => setFiles(s.docs.map((d) => toFile(d.id, d.data()))), (e) => setError(e.message));
  }, [isAdmin]);
  return { files, error };
}

export function useFolders() {
  const [folders, setFolders] = useState<Folder[]>([]);
  useEffect(() => onSnapshot(foldersCol, (s) => setFolders(
    s.docs.map((d) => ({ id: d.id, name: '', parentId: null, order: 999, ...d.data() } as Folder)),
  ), () => {}), []);
  return folders;
}

export async function getFile(id: string): Promise<LibFile | null> {
  const s = await getDoc(doc(db, 'files', id));
  return s.exists() ? toFile(s.id, s.data()) : null;
}

export async function ensureInitialCollections() {
  const existing = await getDocs(foldersCol);
  if (!existing.empty) return;
  const b = writeBatch(db);
  INITIAL_COLLECTIONS.forEach((c, i) => b.set(doc(db, 'folders', c.id), { name: c.es, parentId: null, order: i }));
  await b.commit();
}

// ---------- Carpetas ----------
export async function createFolder(name: string, parentId: string | null) {
  const r = await addDoc(foldersCol, { name, parentId, order: Date.now() });
  return r.id;
}
export const renameFolder = (id: string, name: string) => updateDoc(doc(db, 'folders', id), { name });
export const deleteFolder = (id: string) => deleteDoc(doc(db, 'folders', id));

/** Busca o crea la ruta de subcarpetas (["Libros","Cuántica"]) bajo parentId. */
export async function ensureFolderPath(parts: string[], parentId: string, folders: Folder[], cache: Map<string, string>) {
  let current = parentId;
  for (const name of parts) {
    const key = `${current}/${name}`;
    let id = cache.get(key) ?? folders.find((f) => f.parentId === current && f.name === name)?.id;
    if (!id) id = await createFolder(name, current);
    cache.set(key, id);
    current = id;
  }
  return current;
}

// ---------- Hash, miniaturas, páginas ----------
export async function sha256(file: Blob): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function findByHash(hash: string): Promise<LibFile | null> {
  const s = await getDocs(query(filesCol, where('hash', '==', hash), limit(1)));
  return s.empty ? null : toFile(s.docs[0].id, s.docs[0].data());
}

async function canvasToJpeg(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('thumb'))), 'image/jpeg', 0.82));
}

/** Analiza el archivo: nº de páginas y miniatura de la primera página (PDF) o imagen reducida. */
export async function analyze(file: File): Promise<{ pages: number | null; thumb: Blob | null }> {
  const name = file.name.toLowerCase();
  try {
    if (file.type === 'application/pdf' || name.endsWith('.pdf')) {
      const { loadPdfjs } = await import('../viewer/pdfjs');
      const pdfjs = await loadPdfjs();
      const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
      const pdf = await task.promise;
      const page = await pdf.getPage(1);
      const vp0 = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: 360 / vp0.width });
      const c = document.createElement('canvas');
      c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      await page.render({ canvas: c, canvasContext: c.getContext('2d')!, viewport: vp }).promise;
      const pages = pdf.numPages;
      const thumb = await canvasToJpeg(c);
      await task.destroy();
      return { pages, thumb };
    }
    if (file.type.startsWith('image/') && !name.endsWith('.svg')) {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 360 / bmp.width);
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
      c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
      return { pages: null, thumb: await canvasToJpeg(c) };
    }
  } catch (e) {
    console.warn('No se pudo generar la miniatura', e);
  }
  return { pages: null, thumb: null };
}

function guessMime(file: File) {
  if (file.type) return file.type;
  const n = file.name.toLowerCase();
  if (n.endsWith('.md')) return 'text/markdown';
  if (n.endsWith('.txt')) return 'text/plain';
  if (n.endsWith('.pdf')) return 'application/pdf';
  return 'application/octet-stream';
}
const stripExt = (n: string) => n.replace(/\.[^.]+$/, '');
const newVersionId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Sube un archivo nuevo. onProgress recibe 0..1. */
export async function uploadNewFile(file: File, folderId: string, hash: string, onProgress: (p: number) => void) {
  const fileRef = doc(filesCol);
  const id = fileRef.id;
  const { pages, thumb } = await analyze(file);
  const storagePath = `files/${id}/v/${newVersionId()}/${file.name}`;
  const mime = guessMime(file);
  // El documento se crea primero (privado) para que las reglas de Storage lo encuentren.
  await setDoc(fileRef, {
    title: stripExt(file.name), fileName: file.name, mime, authors: [], year: null, publisher: '', language: '', topic: '',
    tags: [], version: '1', notes: '', visibility: 'private', folderId, size: file.size, pages, hash, storagePath,
    thumbPath: null, trashed: false, trashedAt: null, uploadedAt: serverTimestamp(), updatedAt: serverTimestamp(), versionCount: 1,
    uploading: true,
  });
  try {
    await putWithProgress(storagePath, file, mime, onProgress);
    let thumbPath: string | null = null;
    if (thumb) {
      thumbPath = `files/${id}/thumb.jpg`;
      await uploadBytes(ref(storage, thumbPath), thumb, { contentType: 'image/jpeg', cacheControl: 'public, max-age=86400' });
    }
    await updateDoc(fileRef, { thumbPath, uploading: false });
  } catch (e) {
    await deleteDoc(fileRef).catch(() => {});
    throw e;
  }
  return id;
}

function putWithProgress(path: string, blob: Blob, contentType: string, onProgress: (p: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const task = uploadBytesResumable(ref(storage, path), blob, { contentType });
    task.on('state_changed', (s) => onProgress(s.totalBytes ? s.bytesTransferred / s.totalBytes : 0), reject, () => resolve());
  });
}

/** Reemplaza el archivo por una versión nueva y conserva la anterior en la subcolección versions. */
export async function replaceVersion(f: LibFile, file: File, onProgress: (p: number) => void) {
  const hash = await sha256(file);
  const { pages, thumb } = await analyze(file);
  const storagePath = `files/${f.id}/v/${newVersionId()}/${file.name}`;
  const mime = guessMime(file);
  await putWithProgress(storagePath, file, mime, onProgress);
  await addDoc(collection(db, 'files', f.id, 'versions'), {
    storagePath: f.storagePath, size: f.size, hash: f.hash, version: f.version, fileName: f.fileName, replacedAt: serverTimestamp(),
  });
  if (thumb && f.thumbPath) await uploadBytes(ref(storage, f.thumbPath), thumb, { contentType: 'image/jpeg' });
  const nextVersion = /^\d+$/.test(f.version) ? String(Number(f.version) + 1) : f.version;
  await updateDoc(doc(db, 'files', f.id), {
    storagePath, fileName: file.name, mime, size: file.size, hash, pages, version: nextVersion,
    versionCount: (f.versionCount || 1) + 1, updatedAt: serverTimestamp(),
  });
}

export async function listVersions(id: string): Promise<FileVersion[]> {
  const s = await getDocs(collection(db, 'files', id, 'versions'));
  return s.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
}

export const updateFile = (id: string, data: Partial<LibFile>) =>
  updateDoc(doc(db, 'files', id), { ...data, updatedAt: serverTimestamp() } as any);
export const trashFile = (id: string) => updateFile(id, { trashed: true, trashedAt: serverTimestamp() as any });
export const restoreFile = (id: string) => updateFile(id, { trashed: false, trashedAt: null });

/** Duplica el archivo (copia real del binario) en otra colección. */
export async function duplicateFile(f: LibFile, folderId: string) {
  const blob = await getBlob(ref(storage, f.storagePath));
  const file = new File([blob], f.fileName, { type: f.mime });
  const newId = await uploadNewFile(file, folderId, f.hash, () => {});
  const { id: _i, storagePath: _s, thumbPath: _t, uploadedAt: _u, updatedAt: _up, folderId: _f, ...meta } = f;
  await updateFile(newId, { ...meta, versionCount: 1, linkedId: null } as any);
  return newId;
}

export async function deleteForever(f: LibFile) {
  const paths = [f.storagePath, f.thumbPath, ...(await listVersions(f.id)).map((v) => v.storagePath)].filter(Boolean) as string[];
  await Promise.all(paths.map((p) => deleteObject(ref(storage, p)).catch(() => {})));
  const vs = await getDocs(collection(db, 'files', f.id, 'versions'));
  await Promise.all(vs.docs.map((d) => deleteDoc(d.ref)));
  await deleteDoc(doc(db, 'files', f.id));
}

export async function downloadFile(f: Pick<LibFile, 'storagePath' | 'fileName'>) {
  const blob = await getBlob(ref(storage, f.storagePath));
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = f.fileName; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const urlCache = new Map<string, Promise<string>>();
export function fileUrl(path: string) {
  if (!urlCache.has(path)) {
    const p = getDownloadURL(ref(storage, path));
    p.catch(() => urlCache.delete(path));
    urlCache.set(path, p);
  }
  return urlCache.get(path)!;
}

// ---------- Estado del lector (solo admin) ----------
export async function saveProgress(fileId: string, page: number) {
  const u = auth.currentUser;
  if (!u) return;
  await setDoc(doc(db, 'users', u.uid, 'progress', fileId), { page, at: serverTimestamp() }).catch(() => {});
}
export async function loadProgress(fileId: string): Promise<number | null> {
  const u = auth.currentUser;
  if (!u) return null;
  try {
    const s = await getDoc(doc(db, 'users', u.uid, 'progress', fileId));
    return s.exists() ? (s.data().page as number) : null;
  } catch { return null; }
}

export interface UserState { favorites: string[]; recents: { id: string; at: number }[] }
export function useUserState(uid: string | null) {
  const [state, setState] = useState<UserState>({ favorites: [], recents: [] });
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(doc(db, 'users', uid, 'meta', 'state'), (s) => {
      const d = s.data() || {};
      setState({ favorites: d.favorites || [], recents: d.recents || [] });
    }, () => {});
  }, [uid]);
  return state;
}
export async function toggleFavorite(id: string, on: boolean) {
  const u = auth.currentUser; if (!u) return;
  await setDoc(doc(db, 'users', u.uid, 'meta', 'state'), { favorites: on ? arrayUnion(id) : arrayRemove(id) }, { merge: true });
}
export async function pushRecent(id: string) {
  const u = auth.currentUser; if (!u) return;
  const r = doc(db, 'users', u.uid, 'meta', 'state');
  try {
    const s = await getDoc(r);
    const recents: { id: string; at: number }[] = (s.data()?.recents || []).filter((x: any) => x.id !== id);
    recents.unshift({ id, at: Date.now() });
    await setDoc(r, { recents: recents.slice(0, 30) }, { merge: true });
  } catch { /* sin permisos (visitante) */ }
}
