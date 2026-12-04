import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { formatSize, type Entry } from '../lib/types';

export function Thumb({ e, className = '' }: { e: Pick<Entry, 'name' | 'thumb' | 'isFolder'>; className?: string }) {
  const [failed, setFailed] = useState(false);
  const ext = e.isFolder ? '📁' : e.name.includes('.') ? e.name.split('.').pop()?.toUpperCase().slice(0, 5) : '•';
  return (
    <div className={`flex items-center justify-center overflow-hidden bg-slate-100 dark:bg-slate-800 ${className}`}>
      {e.thumb && !failed
        ? <img src={e.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="h-full w-full object-cover object-top" />
        : <span className="text-xs font-semibold text-slate-500 dark:text-slate-400" aria-hidden>{ext}</span>}
    </div>
  );
}

export interface Action { label: string; onClick?: () => void; href?: string }

export function ActionMenu({ actions, label }: { actions: Action[]; label: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (ev: Event) => { if (!root.current?.contains(ev.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', h);
    root.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus();
    return () => document.removeEventListener('pointerdown', h);
  }, [open]);
  const onKey = (ev: React.KeyboardEvent) => {
    const items = [...(root.current?.querySelectorAll<HTMLElement>('[role=menuitem]') || [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (ev.key === 'Escape') { setOpen(false); root.current?.querySelector<HTMLButtonElement>('button')?.focus(); }
    if (ev.key === 'ArrowDown') { ev.preventDefault(); items[(i + 1) % items.length]?.focus(); }
    if (ev.key === 'ArrowUp') { ev.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
  };
  const cls = 'block w-full px-3 py-1.5 text-left text-sm hover:bg-slate-100 focus:bg-slate-100 dark:hover:bg-slate-800 dark:focus:bg-slate-800';
  return (
    <div ref={root} className="relative" onKeyDown={onKey}>
      <button className="btn-ghost" aria-haspopup="menu" aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen(!open)}>⋯</button>
      {open && (
        <ul role="menu" className="absolute right-0 z-20 mt-1 w-56 rounded-md border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
          {actions.map((a) => (
            <li key={a.label} role="none">
              {a.href
                ? <a role="menuitem" href={a.href} target="_blank" rel="noreferrer" className={cls} onClick={() => setOpen(false)}>{a.label} ↗</a>
                : <button role="menuitem" className={cls} onClick={() => { setOpen(false); a.onClick?.(); }}>{a.label}</button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface CardProps { e: Entry; onOpen: () => void; actions: Action[]; favorite: boolean; context?: string }
const date = (s?: string) => (s ? new Date(s).toLocaleDateString() : '');

export function FileCard({ e, onOpen, actions, favorite, context }: CardProps) {
  const { t } = useI18n();
  return (
    <li className="group relative flex flex-col rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900" data-entry={e.id}>
      <button onClick={onOpen} className="block" aria-label={`${t.open}: ${e.name}`}><Thumb e={e} className="aspect-[3/4] w-full rounded-t-lg" /></button>
      <div className="flex items-start gap-1 p-2">
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 break-words font-serif text-sm font-semibold leading-snug" title={e.name}>{favorite ? '★ ' : ''}{e.name}</p>
          <p className="truncate text-xs text-slate-600 dark:text-slate-400">{e.isFolder ? '' : `${formatSize(e.size)} · `}{date(e.modified)}</p>
          {context && <p className="truncate text-xs text-slate-500">{context}</p>}
        </div>
        <ActionMenu actions={actions} label={`${t.actions}: ${e.name}`} />
      </div>
    </li>
  );
}

export function FileRow({ e, onOpen, actions, favorite, context }: CardProps) {
  const { t } = useI18n();
  return (
    <tr className="border-b border-slate-200 dark:border-slate-800" data-entry={e.id}>
      <td className="p-2"><Thumb e={e} className="h-12 w-9 rounded" /></td>
      <td className="p-2">
        <button className="text-left font-serif font-semibold hover:underline" onClick={onOpen} aria-label={`${t.open}: ${e.name}`}>{favorite ? '★ ' : ''}{e.name}</button>
        {context && <div className="text-xs text-slate-500">{context}</div>}
      </td>
      <td className="hidden p-2 text-sm text-slate-600 dark:text-slate-400 sm:table-cell">{e.isFolder ? '—' : e.mime.split('/').pop()?.replace('vnd.google-apps.', '')}</td>
      <td className="hidden p-2 text-sm md:table-cell">{date(e.modified)}</td>
      <td className="p-2 text-sm tabular-nums">{e.isFolder ? '' : formatSize(e.size)}</td>
      <td className="p-2"><ActionMenu actions={actions} label={`${t.actions}: ${e.name}`} /></td>
    </tr>
  );
}
