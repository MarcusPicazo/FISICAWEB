import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { toEntry } from '../lib/drive';
import { qEscape } from '../lib/drive';
import { driveJSON, useAuth } from '../lib/google';
import { getLocalIndex } from '../lib/local';
import { loadResearch, pickLang, type Article } from '../lib/research';
import { getFavorites, getRecents } from '../lib/store';
import { entryRef, type Entry } from '../lib/types';

interface Item { key: string; label: string; hint?: string }

/** Selector para "Cambiar archivo": mis artículos, recientes, favoritos, Drive y carpeta local. */
export function FilePicker({ onPick, onClose }: { onPick: (ref: string) => void; onClose: () => void }) {
  const { t, lang } = useI18n();
  const auth = useAuth();
  const [q, setQ] = useState('');
  const [articles, setArticles] = useState<Article[]>([]);
  const [drive, setDrive] = useState<Entry[] | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  useEffect(() => { dlg.current?.showModal(); loadResearch().then((r) => setArticles(r.articles)).catch(() => {}); }, []);

  const s = q.trim().toLowerCase();
  useEffect(() => {
    setDrive(null);
    if (auth.status !== 'signedIn' || s.length < 2) return;
    let off = false;
    const tm = setTimeout(() => {
      const p = new URLSearchParams({ q: `name contains '${qEscape(s)}' and trashed=false and mimeType != 'application/vnd.google-apps.folder'`, pageSize: '50', fields: 'files(id,name,mimeType,size,modifiedTime,webViewLink,parents)' });
      driveJSON<{ files: Parameters<typeof toEntry>[0][] }>(`/files?${p}&supportsAllDrives=true&includeItemsFromAllDrives=true`)
        .then((r) => !off && setDrive(r.files.map((f) => toEntry(f)))).catch(() => !off && setDrive([]));
    }, 300);
    return () => { off = true; clearTimeout(tm); };
  }, [s, auth.status]);

  const match = (x: Item) => !s || (x.label + ' ' + (x.hint || '')).toLowerCase().includes(s);
  const groups: { title: string; items: Item[] }[] = [
    { title: t.myArticles, items: articles.flatMap((a) => (['en', 'es'] as const).filter((l) => a.files[l]).map((l) => ({ key: `research:${a.id}:${l}`, label: pickLang(a.title, l === 'en' ? 'en' : 'es'), hint: l.toUpperCase() }))) },
    { title: t.favorites, items: getFavorites().map((f) => ({ key: f.key, label: f.name, hint: f.key.split(':')[0] })) },
    { title: t.recents, items: getRecents().slice(0, 15).map((f) => ({ key: f.key, label: f.name, hint: f.key.split(':')[0] })) },
    { title: t.drive, items: (drive || []).map((e) => ({ key: entryRef(e), label: e.name, hint: 'drive' })) },
    { title: t.localFolder, items: (getLocalIndex()?.files || []).filter((f) => s.length >= 2 && f.entry.name.toLowerCase().includes(s)).slice(0, 50).map((f) => ({ key: entryRef(f.entry), label: f.entry.name, hint: f.entry.id })) },
  ].map((g) => ({ ...g, items: g.items.filter(match) })).filter((g) => g.items.length);
  void lang;

  return (
    <dialog ref={dlg} onClose={onClose} aria-labelledby="fp-title"
      className="w-[min(40rem,95vw)] rounded-lg bg-white p-0 text-slate-900 shadow-xl backdrop:bg-black/50 dark:bg-slate-900 dark:text-slate-100">
      <div className="flex items-center gap-2 border-b border-slate-200 p-3 dark:border-slate-700">
        <h2 id="fp-title" className="flex-1 text-lg">{t.chooseFile}</h2>
        <button className="btn-ghost" onClick={() => dlg.current?.close()} aria-label={t.close}>✕</button>
      </div>
      <div className="p-3">
        <input autoFocus type="search" aria-label={t.searchLabel} className="input w-full" placeholder={auth.status === 'signedIn' ? t.searchDrive : t.search} value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="mt-2 max-h-[60vh] overflow-auto">
          {groups.map((g) => (
            <section key={g.title} className="mb-2">
              <h3 className="label mt-2">{g.title}</h3>
              <ul>
                {g.items.map((f) => (
                  <li key={g.title + f.key}>
                    <button className="w-full rounded px-2 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => { onPick(f.key); dlg.current?.close(); }}>
                      <span className="font-medium">{f.label}</span>
                      {f.hint && <span className="ml-2 text-xs text-slate-600 dark:text-slate-300">{f.hint}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {!groups.length && <p className="p-2 text-sm">{s.length >= 2 && drive === null && auth.status === 'signedIn' ? t.loading : t.noResults}</p>}
        </div>
      </div>
    </dialog>
  );
}
