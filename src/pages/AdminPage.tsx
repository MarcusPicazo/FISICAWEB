import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Header } from '../components/Header';
import { Dialog } from '../components/Dialog';
import { childrenOf, descendants, FolderSelect, FolderTree, folderPath } from '../components/FolderTree';
import { FileCard, FileRow, type Action } from '../components/FileCard';
import { MetadataDialog } from '../components/MetadataDialog';
import { fromInput, readDataTransfer, UploadQueue, useUploader } from '../components/Uploader';
import { useI18n } from '../i18n';
import { useAuth } from '../lib/auth';
import {
  createFolder, deleteFolder, deleteForever, downloadFile, duplicateFile, ensureInitialCollections, renameFolder,
  replaceVersion, restoreFile, toggleFavorite, trashFile, updateFile, useFiles, useFolders, useUserState,
} from '../lib/data';
import type { LibFile } from '../lib/types';

type View = 'all' | 'recent' | 'fav' | 'trash' | { folder: string };
type SortKey = 'title' | 'author' | 'year' | 'uploaded' | 'size';

export default function AdminPage() {
  const { t } = useI18n();
  const { user, isAdmin, ready, signIn } = useAuth();
  if (!ready) return <p className="p-6">{t.loading}</p>;
  if (!user || !isAdmin) {
    return (
      <div className="min-h-dvh"><Header />
        <main className="mx-auto max-w-md px-4 py-16 text-center">
          <h1 className="mb-4 text-3xl">{t.admin}</h1>
          <p className="mb-6 text-slate-700 dark:text-slate-300">{user ? t.notAdmin : t.adminRequired}</p>
          {!user && <button className="btn-primary" onClick={() => signIn().catch((e) => alert(e.message))}>{t.signIn}</button>}
        </main>
      </div>
    );
  }
  return <Library uid={user.uid} />;
}

function Library({ uid }: { uid: string }) {
  const { t, lang } = useI18n();
  const nav = useNavigate();
  const { files } = useFiles(true);
  const folders = useFolders();
  const userState = useUserState(uid);
  const uploader = useUploader(folders);
  const [view, setView] = useState<View>('all');
  const [q, setQ] = useState('');
  const [fCollection, setFCollection] = useState('');
  const [fLang, setFLang] = useState('');
  const [fYear, setFYear] = useState('');
  const [fVis, setFVis] = useState('');
  const [sort, setSort] = useState<SortKey>('title');
  const [desc, setDesc] = useState(false);
  const [layout, setLayout] = useState<'grid' | 'list'>(() => (localStorage.getItem('layout') as any) || 'grid');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<LibFile | null>(null);
  const [moving, setMoving] = useState<{ ids: string[]; mode: 'move' | 'dup' } | null>(null);
  const [renaming, setRenaming] = useState<LibFile | null>(null);
  const [folderDlg, setFolderDlg] = useState<{ mode: 'new' | 'rename'; parent: string | null; id?: string; name: string } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [toast, setToast] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const dirInput = useRef<HTMLInputElement>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const replacing = useRef<LibFile | null>(null);

  useEffect(() => { ensureInitialCollections().catch(console.warn); }, []);
  useEffect(() => { localStorage.setItem('layout', layout); }, [layout]);
  useEffect(() => { setSel(new Set()); }, [view]);
  const say = (m: string) => { setToast(m); setTimeout(() => setToast(''), 2500); };

  const currentFolder = typeof view === 'object' ? view.folder : null;
  const uploadTarget = currentFolder || 'otros';
  const fav = new Set(userState.favorites);
  const all = files || [];

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    all.filter((f) => !f.trashed).forEach((f) => m.set(f.folderId, (m.get(f.folderId) || 0) + 1));
    return m;
  }, [all]);
  const languages = useMemo(() => [...new Set(all.map((f) => f.language).filter(Boolean))].sort(), [all]);
  const years = useMemo(() => [...new Set(all.map((f) => f.year).filter(Boolean) as number[])].sort((a, b) => b - a), [all]);

  const list = useMemo(() => {
    let r: LibFile[];
    if (view === 'trash') r = all.filter((f) => f.trashed);
    else {
      r = all.filter((f) => !f.trashed);
      if (view === 'fav') r = r.filter((f) => fav.has(f.id));
      if (view === 'recent') {
        const order = new Map(userState.recents.map((x, i) => [x.id, i]));
        r = r.filter((f) => order.has(f.id)).sort((a, b) => order.get(a.id)! - order.get(b.id)!);
      }
      if (currentFolder && !q) r = r.filter((f) => f.folderId === currentFolder);
      if (currentFolder && q) { const ds = new Set(descendants(folders, currentFolder)); r = r.filter((f) => ds.has(f.folderId)); }
    }
    if (fCollection) { const ds = new Set(descendants(folders, fCollection)); r = r.filter((f) => ds.has(f.folderId)); }
    if (fLang) r = r.filter((f) => f.language === fLang);
    if (fYear) r = r.filter((f) => String(f.year) === fYear);
    if (fVis) r = r.filter((f) => f.visibility === fVis);
    const terms = q.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').split(/\s+/).filter(Boolean);
    if (terms.length) {
      r = r.filter((f) => {
        const hay = [f.title, f.fileName, ...f.authors, ...f.tags, f.topic].join(' ').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
        return terms.every((tm) => hay.includes(tm));
      });
    }
    if (view !== 'recent') {
      const cmp: Record<SortKey, (a: LibFile, b: LibFile) => number> = {
        title: (a, b) => a.title.localeCompare(b.title, lang, { numeric: true }),
        author: (a, b) => (a.authors[0] || '￿').localeCompare(b.authors[0] || '￿', lang),
        year: (a, b) => (a.year ?? 0) - (b.year ?? 0),
        uploaded: (a, b) => (a.uploadedAt?.toMillis() ?? 0) - (b.uploadedAt?.toMillis() ?? 0),
        size: (a, b) => a.size - b.size,
      };
      r = [...r].sort((a, b) => (desc ? -1 : 1) * cmp[sort](a, b));
    }
    return r;
  }, [all, view, q, fCollection, fLang, fYear, fVis, sort, desc, folders, userState, lang]); // eslint-disable-line

  const open = (ids: string[]) => {
    const [l, r] = ids;
    nav(`/ver?izq=${l}${r ? `&der=${r}` : ''}`);
  };
  const openSide = (id: string, side: 'izq' | 'der') => {
    const last = new URLSearchParams(sessionStorage.getItem('lastViewer') || '');
    last.set(side, id); last.delete(side === 'izq' ? 'pi' : 'pd');
    if (side === 'der' && !last.get('izq')) { last.set('izq', id); last.set('der', ''); }
    sessionStorage.setItem('lastViewer', last.toString());
    nav(`/ver?${last.toString()}`);
  };
  const copyLink = async (f: LibFile) => { await navigator.clipboard.writeText(`${location.origin}/ver?izq=${f.id}`); say(t.linkCopied); };

  const actionsFor = (f: LibFile): Action[] => f.trashed ? [
    { label: t.restore, onClick: () => restoreFile(f.id) },
    { label: t.deleteForever, danger: true, onClick: () => confirm(t.confirmDeleteForever) && deleteForever(f) },
  ] : [
    { label: t.open, onClick: () => open([f.id]) },
    { label: t.openLeft, onClick: () => openSide(f.id, 'izq') },
    { label: t.openRight, onClick: () => openSide(f.id, 'der') },
    { label: t.edit, onClick: () => setEditing(f) },
    { label: t.rename, onClick: () => setRenaming(f) },
    { label: t.move, onClick: () => setMoving({ ids: [f.id], mode: 'move' }) },
    { label: t.duplicateTo, onClick: () => setMoving({ ids: [f.id], mode: 'dup' }) },
    { label: t.replace, onClick: () => { replacing.current = f; replaceInput.current?.click(); } },
    { label: t.download, onClick: () => downloadFile(f) },
    { label: t.copyLink, onClick: () => copyLink(f) },
    { label: fav.has(f.id) ? t.unfavorite : t.favorite, onClick: () => toggleFavorite(f.id, !fav.has(f.id)) },
    { label: t.delete, danger: true, onClick: () => trashFile(f.id) },
  ];

  const toggle = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const selIds = [...sel];

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault(); setDragOver(false);
    if (e.dataTransfer.types.includes('application/x-lib-files')) return;
    uploader.enqueue(await readDataTransfer(e.dataTransfer), uploadTarget);
  };

  const sideItem = (v: View, label: string, extra?: string) => {
    const on = JSON.stringify(v) === JSON.stringify(view);
    return (
      <li><button aria-current={on ? 'page' : undefined} onClick={() => setView(v)}
        className={`w-full rounded px-2 py-1 text-left text-sm ${on ? 'bg-blue-100 font-semibold dark:bg-blue-900/50' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}>{label}{extra && <span className="ml-1 text-xs text-slate-500">{extra}</span>}</button></li>
    );
  };
  const trashCount = all.filter((f) => f.trashed).length;
  const viewTitle = view === 'all' ? t.all : view === 'recent' ? t.recents : view === 'fav' ? t.favorites : view === 'trash' ? t.trash : folderPath(folders, view.folder);

  return (
    <div className="flex h-dvh flex-col">
      <Header>
        <div className="mx-auto w-full max-w-xl flex-1">
          <label htmlFor="q" className="sr-only">{t.searchLabel}</label>
          <input id="q" type="search" className="input w-full" placeholder={t.search} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </Header>
      <div className="flex min-h-0 flex-1">
        <aside aria-label={t.library} className="hidden w-64 shrink-0 overflow-auto border-r border-slate-200 p-3 md:block dark:border-slate-800">
          <ul className="mb-4 space-y-0.5">
            {sideItem('all', t.all)}{sideItem('recent', t.recents)}{sideItem('fav', t.favorites)}{sideItem('trash', t.trash, trashCount ? String(trashCount) : '')}
          </ul>
          <div className="mb-1 flex items-center">
            <h2 className="flex-1 font-sans text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">{t.collections}</h2>
            <button className="btn-ghost text-xs" onClick={() => setFolderDlg({ mode: 'new', parent: null, name: '' })} aria-label={t.newFolder} title={t.newFolder}>＋</button>
          </div>
          <FolderTree folders={folders} selected={currentFolder} onSelect={(id) => setView({ folder: id })} counts={counts}
            onDropFiles={(folderId, ids) => ids.forEach((id) => updateFile(id, { folderId }))} />
        </aside>
        <main className={`relative min-w-0 flex-1 overflow-auto p-4 ${dragOver ? 'outline-dashed outline-4 -outline-offset-8 outline-blue-500' : ''}`}
          onDragOver={(e) => { if (!e.dataTransfer.types.includes('application/x-lib-files')) { e.preventDefault(); setDragOver(true); } }}
          onDragLeave={(e) => { if (e.currentTarget === e.target) setDragOver(false); }} onDrop={onDrop}>
          {/* Selector de vista en móvil */}
          <label className="mb-3 block md:hidden"><span className="sr-only">{t.collections}</span>
            <select className="input w-full" value={typeof view === 'object' ? `f:${view.folder}` : view}
              onChange={(e) => { const v = e.target.value; setView(v.startsWith('f:') ? { folder: v.slice(2) } : (v as View)); }}>
              <option value="all">{t.all}</option><option value="recent">{t.recents}</option><option value="fav">{t.favorites}</option><option value="trash">{t.trash}</option>
              {folders.map((f) => <option key={f.id} value={`f:${f.id}`}>{folderPath(folders, f.id)}</option>)}
            </select>
          </label>

          <div className="mb-4 flex flex-wrap items-end gap-3">
            <h1 className="mr-auto text-2xl">{viewTitle}</h1>
            {view !== 'trash' && <>
              <button className="btn-primary" onClick={() => fileInput.current?.click()}>⤒ {t.upload}</button>
              <button className="btn" onClick={() => dirInput.current?.click()}>🗀 {t.uploadFolder}</button>
            </>}
            {currentFolder && <>
              <button className="btn" onClick={() => setFolderDlg({ mode: 'new', parent: currentFolder, name: '' })}>{t.newSubfolder}</button>
              <button className="btn" onClick={() => setFolderDlg({ mode: 'rename', parent: null, id: currentFolder, name: folders.find((f) => f.id === currentFolder)?.name || '' })}>{t.renameFolder}</button>
              <button className="btn" onClick={async () => {
                if (counts.get(currentFolder) || childrenOf(folders, currentFolder).length) return alert(t.folderNotEmpty);
                await deleteFolder(currentFolder); setView('all');
              }}>{t.deleteFolder}</button>
            </>}
            {view === 'trash' && trashCount > 0 && (
              <button className="btn text-red-700 dark:text-red-300" onClick={async () => {
                if (!confirm(t.confirmEmptyTrash)) return;
                for (const f of all.filter((x) => x.trashed)) await deleteForever(f);
              }}>{t.emptyTrash}</button>
            )}
          </div>

          <div role="group" aria-label="Filtros" className="mb-4 flex flex-wrap items-end gap-3 text-sm">
            <Sel id="f-col" label={t.collection} value={fCollection} onChange={setFCollection}
              options={childrenOf(folders, null).map((f) => [f.id, f.name])} any={t.any} />
            <Sel id="f-lang" label={t.language_} value={fLang} onChange={setFLang} options={languages.map((l) => [l, l])} any={t.any} />
            <Sel id="f-year" label={t.year} value={fYear} onChange={setFYear} options={years.map((y) => [String(y), String(y)])} any={t.any} />
            <Sel id="f-vis" label={t.visibility} value={fVis} onChange={setFVis} options={[['public', t.public], ['private', t.private]]} any={t.any} />
            <Sel id="f-sort" label={t.sortBy} value={sort} onChange={(v) => setSort(v as SortKey)} any={null}
              options={[['title', t.sortTitle], ['author', t.sortAuthor], ['year', t.sortYear], ['uploaded', t.sortUploaded], ['size', t.sortSize]]} />
            <button className="btn" onClick={() => setDesc(!desc)} aria-label={desc ? 'Descendente' : 'Ascendente'} title={desc ? '↓' : '↑'}>{desc ? '↓' : '↑'}</button>
            <div className="ml-auto flex" role="group" aria-label="Vista">
              <button className="btn rounded-r-none" aria-pressed={layout === 'grid'} onClick={() => setLayout('grid')}>▦ {t.grid}</button>
              <button className="btn rounded-l-none" aria-pressed={layout === 'list'} onClick={() => setLayout('list')}>☰ {t.list}</button>
            </div>
          </div>

          {currentFolder && !q && childrenOf(folders, currentFolder).length > 0 && (
            <ul className="mb-4 flex flex-wrap gap-2">
              {childrenOf(folders, currentFolder).map((c) => (
                <li key={c.id}><button className="btn" onClick={() => setView({ folder: c.id })}>🗀 {c.name} <span className="text-xs text-slate-500">{counts.get(c.id) || ''}</span></button></li>
              ))}
            </ul>
          )}

          {sel.size > 0 && (
            <div role="region" aria-label={t.actions} className="sticky top-0 z-10 mb-3 flex flex-wrap items-center gap-2 rounded-md border border-blue-300 bg-blue-50 p-2 text-sm dark:border-blue-800 dark:bg-blue-950">
              <span>{sel.size} {t.selected}</span>
              {sel.size === 2 && view !== 'trash' && <button className="btn-primary" onClick={() => open(selIds)}>◫ {t.compare}</button>}
              {view === 'trash'
                ? <button className="btn" onClick={() => { selIds.forEach(restoreFile); setSel(new Set()); }}>{t.restore}</button>
                : <>
                  <button className="btn" onClick={() => setMoving({ ids: selIds, mode: 'move' })}>{t.move}</button>
                  <button className="btn" onClick={() => { selIds.forEach((id) => updateFile(id, { visibility: 'public' })); }}>🌐 {t.public}</button>
                  <button className="btn" onClick={() => { selIds.forEach((id) => updateFile(id, { visibility: 'private' })); }}>🔒 {t.private}</button>
                  <button className="btn text-red-700 dark:text-red-300" onClick={() => { selIds.forEach(trashFile); setSel(new Set()); }}>{t.delete}</button>
                </>}
              <button className="btn-ghost ml-auto" onClick={() => setSel(new Set())}>{t.clearSelection}</button>
            </div>
          )}

          {!files && <p>{t.loading}</p>}
          {files && !list.length && <p className="py-12 text-center text-slate-600 dark:text-slate-300">{q ? t.noResults : view === 'trash' ? t.empty : `${t.empty} ${t.dropHere}.`}</p>}
          {layout === 'grid' ? (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-4">
              {list.map((f) => <FileCard key={f.id} f={f} selected={sel.has(f.id)} onToggle={() => toggle(f.id)} favorite={fav.has(f.id)}
                onOpen={() => (f.trashed ? setEditing(f) : open([f.id]))} actions={actionsFor(f)} />)}
            </ul>
          ) : list.length > 0 && (
            <table className="w-full text-left">
              <thead className="text-xs uppercase text-slate-600 dark:text-slate-300">
                <tr><th className="p-2"><span className="sr-only">Sel.</span></th><th className="p-2"><span className="sr-only">Portada</span></th><th className="p-2">{t.sortTitle}</th>
                  <th className="hidden p-2 md:table-cell">{t.sortAuthor}</th><th className="hidden p-2 sm:table-cell">{t.year}</th><th className="hidden p-2 lg:table-cell">{t.language_}</th>
                  <th className="hidden p-2 lg:table-cell">{t.uploadedAt}</th><th className="p-2">{t.size}</th><th className="p-2">{t.visibility}</th><th className="p-2"><span className="sr-only">{t.actions}</span></th></tr>
              </thead>
              <tbody>{list.map((f) => <FileRow key={f.id} f={f} selected={sel.has(f.id)} onToggle={() => toggle(f.id)} favorite={fav.has(f.id)}
                onOpen={() => (f.trashed ? setEditing(f) : open([f.id]))} actions={actionsFor(f)} />)}</tbody>
            </table>
          )}
        </main>
      </div>

      <input ref={fileInput} type="file" multiple hidden onChange={(e) => { uploader.enqueue(fromInput(e.target.files), uploadTarget); e.target.value = ''; }} />
      <input ref={dirInput} type="file" hidden {...({ webkitdirectory: '', directory: '' } as any)}
        onChange={(e) => { uploader.enqueue(fromInput(e.target.files), uploadTarget); e.target.value = ''; }} />
      <input ref={replaceInput} type="file" hidden onChange={async (e) => {
        const file = e.target.files?.[0]; const f = replacing.current; e.target.value = '';
        if (file && f) { say(`${t.uploading}…`); await replaceVersion(f, file, () => {}); say(t.done); }
      }} />

      <UploadQueue u={uploader} />
      {editing && <MetadataDialog file={editing} folders={folders} onClose={() => setEditing(null)} />}
      {renaming && <TextDialog title={t.rename} label={t.title} initial={renaming.title} onClose={() => setRenaming(null)}
        onSave={(v) => updateFile(renaming.id, { title: v })} />}
      {folderDlg && <TextDialog title={folderDlg.mode === 'new' ? (folderDlg.parent ? t.newSubfolder : t.newFolder) : t.renameFolder} label={t.title}
        initial={folderDlg.name} onClose={() => setFolderDlg(null)}
        onSave={(v) => folderDlg.mode === 'new' ? createFolder(v, folderDlg.parent).then(() => {}) : renameFolder(folderDlg.id!, v)} />}
      {moving && <MoveDialog folders={folders} title={moving.mode === 'move' ? t.move : t.duplicateTo} onClose={() => setMoving(null)}
        initial={all.find((f) => f.id === moving.ids[0])?.folderId || 'otros'}
        onSave={async (folderId) => {
          for (const id of moving.ids) {
            const f = all.find((x) => x.id === id)!;
            if (moving.mode === 'move') await updateFile(id, { folderId });
            else { say(`${t.uploading}…`); await duplicateFile(f, folderId); say(t.done); }
          }
          setSel(new Set());
        }} />}
      {toast && <div role="status" className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2 rounded bg-slate-900 px-4 py-2 text-sm text-white dark:bg-slate-100 dark:text-slate-900">{toast}</div>}
    </div>
  );
}

function Sel({ id, label, value, onChange, options, any }: { id: string; label: string; value: string; onChange: (v: string) => void; options: string[][]; any: string | null }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        {any !== null && <option value="">{any}</option>}
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  );
}

function TextDialog({ title, label, initial, onSave, onClose }: { title: string; label: string; initial: string; onSave: (v: string) => Promise<void>; onClose: () => void }) {
  const { t } = useI18n();
  const [v, setV] = useState(initial);
  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={async (e) => { e.preventDefault(); if (v.trim()) { await onSave(v.trim()); onClose(); } }} className="space-y-3">
        <label htmlFor="td" className="label">{label}</label>
        <input id="td" autoFocus className="input w-full" value={v} onChange={(e) => setV(e.target.value)} />
        <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={onClose}>{t.cancel}</button><button className="btn-primary">{t.save}</button></div>
      </form>
    </Dialog>
  );
}

function MoveDialog({ folders, title, initial, onSave, onClose }: { folders: any[]; title: string; initial: string; onSave: (id: string) => Promise<void>; onClose: () => void }) {
  const { t } = useI18n();
  const [v, setV] = useState(initial);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); await onSave(v); onClose(); }} className="space-y-3">
        <label htmlFor="mv" className="label">{t.selectFolder}</label>
        <FolderSelect id="mv" folders={folders} value={v} onChange={setV} />
        <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={onClose}>{t.cancel}</button><button className="btn-primary" disabled={busy}>{t.save}</button></div>
      </form>
    </Dialog>
  );
}
