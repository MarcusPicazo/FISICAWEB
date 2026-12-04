import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { fileUrl } from '../lib/data';
import { formatSize, kindOf, type LibFile } from '../lib/types';

/** Miniatura con carga diferida: pide la URL solo cuando la tarjeta entra en pantalla. */
export function Thumb({ f, className = '' }: { f: LibFile; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!f.thumbPath || !ref.current) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { io.disconnect(); fileUrl(f.thumbPath!).then(setSrc).catch(() => {}); }
    }, { rootMargin: '300px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [f.thumbPath]);
  const ext = f.fileName.split('.').pop()?.toUpperCase();
  return (
    <div ref={ref} className={`flex items-center justify-center overflow-hidden bg-slate-100 dark:bg-slate-800 ${className}`}>
      {src ? <img src={src} alt="" loading="lazy" className="h-full w-full object-cover object-top" />
        : <span className="text-xs font-semibold text-slate-500 dark:text-slate-400" aria-hidden>{ext}</span>}
    </div>
  );
}

export interface Action { label: string; onClick: () => void; danger?: boolean }

export function ActionMenu({ actions, label }: { actions: Action[]; label: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: Event) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', h);
    root.current?.querySelector<HTMLButtonElement>('[role=menuitem]')?.focus();
    return () => document.removeEventListener('pointerdown', h);
  }, [open]);
  const onKey = (e: React.KeyboardEvent) => {
    const items = [...(root.current?.querySelectorAll<HTMLButtonElement>('[role=menuitem]') || [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') { setOpen(false); root.current?.querySelector<HTMLButtonElement>('button')?.focus(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
  };
  return (
    <div ref={root} className="relative" onKeyDown={onKey}>
      <button className="btn-ghost" aria-haspopup="menu" aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen(!open)}>⋯</button>
      {open && (
        <ul role="menu" className="absolute right-0 z-20 mt-1 w-60 rounded-md border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
          {actions.map((a) => (
            <li key={a.label} role="none">
              <button role="menuitem" className={`block w-full px-3 py-1.5 text-left text-sm hover:bg-slate-100 focus:bg-slate-100 dark:hover:bg-slate-800 dark:focus:bg-slate-800 ${a.danger ? 'text-red-700 dark:text-red-300' : ''}`}
                onClick={() => { setOpen(false); a.onClick(); }}>{a.label}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface CardProps { f: LibFile; selected: boolean; onToggle: () => void; onOpen: () => void; actions: Action[]; favorite: boolean }

export function FileCard({ f, selected, onToggle, onOpen, actions, favorite }: CardProps) {
  const { t } = useI18n();
  return (
    <li className={`group relative flex flex-col rounded-lg border bg-white dark:bg-slate-900 ${selected ? 'border-blue-600 ring-2 ring-blue-600/40 dark:border-blue-300' : 'border-slate-200 dark:border-slate-700'}`}
      draggable onDragStart={(e) => e.dataTransfer.setData('application/x-lib-files', JSON.stringify([f.id]))}>
      <button onClick={onOpen} className="block" aria-label={`${t.open}: ${f.title}`}><Thumb f={f} className="aspect-[3/4] w-full rounded-t-lg" /></button>
      <div className="flex items-start gap-1 p-2">
        <input type="checkbox" className="mt-1" checked={selected} onChange={onToggle} aria-label={`${f.title}`} />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 font-serif text-sm font-semibold leading-snug" title={f.title}>{favorite ? '★ ' : ''}{f.title}</p>
          <p className="truncate text-xs text-slate-600 dark:text-slate-300">{f.authors.join(', ') || '—'}{f.year ? ` · ${f.year}` : ''}</p>
          <p className="text-xs text-slate-600 dark:text-slate-400">{formatSize(f.size)}{f.pages ? ` · ${f.pages} p.` : ''} · {f.visibility === 'public' ? `🌐 ${t.public}` : `🔒 ${t.private}`}</p>
        </div>
        <ActionMenu actions={actions} label={`${t.actions}: ${f.title}`} />
      </div>
    </li>
  );
}

export function FileRow({ f, selected, onToggle, onOpen, actions, favorite }: CardProps) {
  const { t } = useI18n();
  return (
    <tr className={`border-b border-slate-200 dark:border-slate-800 ${selected ? 'bg-blue-50 dark:bg-blue-950/40' : ''}`}
      draggable onDragStart={(e) => e.dataTransfer.setData('application/x-lib-files', JSON.stringify([f.id]))}>
      <td className="p-2"><input type="checkbox" checked={selected} onChange={onToggle} aria-label={f.title} /></td>
      <td className="p-2"><Thumb f={f} className="h-12 w-9 rounded" /></td>
      <td className="p-2"><button className="text-left font-serif font-semibold hover:underline" onClick={onOpen}>{favorite ? '★ ' : ''}{f.title}</button>
        <div className="text-xs text-slate-600 dark:text-slate-400">{f.tags.join(' · ')}</div></td>
      <td className="hidden p-2 text-sm md:table-cell">{f.authors.join(', ')}</td>
      <td className="hidden p-2 text-sm sm:table-cell">{f.year ?? ''}</td>
      <td className="hidden p-2 text-sm lg:table-cell">{f.language}</td>
      <td className="hidden p-2 text-sm lg:table-cell">{f.uploadedAt?.toDate().toLocaleDateString() ?? ''}</td>
      <td className="p-2 text-sm tabular-nums">{formatSize(f.size)}</td>
      <td className="p-2 text-sm">{f.visibility === 'public' ? `🌐 ${t.public}` : `🔒 ${t.private}`}</td>
      <td className="p-2"><ActionMenu actions={actions} label={`${t.actions}: ${f.title}`} /></td>
    </tr>
  );
}
export { kindOf };
