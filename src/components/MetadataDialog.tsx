import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { listVersions, updateFile } from '../lib/data';
import { formatSize, type FileVersion, type Folder, type LibFile } from '../lib/types';
import { Dialog } from './Dialog';
import { FolderSelect } from './FolderTree';

export function MetadataDialog({ file, folders, onClose }: { file: LibFile; folders: Folder[]; onClose: () => void }) {
  const { t } = useI18n();
  const [f, setF] = useState({
    title: file.title, authors: file.authors.join(', '), year: file.year?.toString() ?? '', publisher: file.publisher,
    language: file.language, topic: file.topic, tags: file.tags.join(', '), version: file.version, notes: file.notes,
    visibility: file.visibility, folderId: file.folderId,
  });
  const [versions, setVersions] = useState<FileVersion[]>([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => { listVersions(file.id).then(setVersions).catch(() => {}); }, [file.id]);
  const split = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true);
    await updateFile(file.id, {
      title: f.title.trim() || file.title, authors: split(f.authors), year: f.year ? Number(f.year) : null, publisher: f.publisher,
      language: f.language, topic: f.topic, tags: split(f.tags), version: f.version, notes: f.notes, visibility: f.visibility, folderId: f.folderId,
    });
    setSaving(false); onClose();
  };
  const field = (k: keyof typeof f, label: string, type = 'text') => (
    <div>
      <label className="label" htmlFor={`md-${k}`}>{label}</label>
      <input id={`md-${k}`} type={type} className="input w-full" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </div>
  );
  return (
    <Dialog title={t.edit} onClose={onClose} wide>
      <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">{field('title', t.title)}</div>
        <div className="sm:col-span-2">{field('authors', t.authors)}</div>
        {field('year', t.year, 'number')}
        {field('publisher', t.publisher)}
        {field('language', t.language_)}
        {field('topic', t.topic)}
        <div className="sm:col-span-2">{field('tags', t.tags)}</div>
        {field('version', t.version)}
        <div>
          <label className="label" htmlFor="md-vis">{t.visibility}</label>
          <select id="md-vis" className="input w-full" value={f.visibility} onChange={(e) => setF({ ...f, visibility: e.target.value as any })}>
            <option value="private">{t.private}</option><option value="public">{t.public}</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="md-folder">{t.collection}</label>
          <FolderSelect id="md-folder" folders={folders} value={f.folderId} onChange={(v) => setF({ ...f, folderId: v })} />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="md-notes">{t.notes}</label>
          <textarea id="md-notes" rows={3} className="input w-full" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
        </div>
        <dl className="grid grid-cols-2 gap-x-4 text-sm text-slate-700 sm:col-span-2 dark:text-slate-300">
          <dt className="font-semibold">{t.uploadedAt}</dt><dd>{file.uploadedAt?.toDate().toLocaleString() ?? '—'}</dd>
          <dt className="font-semibold">{t.size}</dt><dd>{formatSize(file.size)}</dd>
          <dt className="font-semibold">{t.pages}</dt><dd>{file.pages ?? '—'}</dd>
          <dt className="font-semibold">SHA-256</dt><dd className="truncate font-mono text-xs" title={file.hash}>{file.hash}</dd>
        </dl>
        {versions.length > 0 && (
          <div className="sm:col-span-2">
            <h3 className="label">{t.versions}</h3>
            <ul className="text-sm">{versions.map((v) => <li key={v.id}>v{v.version} · {v.fileName} · {formatSize(v.size)} · {v.replacedAt?.toDate().toLocaleDateString()}</li>)}</ul>
          </div>
        )}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <button type="button" className="btn" onClick={onClose}>{t.cancel}</button>
          <button className="btn-primary" disabled={saving}>{t.save}</button>
        </div>
      </form>
    </Dialog>
  );
}
