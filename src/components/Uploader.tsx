import { useCallback, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { ensureFolderPath, findByHash, sha256, uploadNewFile } from '../lib/data';
import type { Folder } from '../lib/types';

export interface QueueItem {
  key: string; file: File; dirs: string[]; baseFolder: string;
  status: 'pending' | 'hashing' | 'uploading' | 'done' | 'error' | 'duplicate';
  progress: number; error?: string; dupTitle?: string; force?: boolean;
}
export interface Incoming { file: File; dirs: string[] }

/** Recorre entradas arrastradas (archivos y carpetas) conservando subcarpetas. */
export async function readDataTransfer(dt: DataTransfer): Promise<Incoming[]> {
  const entries = [...dt.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean) as FileSystemEntry[];
  if (!entries.length) return [...dt.files].map((file) => ({ file, dirs: [] }));
  const out: Incoming[] = [];
  const walk = async (entry: FileSystemEntry, dirs: string[]): Promise<void> => {
    if (entry.isFile) {
      const file = await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej));
      out.push({ file, dirs });
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      let batch: FileSystemEntry[];
      do {
        batch = await new Promise((res, rej) => reader.readEntries(res, rej));
        for (const e of batch) await walk(e, [...dirs, entry.name]);
      } while (batch.length);
    }
  };
  for (const e of entries) await walk(e, []);
  return out;
}
export function fromInput(list: FileList | null): Incoming[] {
  return [...(list || [])].map((file) => {
    const rel = (file as any).webkitRelativePath as string;
    return { file, dirs: rel ? rel.split('/').slice(0, -1) : [] };
  });
}

const isJunk = (f: File) => /^(\.DS_Store|Thumbs\.db|desktop\.ini)$/i.test(f.name) || f.name.startsWith('._');

export function useUploader(folders: Folder[]) {
  const [items, setItems] = useState<QueueItem[]>([]);
  const itemsRef = useRef(items); itemsRef.current = items;
  const running = useRef(0);
  const folderCache = useRef(new Map<string, string>());
  const folderLock = useRef<Promise<unknown>>(Promise.resolve());
  const foldersRef = useRef(folders); foldersRef.current = folders;

  const patch = (key: string, p: Partial<QueueItem>) => setItems((arr) => arr.map((i) => (i.key === key ? { ...i, ...p } : i)));

  const runOne = useCallback(async (it: QueueItem) => {
    try {
      patch(it.key, { status: 'hashing', progress: 0, error: undefined });
      const hash = await sha256(it.file);
      if (!it.force) {
        const dup = await findByHash(hash);
        if (dup) { patch(it.key, { status: 'duplicate', dupTitle: dup.title }); return; }
      }
      // Crear subcarpetas de forma serializada para no duplicarlas
      const p = folderLock.current.then(() => ensureFolderPath(it.dirs, it.baseFolder, foldersRef.current, folderCache.current));
      folderLock.current = p.catch(() => {});
      const folderId = await p;
      patch(it.key, { status: 'uploading' });
      await uploadNewFile(it.file, folderId, hash, (progress) => patch(it.key, { progress }));
      patch(it.key, { status: 'done', progress: 1 });
    } catch (e: any) {
      console.warn(e);
      patch(it.key, { status: 'error', error: e?.code || e?.message || String(e) });
    }
  }, []);

  const pump = useCallback(() => {
    while (running.current < 3) {
      const next = itemsRef.current.find((i) => i.status === 'pending');
      if (!next) return;
      running.current++;
      itemsRef.current = itemsRef.current.map((i) => (i.key === next.key ? { ...i, status: 'hashing' } : i));
      runOne(next).finally(() => { running.current--; setTimeout(pump, 0); });
    }
  }, [runOne]);

  const enqueue = useCallback((incoming: Incoming[], baseFolder: string) => {
    const add = incoming.filter((x) => !isJunk(x.file)).map<QueueItem>((x) => ({
      key: `${Date.now()}-${Math.random()}`, file: x.file, dirs: x.dirs, baseFolder, status: 'pending', progress: 0,
    }));
    itemsRef.current = [...itemsRef.current, ...add];
    setItems(itemsRef.current);
    setTimeout(pump, 0);
  }, [pump]);

  const retry = (key: string, force = false) => {
    itemsRef.current = itemsRef.current.map((i) => (i.key === key ? { ...i, status: 'pending', force: force || i.force } : i));
    setItems(itemsRef.current); setTimeout(pump, 0);
  };
  const remove = (key: string) => setItems((a) => (itemsRef.current = a.filter((i) => i.key !== key)));
  const clearDone = () => setItems((a) => (itemsRef.current = a.filter((i) => i.status !== 'done')));
  return { items, enqueue, retry, remove, clearDone };
}

export function UploadQueue({ u }: { u: ReturnType<typeof useUploader> }) {
  const { t } = useI18n();
  const [hidden, setHidden] = useState(false);
  if (!u.items.length || hidden) return null;
  const label: Record<QueueItem['status'], string> = {
    pending: '…', hashing: 'SHA-256…', uploading: t.uploading, done: t.done, error: t.failed, duplicate: t.duplicate,
  };
  return (
    <section aria-label={t.upload} className="fixed bottom-4 right-4 z-30 w-[min(26rem,92vw)] rounded-lg border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-700">
        <h2 className="flex-1 font-sans text-sm font-semibold">{t.upload} ({u.items.filter((i) => i.status === 'done').length}/{u.items.length})</h2>
        <button className="btn-ghost text-xs" onClick={u.clearDone}>{t.clearDone}</button>
        <button className="btn-ghost" onClick={() => setHidden(true)} aria-label={t.close}>✕</button>
      </div>
      <ul className="max-h-72 overflow-auto p-2 text-sm" aria-live="polite">
        {u.items.map((i) => (
          <li key={i.key} className="py-1.5">
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate" title={[...i.dirs, i.file.name].join('/')}>{[...i.dirs, i.file.name].join('/')}</span>
              <span className={`text-xs ${i.status === 'error' ? 'text-red-700 dark:text-red-300' : i.status === 'duplicate' ? 'text-amber-700 dark:text-amber-300' : 'text-slate-600 dark:text-slate-300'}`}>{label[i.status]}</span>
              {i.status === 'error' && <button className="btn-ghost text-xs" onClick={() => u.retry(i.key)}>{t.retry}</button>}
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded bg-slate-200 dark:bg-slate-700" role="progressbar" aria-label={i.file.name}
              aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(i.progress * 100)}>
              <div className={`h-full ${i.status === 'error' ? 'bg-red-600' : 'bg-blue-600 dark:bg-blue-300'}`} style={{ width: `${i.progress * 100}%` }} />
            </div>
            {i.status === 'error' && <p className="text-xs text-red-700 dark:text-red-300">{i.error}</p>}
            {i.status === 'duplicate' && (
              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                {t.duplicateOf}: «{i.dupTitle}»
                <button className="btn-ghost text-xs" onClick={() => u.retry(i.key, true)}>{t.uploadAnyway}</button>
                <button className="btn-ghost text-xs" onClick={() => u.remove(i.key)}>{t.skip}</button>
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
