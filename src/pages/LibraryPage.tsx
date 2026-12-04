import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Header, SessionBanner } from '../components/Header';
import { FileCard, FileRow, type Action } from '../components/FileCard';
import { FolderTree, descendants, pathTo } from '../components/FolderTree';
import { useI18n } from '../i18n';
import { driveProvider } from '../lib/drive';
import { pickFolder, useAuth, API_KEY } from '../lib/google';
import { getLocalIndex, localProvider, onLocalChange, openDirectory, openFileList, supportsDirectoryPicker } from '../lib/local';
import type { Provider } from '../lib/provider';
import { getFavorites, getRecents, isFavorite, readStr, toggleFavorite, writeStr, type Saved } from '../lib/store';
import { entryRef, kindOf, type Entry, type FolderNode } from '../lib/types';

type Src = 'drive' | 'local';
type View = 'folder' | 'favorites' | 'recents';
type TypeFilter = 'all' | 'pdf' | 'image' | 'text' | 'folder' | 'other';
type Sort = 'name' | 'date' | 'size';

const ENV_ROOT: string = import.meta.env.VITE_DRIVE_ROOT_FOLDER_ID || '';
export const driveRoot = () => ENV_ROOT || readStr('drive.root') || '';
/** Acepta un id o un enlace de Drive (…/folders/<id>…). */
export const parseFolderId = (s: string) => s.trim().match(/folders\/([\w-]+)/)?.[1] || s.trim().match(/[?&]id=([\w-]+)/)?.[1] || s.trim();

function useStoreVersion() {
  const [v, setV] = useState(0);
  useEffect(() => { const h = () => setV((x) => x + 1); window.addEventListener('store', h); return () => window.removeEventListener('store', h); }, []);
  return v;
}

export default function LibraryPage() {
  const { t } = useI18n();
  const auth = useAuth();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const src: Src = params.get('src') === 'local' ? 'local' : 'drive';
  const view: View = (params.get('vista') as View) || 'folder';
  const [root, setRoot] = useState(driveRoot);
  const [provider, setProvider] = useState<Provider | null>(null);
  const [tree, setTree] = useState<FolderNode[]>([]);
  const [error, setError] = useState('');
  const [localV, setLocalV] = useState(0);
  useEffect(() => onLocalChange(() => setLocalV((v) => v + 1)), []);
  useStoreVersion();

  const set = useCallback((fn: (p: URLSearchParams) => void) => setParams((prev) => { const p = new URLSearchParams(prev); fn(p); return p; }), [setParams]);

  // Construir el proveedor según el origen elegido.
  useEffect(() => {
    let off = false;
    setProvider(null); setTree([]); setError('');
    if (src === 'local') {
      const p = localProvider();
      if (p) { setProvider(p); p.loadTree().then(setTree); }
      return;
    }
    if (auth.status === 'signedOut' || !root) return;
    driveProvider(root).then((p) => {
      if (off) return;
      setProvider(p);
      return p.loadTree().then((tr) => !off && setTree(tr));
    }).catch((e) => !off && setError(String(e?.message || e)));
    return () => { off = true; };
  }, [src, root, auth.status === 'signedOut', localV]); // eslint-disable-line react-hooks/exhaustive-deps

  const folderId = params.get('carpeta') || provider?.rootId || '';
  const [q, setQ] = useState('');
  const [scope, setScope] = useState<'folder' | 'all'>('folder');
  const [type, setType] = useState<TypeFilter>('all');
  const [sort, setSort] = useState<Sort>(() => (readStr('lib.sort') as Sort) || 'name');
  const [desc, setDesc] = useState(false);
  const [layout, setLayout] = useState<'grid' | 'list'>(() => (readStr('lib.layout') === 'list' ? 'list' : 'grid'));
  useEffect(() => { writeStr('lib.layout', layout); writeStr('lib.sort', sort); }, [layout, sort]);

  // Contenido de la carpeta actual (paginado con pageToken).
  const [items, setItems] = useState<Entry[] | null>(null);
  const [next, setNext] = useState<string | undefined>();
  const [loadingMore, setLoadingMore] = useState(false);
  useEffect(() => {
    let off = false;
    setItems(null); setNext(undefined);
    if (!provider || view !== 'folder' || !folderId) return;
    provider.list(folderId).then((r) => { if (!off) { setItems(r.items); setNext(r.next); } }).catch((e) => !off && setError(String(e?.message || e)));
    return () => { off = true; };
  }, [provider, folderId, view]);
  const loadMore = async () => {
    if (!provider || !next) return;
    setLoadingMore(true);
    try { const r = await provider.list(folderId, next); setItems((x) => [...(x || []), ...r.items]); setNext(r.next); }
    catch (e) { setError(String((e as Error).message)); }
    setLoadingMore(false);
  };

  // Búsqueda por nombre (con retardo), en la carpeta actual o en todo el árbol.
  const [results, setResults] = useState<Entry[] | null>(null);
  useEffect(() => {
    const s = q.trim();
    setResults(null);
    if (!provider || s.length < 2) return;
    let off = false;
    const tm = setTimeout(() => {
      const ids = scope === 'all' ? [provider.rootId, ...descendants(tree, null)] : [folderId];
      provider.search(s, ids).then((r) => !off && setResults(r)).catch((e) => !off && setError(String(e?.message || e)));
    }, 300);
    return () => { off = true; clearTimeout(tm); };
  }, [q, scope, provider, folderId, tree]);

  const searching = q.trim().length >= 2;
  const savedList = view === 'favorites' ? getFavorites() : view === 'recents' ? getRecents() : null;
  const base: Entry[] | null = savedList ? savedList.map(savedToEntry) : searching ? results : items;
  const shown = useMemo(() => {
    if (!base) return null;
    const f = base.filter((e) => {
      if (type === 'all') return true;
      if (type === 'folder') return e.isFolder;
      if (e.isFolder) return false;
      const k = kindOf(e);
      return type === 'text' ? k === 'text' || k === 'markdown' : k === type;
    });
    const cmp = (a: Entry, b: Entry) => {
      if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
      const r = sort === 'name' ? a.name.localeCompare(b.name, undefined, { numeric: true })
        : sort === 'date' ? (a.modified || '').localeCompare(b.modified || '') : (a.size || 0) - (b.size || 0);
      return desc ? -r : r;
    };
    return savedList ? f : [...f].sort(cmp);
  }, [base, type, sort, desc, savedList]);

  const openFolder = (id: string) => { setQ(''); set((p) => { p.set('carpeta', id); p.delete('vista'); }); };
  const openFile = (key: string, side?: 'left' | 'right') => {
    if (!side || side === 'left') {
      const last = new URLSearchParams(sessionStorage.getItem('lastViewer') || '');
      if (side === 'left' && last.get('der')) { last.set('izq', key); last.delete('pi'); nav(`/ver?${last}`); return; }
      nav(`/ver?izq=${encodeURIComponent(key)}`); return;
    }
    const last = new URLSearchParams(sessionStorage.getItem('lastViewer') || '');
    if (!last.get('izq')) { nav(`/ver?izq=${encodeURIComponent(key)}`); return; }
    last.set('der', key); last.delete('pd');
    nav(`/ver?${last}`);
  };
  const open = (e: Entry) => (e.isFolder ? (e.origin === src ? openFolder(e.id) : window.open(e.webViewLink, '_blank')) : openFile(savedKey(e)));
  const actionsFor = (e: Entry): Action[] => {
    const key = savedKey(e);
    const a: Action[] = [{ label: t.open, onClick: () => open(e) }];
    if (!e.isFolder) {
      a.push({ label: t.openLeft, onClick: () => openFile(key, 'left') }, { label: t.openRight, onClick: () => openFile(key, 'right') });
      a.push({ label: isFavorite(key) ? t.unfavorite : t.favorite, onClick: () => toggleFavorite({ key, name: e.name, mime: e.mime, size: e.size, modified: e.modified, thumb: e.thumb, webViewLink: e.webViewLink }) });
    }
    if (e.webViewLink) a.push({ label: t.openInDrive, href: e.webViewLink });
    return a;
  };
  const contextOf = (e: Entry) => (searching && scope === 'all' && e.parentId ? (pathTo(tree, e.parentId).map((f) => f.name).join(' / ') || provider?.rootName) : savedList ? e.parentId : undefined);

  // ---- Pantallas previas: iniciar sesión, elegir carpeta, abrir carpeta local ----
  const [rootInput, setRootInput] = useState('');
  const chooseRoot = async () => {
    try { const f = await pickFolder(); if (f) { writeStr('drive.root', f.id); setRoot(f.id); set((p) => p.delete('carpeta')); } }
    catch (e) { setError(String((e as Error).message)); }
  };
  const useRootInput = () => { const id = parseFolderId(rootInput); if (id) { writeStr('drive.root', id); setRoot(id); set((p) => p.delete('carpeta')); } };
  const fileInput = useRef<HTMLInputElement>(null);
  const openLocal = async () => { if (await openDirectory()) set((p) => { p.set('src', 'local'); p.delete('carpeta'); p.delete('vista'); }); };

  let gate: React.ReactNode = null;
  if (src === 'drive' && view === 'folder') {
    if (!auth.configured) gate = <p role="alert">{t.notConfigured}</p>;
    else if (auth.status === 'signedOut') gate = <button className="btn-primary" onClick={() => auth.signIn().catch((e) => setError(String(e.message)))}>{t.signIn}</button>;
    else if (!root) gate = (
      <div className="max-w-lg space-y-3">
        <p>{t.noRoot}</p>
        {API_KEY && <button className="btn-primary" onClick={chooseRoot}>{t.chooseRoot}</button>}
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); useRootInput(); }}>
          <label className="sr-only" htmlFor="rootid">{t.rootIdLabel}</label>
          <input id="rootid" className="input flex-1" placeholder={t.rootIdLabel} value={rootInput} onChange={(e) => setRootInput(e.target.value)} />
          <button className="btn">{t.use}</button>
        </form>
      </div>
    );
  }
  if (src === 'local' && view === 'folder' && !getLocalIndex()) gate = <p>{t.localHint}</p>;

  const tabs: { id: string; label: string; active: boolean; go: () => void }[] = [
    { id: 'drive', label: t.drive, active: src === 'drive' && view === 'folder', go: () => setParams({}) },
    { id: 'local', label: t.localFolder, active: src === 'local' && view === 'folder', go: () => (getLocalIndex() ? setParams({ src: 'local' }) : supportsDirectoryPicker() ? openLocal() : fileInput.current?.click()) },
    { id: 'fav', label: `★ ${t.favorites}`, active: view === 'favorites', go: () => set((p) => p.set('vista', 'favorites')) },
    { id: 'rec', label: `🕘 ${t.recents}`, active: view === 'recents', go: () => set((p) => p.set('vista', 'recents')) },
  ];
  const crumbs = provider && view === 'folder' ? pathTo(tree, folderId) : [];

  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <SessionBanner />
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="w-full shrink-0 border-b border-slate-200 p-3 dark:border-slate-800 md:w-72 md:border-b-0 md:border-r">
          <nav aria-label={t.library} className="mb-3 flex flex-wrap gap-1 md:flex-col">
            {tabs.map((b) => (
              <button key={b.id} className={`btn-ghost justify-start ${b.active ? 'bg-slate-200 font-semibold dark:bg-slate-700' : ''}`} aria-current={b.active ? 'page' : undefined} onClick={b.go}>{b.label}</button>
            ))}
          </nav>
          <div className="mb-3 space-y-2 text-sm">
            {supportsDirectoryPicker()
              ? <button className="btn w-full justify-center" onClick={openLocal}>💻 {t.openLocal}</button>
              : <label className="btn w-full cursor-pointer justify-center">💻 {t.openLocalFiles}
                  <input ref={fileInput} type="file" multiple className="sr-only" {...{ webkitdirectory: '' }}
                    onChange={(e) => { if (e.target.files?.length) { openFileList(e.target.files); setParams({ src: 'local' }); } }} />
                </label>}
            {src === 'drive' && root && !ENV_ROOT && auth.status !== 'signedOut' && (
              <button className="btn-ghost w-full justify-start text-xs" onClick={() => { writeStr('drive.root', null); setRoot(''); }}>{t.changeRoot}</button>
            )}
          </div>
          {provider && view === 'folder' && (
            <>
              <h2 className="label">{t.collections}</h2>
              <FolderTree folders={tree} selected={folderId} onSelect={openFolder} rootId={provider.rootId} rootName={provider.rootName} rootLink={provider.rootLink} openLabel={t.openInDrive} />
            </>
          )}
        </aside>

        <main className="min-w-0 flex-1 p-4">
          {error && <p role="alert" className="mb-3 text-red-700 dark:text-red-300">{t.error}: {error}</p>}
          {gate ? <div className="py-10">{gate}</div> : (
            <>
              {view === 'folder' && provider && (
                <nav aria-label="Ruta" className="mb-3 flex flex-wrap items-center gap-1 text-sm">
                  <button className="hover:underline" onClick={() => openFolder(provider.rootId)}>{provider.rootName}</button>
                  {crumbs.map((c) => <span key={c.id}> / <button className="hover:underline" onClick={() => openFolder(c.id)}>{c.name}</button></span>)}
                  {src === 'drive' && <a className="btn-ghost ml-2 text-xs" target="_blank" rel="noreferrer" href={crumbs.at(-1)?.webViewLink || provider.rootLink}>{t.openInDrive} ↗</a>}
                </nav>
              )}
              <div className="mb-4 flex flex-wrap items-end gap-2">
                {view === 'folder' && (
                  <>
                    <div className="min-w-[14rem] flex-1">
                      <label className="label" htmlFor="q">{t.searchLabel}</label>
                      <input id="q" type="search" className="input w-full" placeholder={t.search} value={q} onChange={(e) => setQ(e.target.value)} />
                    </div>
                    <div>
                      <label className="label" htmlFor="scope">&nbsp;</label>
                      <select id="scope" className="input" value={scope} onChange={(e) => setScope(e.target.value as 'folder' | 'all')} aria-label={t.searchLabel}>
                        <option value="folder">{t.scopeFolder}</option><option value="all">{t.scopeAll}</option>
                      </select>
                    </div>
                  </>
                )}
                <div>
                  <label className="label" htmlFor="type">{t.type}</label>
                  <select id="type" className="input" value={type} onChange={(e) => setType(e.target.value as TypeFilter)}>
                    <option value="all">{t.any}</option><option value="pdf">{t.typePdf}</option><option value="image">{t.typeImage}</option>
                    <option value="text">{t.typeText}</option><option value="folder">{t.typeFolder}</option><option value="other">{t.typeOther}</option>
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="sort">{t.sortBy}</label>
                  <div className="flex gap-1">
                    <select id="sort" className="input" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                      <option value="name">{t.sortName}</option><option value="date">{t.sortDate}</option><option value="size">{t.sortSize}</option>
                    </select>
                    <button className="btn" onClick={() => setDesc(!desc)} aria-label={desc ? '↓' : '↑'} title={desc ? '↓' : '↑'}>{desc ? '↓' : '↑'}</button>
                  </div>
                </div>
                <div className="flex gap-1" role="group" aria-label="Vista">
                  <button className="btn" aria-pressed={layout === 'grid'} onClick={() => setLayout('grid')}>▦ {t.grid}</button>
                  <button className="btn" aria-pressed={layout === 'list'} onClick={() => setLayout('list')}>☰ {t.list}</button>
                </div>
              </div>

              {!shown && <p>{t.loading}</p>}
              {shown && !shown.length && <p className="text-slate-600 dark:text-slate-300">{searching ? t.noResults : t.empty}</p>}
              {shown && shown.length > 0 && (layout === 'grid' ? (
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3" aria-label={t.library}>
                  {shown.map((e) => <FileCard key={e.origin + e.id} e={e} onOpen={() => open(e)} actions={actionsFor(e)} favorite={!e.isFolder && isFavorite(savedKey(e))} context={contextOf(e)} />)}
                </ul>
              ) : (
                <table className="w-full text-left">
                  <thead className="text-xs uppercase text-slate-600 dark:text-slate-300">
                    <tr><th className="p-2" /><th className="p-2">{t.name}</th><th className="hidden p-2 sm:table-cell">{t.type}</th><th className="hidden p-2 md:table-cell">{t.modified}</th><th className="p-2">{t.size}</th><th className="p-2" /></tr>
                  </thead>
                  <tbody>
                    {shown.map((e) => <FileRow key={e.origin + e.id} e={e} onOpen={() => open(e)} actions={actionsFor(e)} favorite={!e.isFolder && isFavorite(savedKey(e))} context={contextOf(e)} />)}
                  </tbody>
                </table>
              ))}
              {!searching && view === 'folder' && next && (
                <div className="mt-4 text-center"><button className="btn" onClick={loadMore} disabled={loadingMore}>{loadingMore ? t.loading : t.loadMore}</button></div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

/** Los favoritos y recientes guardan la referencia completa (research:/drive:/local:). */
function savedToEntry(s: Saved): Entry & { origin: 'drive' | 'local' } {
  const i = s.key.indexOf(':');
  const origin = s.key.slice(0, i);
  return { origin: (origin === 'local' ? 'local' : 'drive'), id: origin === 'research' ? s.key : s.key.slice(i + 1), name: s.name, mime: s.mime, isFolder: false, size: s.size, modified: s.modified, thumb: s.thumb, webViewLink: s.webViewLink, parentId: origin };
}
function savedKey(e: Entry) { return e.id.startsWith('research:') ? e.id : entryRef(e); }
