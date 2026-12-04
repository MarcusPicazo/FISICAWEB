import { useState } from 'react';
import { useI18n } from '../i18n';
import type { Folder } from '../lib/types';

export function childrenOf(folders: Folder[], parentId: string | null) {
  return folders.filter((f) => f.parentId === parentId).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}
export function descendants(folders: Folder[], id: string): string[] {
  const out = [id];
  for (const c of folders.filter((f) => f.parentId === id)) out.push(...descendants(folders, c.id));
  return out;
}
export function folderPath(folders: Folder[], id: string): string {
  const parts: string[] = []; let cur = folders.find((f) => f.id === id);
  while (cur) { parts.unshift(cur.name); cur = folders.find((f) => f.id === cur!.parentId); }
  return parts.join(' / ');
}

interface Props {
  folders: Folder[]; selected: string | null; onSelect: (id: string) => void; counts: Map<string, number>;
  onDropFiles?: (folderId: string, ids: string[]) => void;
}
export function FolderTree({ folders, selected, onSelect, counts, onDropFiles }: Props) {
  return <ul role="tree" aria-label="Carpetas">{childrenOf(folders, null).map((f) => <Node key={f.id} f={f} depth={0} {...{ folders, selected, onSelect, counts, onDropFiles }} />)}</ul>;
}

function Node({ f, depth, folders, selected, onSelect, counts, onDropFiles }: Props & { f: Folder; depth: number }) {
  const { lang } = useI18n();
  const kids = childrenOf(folders, f.id);
  const [open, setOpen] = useState(true);
  const [over, setOver] = useState(false);
  return (
    <li role="treeitem" aria-expanded={kids.length ? open : undefined} aria-selected={selected === f.id}>
      <div className={`flex items-center rounded ${selected === f.id ? 'bg-blue-100 dark:bg-blue-900/50' : ''} ${over ? 'ring-2 ring-blue-500' : ''}`}
        style={{ paddingLeft: depth * 12 }}
        onDragOver={(e) => { if (e.dataTransfer.types.includes('application/x-lib-files')) { e.preventDefault(); setOver(true); } }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { setOver(false); const d = e.dataTransfer.getData('application/x-lib-files'); if (d) { e.preventDefault(); onDropFiles?.(f.id, JSON.parse(d)); } }}>
        <button className="w-5 text-xs text-slate-500" tabIndex={-1} aria-hidden onClick={() => setOpen(!open)}>{kids.length ? (open ? '▾' : '▸') : ''}</button>
        <button className="flex-1 truncate py-1 pr-2 text-left text-sm" onClick={() => onSelect(f.id)} title={f.name}>
          {lang === 'en' && f.id === 'mis-articulos' ? 'My articles' : f.name}
          <span className="ml-1 text-xs text-slate-500 dark:text-slate-400">{counts.get(f.id) || ''}</span>
        </button>
      </div>
      {open && kids.length > 0 && (
        <ul role="group">{kids.map((k) => <Node key={k.id} f={k} depth={depth + 1} {...{ folders, selected, onSelect, counts, onDropFiles }} />)}</ul>
      )}
    </li>
  );
}

export function FolderSelect({ folders, value, onChange, id }: { folders: Folder[]; value: string; onChange: (v: string) => void; id?: string }) {
  const opts: { id: string; label: string }[] = [];
  const walk = (p: string | null, d: number) => childrenOf(folders, p).forEach((f) => { opts.push({ id: f.id, label: `${'  '.repeat(d)}${d ? '└ ' : ''}${f.name}` }); walk(f.id, d + 1); });
  walk(null, 0);
  return (
    <select id={id} className="input w-full font-mono" value={value} onChange={(e) => onChange(e.target.value)}>
      {opts.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
    </select>
  );
}
