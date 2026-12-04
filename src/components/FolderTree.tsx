import { useState } from 'react';
import type { FolderNode } from '../lib/types';

export function childrenOf(folders: FolderNode[], parentId: string | null) {
  return folders.filter((f) => f.parentId === parentId).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}
export function descendants(folders: FolderNode[], id: string | null): string[] {
  const out: string[] = [];
  for (const c of folders.filter((f) => f.parentId === id)) out.push(c.id, ...descendants(folders, c.id));
  return out;
}
/** Cadena de carpetas desde la raíz (sin incluirla) hasta id. */
export function pathTo(folders: FolderNode[], id: string): FolderNode[] {
  const parts: FolderNode[] = []; let cur = folders.find((f) => f.id === id);
  while (cur) { parts.unshift(cur); cur = folders.find((f) => f.id === cur!.parentId); }
  return parts;
}

interface Props { folders: FolderNode[]; selected: string | null; onSelect: (id: string) => void; openLabel?: string }

export function FolderTree({ folders, selected, onSelect, openLabel, rootId, rootName, rootLink }: Props & { rootId: string; rootName: string; rootLink?: string }) {
  const open = new Set(selected ? pathTo(folders, selected).map((f) => f.id) : []);
  return (
    <ul role="tree" aria-label="Carpetas">
      <li role="treeitem" aria-selected={selected === rootId} aria-expanded>
        <Row name={rootName} active={selected === rootId} onClick={() => onSelect(rootId)} link={rootLink} openLabel={openLabel} depth={0} />
        <ul role="group">
          {childrenOf(folders, null).map((f) => <Node key={f.id} f={f} depth={1} initiallyOpen={open.has(f.id)} {...{ folders, selected, onSelect, openLabel }} />)}
        </ul>
      </li>
    </ul>
  );
}

function Row({ name, active, onClick, link, openLabel, depth, toggle }: { name: string; active: boolean; onClick: () => void; link?: string; openLabel?: string; depth: number; toggle?: React.ReactNode }) {
  return (
    <div className={`group flex items-center rounded ${active ? 'bg-blue-100 dark:bg-blue-900/50' : ''}`} style={{ paddingLeft: depth * 12 }}>
      <span className="w-5 shrink-0 text-center">{toggle}</span>
      <button className="flex-1 truncate py-1 pr-1 text-left text-sm" onClick={onClick} title={name} aria-current={active ? 'true' : undefined}>📁 {name}</button>
      {link && <a href={link} target="_blank" rel="noreferrer" className="px-1 text-xs text-slate-500 opacity-0 group-hover:opacity-100 focus:opacity-100" title={openLabel} aria-label={`${openLabel}: ${name}`}>↗</a>}
    </div>
  );
}

function Node({ f, depth, folders, selected, onSelect, openLabel, initiallyOpen }: Props & { f: FolderNode; depth: number; initiallyOpen: boolean }) {
  const kids = childrenOf(folders, f.id);
  const [open, setOpen] = useState(initiallyOpen);
  const isOpen = open || initiallyOpen;
  return (
    <li role="treeitem" aria-expanded={kids.length ? isOpen : undefined} aria-selected={selected === f.id}>
      <Row name={f.name} active={selected === f.id} onClick={() => { onSelect(f.id); setOpen(true); }} link={f.webViewLink} openLabel={openLabel} depth={depth}
        toggle={kids.length ? <button className="text-xs text-slate-500" aria-label={isOpen ? '−' : '+'} onClick={() => setOpen(!isOpen)}>{isOpen ? '▾' : '▸'}</button> : null} />
      {isOpen && kids.length > 0 && (
        <ul role="group">{kids.map((k) => <Node key={k.id} f={k} depth={depth + 1} initiallyOpen={false} {...{ folders, selected, onSelect, openLabel }} />)}</ul>
      )}
    </li>
  );
}
