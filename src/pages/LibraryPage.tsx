import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Header } from '../components/Header';
import { FileCard, FileRow, type Action } from '../components/FileCard';
import { FolderTree, descendants, pathTo } from '../components/FolderTree';
import { useI18n } from '../i18n';
import {
  closeLocal, getLocalIndex, localProvider, onLocalChange, openDirectory, openFileList, reopenSavedFolder,
  savedFolderName, supportsDirectoryPicker, supportsFolderInput,
} from '../lib/local';
import type { Provider } from '../lib/provider';
import { loadResearch, pickLang, type Article } from '../lib/research';
import { getFavorites, getRecents, isFavorite, readStr, toggleFavorite, writeStr, type Saved } from '../lib/store';
import { entryRef, kindOf, type Entry, type FolderNode } from '../lib/types';

type View = 'library' | 'favorites' | 'recents';
type TypeFilter = 'all' | 'pdf' | 'image' | 'text' | 'folder' | 'other';
type Sort = 'name' | 'date' | 'size';

function useStoreVersion() {
  const [v, setV] = useState(0);
  useEffect(() => { const h = () => setV((x) => x + 1); window.addEventListener('store', h); return () => window.removeEventListener('store', h); }, []);
  return v;
}

export default function LibraryPage() {
  const { t, lang } = useI18n();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const view: View = params.get('vista') === 'favorites' ? 'favorites' : params.get('vista') === 'recents' ? 'recents' : 'library';
  const [provider, setProvider] = useState<Provider | null>(null);
  const [tree, setTree] = useState<FolderNode[]>([]);
  const [articles, setArticles] = useState<Article[] | null>(null);
  const [savedName, setSavedName] = useState<string | null>(null);
  const [localV, setLocalV] = useState(0);
  useEffect(() => onLocalChange(() => setLocalV((v) => v + 1)), []);
  useStoreVersion();

  const set = useCallback((fn: (p: URLSearchParams) => void) => setParams((prev) => { const p = new URLSearchParams(prev); fn(p); return p; }), [setParams]);

  useEffect(() => { loadResearch().then((r) => setArticles(r.articles)).catch(() => setArticles([])); }, []);
  // Carpeta recordada: se reabre sola si el navegador conserva el permiso; si no, se ofrece un botón.
  useEffect(() => {
    savedFolderName().then(setSavedName);
    reopenSavedFolder(false);
  }, []);
  useEffect(() => {
    const p = localProvider();
    setProvider(p); setTree([]);
    p?.loadTree().then(setTree);
  }, [localV]);

  const folderId = params.get('carpeta') || provider?.rootId || '';
  const [q, setQ] = useState('');
  const [scope, setScope] = useState<'folder' | 'all'>('folder');
  const [type, setType] = useState<TypeFilter>('all');
  const [sort, setSort] = useState<Sort>(() => (readStr('lib.sort') as Sort) || 'name');
  const [desc, setDesc] = useState(false);
  const [layout, setLayout] = useState<'grid' | 'list'>(() => (readStr('lib.layout') === 'list' ? 'list' : 'grid'));
  useEffect(() => { writeStr('lib.layout', layout); writeStr('lib.sort', sort); }, [layout, sort]);

  // Contenido de la carpeta local actual.
  const [items, setItems] = useState<Entry[] | null>(null);
  useEffect(() => {
    let off = false;
    setItems(null);
    if (!provider || !folderId) return;
    provider.list(folderId).then((r) => { if (!off) setItems(r.items); });
    return () => { off = true; };
  }, [provider, folderId]);

  // Búsqueda por nombre, en la carpeta actual o en toda la carpeta local.
  const [results, setResults] = useState<Entry[] | null>(null);
  useEffect(() => {
    const s = q.trim();
    setResults(null);
    if (!provider || s.length < 2) return;
    let off = false;
    const ids = scope === 'all' ? [provider.rootId, ...descendants(tree, null)] : [folderId];
    provider.search(s, ids).then((r) => !off && setResults(r));
    return () => { off = true; };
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
    const last = new URLSearchParams(sessionStorage.getItem('lastViewer') || '');
    if (!side || side === 'left') {
      if (side === 'left' && last.get('der')) { last.set('izq', key); last.delete('pi'); nav(`/ver?${last}`); return; }
      nav(`/ver?izq=${encodeURIComponent(key)}`); return;
    }
    if (!last.get('izq')) { nav(`/ver?izq=${encodeURIComponent(key)}`); return; }
    last.set('der', key); last.delete('pd');
    nav(`/ver?${last}`);
  };
  const fileActions = (key: string, e: Pick<Entry, 'name' | 'mime' | 'size' | 'modified' | 'thumb'>): Action[] => [
    { label: t.openLeft, onClick: () => openFile(key, 'left') }, { label: t.openRight, onClick: () => openFile(key, 'right') },
    { label: isFavorite(key) ? t.unfavorite : t.favorite, onClick: () => toggleFavorite({ key, name: e.name, mime: e.mime, size: e.size, modified: e.modified, thumb: e.thumb }) },
  ];
  const open = (e: Entry) => (e.isFolder ? openFolder(e.id) : openFile(entryRef(e)));
  const actionsFor = (e: Entry): Action[] => [{ label: t.open, onClick: () => open(e) }, ...(e.isFolder ? [] : fileActions(entryRef(e), e))];
  const contextOf = (e: Entry) => (searching && scope === 'all' && e.parentId ? (pathTo(tree, e.parentId).map((f) => f.name).join(' / ') || provider?.rootName) : undefined);

  // ---- Carpeta local ----
  const onFiles = (input: HTMLInputElement) => {
    const list = input.files ? Array.from(input.files) : [];
    // Se vacía el input: así se puede volver a elegir lo mismo y el navegador no guarda
    // la lista de archivos en el historial de la pestaña.
    input.value = '';
    if (list.length) { openFileList(list, t.localFolder); set((p) => { p.delete('carpeta'); p.delete('vista'); }); }
  };
  const openLocal = async () => { if (await openDirectory()) { setSavedName(getLocalIndex()?.name ?? null); set((p) => { p.delete('carpeta'); p.delete('vista'); }); } };
  const reopen = async () => { await reopenSavedFolder(true); };
  const pickers = supportsDirectoryPicker() ? (
    <div className="flex flex-wrap gap-2">
      {savedName && !provider && <button className="btn-primary" onClick={reopen}>↻ {t.reopenFolder.replace('{name}', savedName)}</button>}
      <button className={savedName && !provider ? 'btn' : provider ? 'btn' : 'btn-primary'} onClick={openLocal}>💻 {provider ? t.changeFolder : t.openLocal}</button>
    </div>
  ) : (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <label className="btn-primary cursor-pointer">📄 {t.openLocalFiles}
          <input type="file" multiple className="sr-only" data-testid="local-files" onChange={(e) => onFiles(e.target)} />
        </label>
        {supportsFolderInput() && (
          <label className="btn cursor-pointer">📁 {t.openLocalDir}
            <input type="file" multiple className="sr-only" data-testid="local-dir" {...{ webkitdirectory: '' }} onChange={(e) => onFiles(e.target)} />
          </label>
        )}
      </div>
      <p className="text-sm text-slate-600 dark:text-slate-300">{t.fallbackHint}</p>
    </div>
  );

  const typeSelect = (
    <div>
      <label className="label" htmlFor="type">{t.type}</label>
      <select id="type" className="input" value={type} onChange={(e) => setType(e.target.value as TypeFilter)}>
        <option value="all">{t.any}</option><option value="pdf">{t.typePdf}</option><option value="image">{t.typeImage}</option>
        <option value="text">{t.typeText}</option><option value="folder">{t.typeFolder}</option><option value="other">{t.typeOther}</option>
      </select>
    </div>
  );
  const layoutToggle = (
    <div className="flex gap-1" role="group" aria-label="Vista">
      <button className="btn" aria-pressed={layout === 'grid'} onClick={() => setLayout('grid')}>▦ {t.grid}</button>
      <button className="btn" aria-pressed={layout === 'list'} onClick={() => setLayout('list')}>☰ {t.list}</button>
    </div>
  );
  const listing = (
    <>
      {!shown && <p>{t.loading}</p>}
      {shown && !shown.length && <p className="text-slate-600 dark:text-slate-300">{searching ? t.noResults : t.empty}</p>}
      {shown && shown.length > 0 && (layout === 'grid' ? (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3" aria-label={view === 'library' ? t.localFolder : view === 'favorites' ? t.favorites : t.recents}>
          {shown.map((e) => <FileCard key={e.origin + e.id} e={e} onOpen={() => open(e)} actions={actionsFor(e)} favorite={!e.isFolder && isFavorite(entryRef(e))} context={contextOf(e)} />)}
        </ul>
      ) : (
        <table className="w-full text-left">
          <thead className="text-xs uppercase text-slate-600 dark:text-slate-300">
            <tr><th className="p-2" /><th className="p-2">{t.name}</th><th className="hidden p-2 sm:table-cell">{t.type}</th><th className="hidden p-2 md:table-cell">{t.modified}</th><th className="p-2">{t.size}</th><th className="p-2" /></tr>
          </thead>
          <tbody>
            {shown.map((e) => <FileRow key={e.origin + e.id} e={e} onOpen={() => open(e)} actions={actionsFor(e)} favorite={!e.isFolder && isFavorite(entryRef(e))} context={contextOf(e)} />)}
          </tbody>
        </table>
      ))}
    </>
  );

  const tabs: { id: string; label: string; active: boolean; go: () => void }[] = [
    { id: 'lib', label: `📚 ${t.library}`, active: view === 'library', go: () => set((p) => p.delete('vista')) },
    { id: 'fav', label: `★ ${t.favorites}`, active: view === 'favorites', go: () => set((p) => p.set('vista', 'favorites')) },
    { id: 'rec', label: `🕘 ${t.recents}`, active: view === 'recents', go: () => set((p) => p.set('vista', 'recents')) },
  ];
  const crumbs = provider ? pathTo(tree, folderId) : [];
  const sorted = [...(articles || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="w-full shrink-0 border-b border-slate-200 p-3 dark:border-slate-800 md:w-72 md:border-b-0 md:border-r">
          <nav aria-label={t.library} className="mb-3 flex flex-wrap gap-1 md:flex-col">
            {tabs.map((b) => (
              <button key={b.id} className={`btn-ghost justify-start ${b.active ? 'bg-slate-200 font-semibold dark:bg-slate-700' : ''}`} aria-current={b.active ? 'page' : undefined} onClick={b.go}>{b.label}</button>
            ))}
          </nav>
          {provider && view === 'library' && (
            <div className="hidden md:block">
              <h2 className="label">{t.collections}</h2>
              <FolderTree folders={tree} selected={folderId} onSelect={openFolder} rootId={provider.rootId} rootName={provider.rootName} />
            </div>
          )}
        </aside>

        <main className="min-w-0 flex-1 p-4">
          {view !== 'library' ? (
            <section aria-labelledby="saved-title">
              <h2 id="saved-title" className="mb-4 text-2xl">{view === 'favorites' ? t.favorites : t.recents}</h2>
              <div className="mb-4 flex flex-wrap items-end gap-2">{typeSelect}{layoutToggle}</div>
              {listing}
            </section>
          ) : (
            <>
              <section aria-labelledby="sec-articles" className="mb-10">
                <h2 id="sec-articles" className="text-2xl">{t.myArticles}</h2>
                <p className="mb-4 text-sm text-slate-600 dark:text-slate-300">{t.articlesHint}</p>
                {!articles && <p>{t.loading}</p>}
                {articles && !articles.length && <p className="text-slate-600 dark:text-slate-300">{t.researchMissing}</p>}
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3" aria-label={t.myArticles}>
                  {sorted.map((a) => {
                    const fl: 'en' | 'es' = a.files[lang] ? lang : a.files.en ? 'en' : 'es';
                    const langs = (['en', 'es'] as const).filter((l) => a.files[l]);
                    const e: Entry = { origin: 'research', id: `${a.id}:${fl}`, name: pickLang(a.title, lang), mime: 'application/pdf', isFolder: false, thumb: a.covers?.[fl] };
                    const actions: Action[] = [
                      ...langs.map((l) => ({ label: t.readLang.replace('{lang}', l.toUpperCase()), onClick: () => openFile(`research:${a.id}:${l}`) })),
                      ...(langs.length === 2 ? [{ label: t.readSideBySide, onClick: () => nav(`/ver?izq=research:${a.id}:en&der=research:${a.id}:es`) }] : []),
                      ...fileActions(entryRef(e), e),
                    ];
                    return <FileCard key={a.id} e={e} onOpen={() => openFile(entryRef(e))} actions={actions} favorite={isFavorite(entryRef(e))}
                      context={[langs.map((l) => l.toUpperCase()).join(' · '), a.version && `${t.version} ${a.version}`].filter(Boolean).join(' · ')} />;
                  })}
                </ul>
              </section>

              <section aria-labelledby="sec-local">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <h2 id="sec-local" className="text-2xl">{t.localFolder}</h2>
                  {provider && <span className="text-slate-600 dark:text-slate-300">· {provider.rootName}</span>}
                </div>
                <p className="mb-4 text-sm text-slate-600 dark:text-slate-300">🔒 {t.localHint}</p>
                {!provider ? (
                  <div className="space-y-3 py-4">
                    <p>{t.localIntro}</p>
                    {pickers}
                  </div>
                ) : (
                  <>
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                      <nav aria-label="Ruta" className="flex flex-1 flex-wrap items-center gap-1 text-sm">
                        <button className="hover:underline" onClick={() => openFolder(provider.rootId)}>{provider.rootName}</button>
                        {crumbs.map((c) => <span key={c.id}> / <button className="hover:underline" onClick={() => openFolder(c.id)}>{c.name}</button></span>)}
                      </nav>
                      {supportsDirectoryPicker() ? pickers : null}
                      <button className="btn-ghost text-sm" onClick={() => { closeLocal(); set((p) => p.delete('carpeta')); }}>{t.closeFolder}</button>
                    </div>
                    <details className="mb-3 md:hidden">
                      <summary className="cursor-pointer text-sm font-semibold">{t.collections}</summary>
                      <FolderTree folders={tree} selected={folderId} onSelect={openFolder} rootId={provider.rootId} rootName={provider.rootName} />
                    </details>
                    <div className="mb-4 flex flex-wrap items-end gap-2">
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
                      {typeSelect}
                      <div>
                        <label className="label" htmlFor="sort">{t.sortBy}</label>
                        <div className="flex gap-1">
                          <select id="sort" className="input" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                            <option value="name">{t.sortName}</option><option value="date">{t.sortDate}</option><option value="size">{t.sortSize}</option>
                          </select>
                          <button className="btn" onClick={() => setDesc(!desc)} aria-label={desc ? '↓' : '↑'} title={desc ? '↓' : '↑'}>{desc ? '↓' : '↑'}</button>
                        </div>
                      </div>
                      {layoutToggle}
                    </div>
                    {listing}
                  </>
                )}
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

/** Los favoritos y recientes guardan la referencia completa (research:<id>:<lang> o local:<ruta>). */
function savedToEntry(s: Saved): Entry {
  const i = s.key.indexOf(':');
  const origin = s.key.slice(0, i) === 'research' ? 'research' : 'local';
  return { origin, id: s.key.slice(i + 1), name: s.name, mime: s.mime, isFolder: false, size: s.size, modified: s.modified, thumb: s.thumb };
}
