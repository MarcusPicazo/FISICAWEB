import { useEffect, useMemo, useRef, useState } from 'react';
import { useFiles } from '../lib/data';
import { useAuth } from '../lib/auth';
import { useI18n } from '../i18n';

export function FilePicker({ onPick, onClose }: { onPick: (id: string) => void; onClose: () => void }) {
  const { t } = useI18n();
  const { isAdmin } = useAuth();
  const { files } = useFiles(isAdmin);
  const [q, setQ] = useState('');
  const dlg = useRef<HTMLDialogElement>(null);
  useEffect(() => { dlg.current?.showModal(); }, []);
  const list = useMemo(() => (files || [])
    .filter((f) => !f.trashed && (f.title + ' ' + f.authors.join(' ') + ' ' + f.fileName).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.title.localeCompare(b.title)).slice(0, 200), [files, q]);
  return (
    <dialog ref={dlg} onClose={onClose} aria-labelledby="fp-title"
      className="w-[min(40rem,95vw)] rounded-lg bg-white p-0 text-slate-900 shadow-xl backdrop:bg-black/50 dark:bg-slate-900 dark:text-slate-100">
      <div className="flex items-center gap-2 border-b border-slate-200 p-3 dark:border-slate-700">
        <h2 id="fp-title" className="flex-1 text-lg">{t.chooseFile}</h2>
        <button className="btn-ghost" onClick={() => dlg.current?.close()} aria-label={t.close}>✕</button>
      </div>
      <div className="p-3">
        <input autoFocus type="search" aria-label={t.searchLabel} className="input w-full" placeholder={t.search} value={q} onChange={(e) => setQ(e.target.value)} />
        {!isAdmin && <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{t.publicOnlyHint}</p>}
        <ul className="mt-2 max-h-[60vh] overflow-auto">
          {list.map((f) => (
            <li key={f.id}>
              <button className="w-full rounded px-2 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => { onPick(f.id); dlg.current?.close(); }}>
                <span className="font-medium">{f.title}</span>
                <span className="ml-2 text-xs text-slate-600 dark:text-slate-300">{f.authors.join(', ')} {f.year ?? ''}</span>
              </button>
            </li>
          ))}
          {files && !list.length && <li className="p-2 text-sm">{t.noResults}</li>}
        </ul>
      </div>
    </dialog>
  );
}
