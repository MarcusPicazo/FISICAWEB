import { forwardRef, useEffect, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { downloadFile, fileUrl, getFile, loadProgress, pushRecent, saveProgress } from '../lib/data';
import { kindOf, type LibFile } from '../lib/types';
import { useAuth } from '../lib/auth';
import { useI18n } from '../i18n';
import { PdfViewer, type ViewerApi } from './PdfViewer';

interface Props {
  fileId: string | null;
  page: number | null;
  side: 'left' | 'right';
  active: boolean;
  onActivate: () => void;
  onPageChange: (p: number) => void;
  onScroll?: (f: number) => void;
  onChangeFile: () => void;
  onClose?: () => void;
  extraButtons?: React.ReactNode;
}

export const Panel = forwardRef<ViewerApi, Props>(function Panel(props, apiRef) {
  const { fileId, page, side, active, onActivate, onPageChange, onScroll, onChangeFile, onClose, extraButtons } = props;
  const { t } = useI18n();
  const { isAdmin } = useAuth();
  const [file, setFile] = useState<LibFile | null | undefined>(undefined);
  const [url, setUrl] = useState<string | null>(null);
  const [startPage, setStartPage] = useState<number | null>(null);
  const [err, setErr] = useState(false);
  const root = useRef<HTMLElement>(null);
  const label = side === 'left' ? t.leftPanel : t.rightPanel;

  useEffect(() => {
    let off = false;
    setFile(undefined); setUrl(null); setErr(false); setStartPage(null);
    if (!fileId) { setFile(null); return; }
    (async () => {
      try {
        const f = await getFile(fileId);
        if (off) return;
        if (!f || f.trashed && !isAdmin) { setErr(true); return; }
        setFile(f);
        const saved = page ?? (isAdmin ? await loadProgress(fileId) : null);
        if (off) return;
        setStartPage(saved || 1);
        setUrl(await fileUrl(f.storagePath));
        if (isAdmin) pushRecent(fileId);
      } catch { if (!off) setErr(true); }
    })();
    return () => { off = true; };
  }, [fileId, isAdmin]); // eslint-disable-line react-hooks/exhaustive-deps

  // Guardar la última página leída (con retardo para no escribir en cada scroll)
  const saveTimer = useRef<number>(0);
  const handlePage = (p: number) => {
    onPageChange(p);
    if (!isAdmin || !fileId) return;
    clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => saveProgress(fileId, p), 1500);
  };

  const fullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else root.current?.requestFullscreen?.();
  };

  const kind = file ? kindOf(file) : null;

  return (
    <section ref={root} aria-label={label} onPointerDown={onActivate} onFocusCapture={onActivate}
      className={`flex h-full min-h-0 min-w-0 flex-col bg-white dark:bg-slate-950 ${active ? 'ring-2 ring-inset ring-blue-600/60 dark:ring-blue-300/60' : ''}`}>
      <header className="flex items-center gap-1 border-b border-slate-200 px-2 py-1 dark:border-slate-700">
        <h2 className="min-w-0 flex-1 truncate font-serif text-base" title={file?.title}>{file?.title || t.emptyPanel}</h2>
        {extraButtons}
        <button className="btn-ghost" onClick={onChangeFile} title={t.changeFile} aria-label={`${t.changeFile} (${label})`}>⇄<span className="hidden lg:inline"> {t.changeFile}</span></button>
        {file && <button className="btn-ghost" onClick={() => downloadFile(file)} title={t.download} aria-label={t.download}>⤓</button>}
        <button className="btn-ghost" onClick={fullscreen} title={t.fullscreen} aria-label={`${t.fullscreen} (${label})`}>⛶</button>
        {onClose && <button className="btn-ghost" onClick={onClose} title={t.closePanel} aria-label={`${t.closePanel} (${label})`}>✕</button>}
      </header>
      <div className="min-h-0 flex-1">
        {err && <p role="alert" className="p-6 text-red-700 dark:text-red-300">{t.notFound}</p>}
        {!err && file === null && (
          <div className="flex h-full items-center justify-center">
            <button className="btn-primary" onClick={onChangeFile}>{t.chooseFile}</button>
          </div>
        )}
        {!err && file === undefined && <p className="p-6">{t.loading}</p>}
        {!err && file && url && kind === 'pdf' && startPage && (
          <PdfViewer ref={apiRef} url={url} initialPage={startPage} onPageChange={handlePage} onScroll={onScroll} onActivate={onActivate} labelPrefix={label} />
        )}
        {!err && file && url && kind === 'image' && (
          <div className="flex h-full items-center justify-center overflow-auto bg-slate-100 p-4 dark:bg-slate-900">
            <img src={url} alt={file.title} className="max-h-full max-w-full object-contain" />
          </div>
        )}
        {!err && file && url && (kind === 'text' || kind === 'markdown') && <TextView url={url} markdown={kind === 'markdown'} />}
        {!err && file && kind === 'other' && (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <p>{t.downloadOnly}</p>
            <button className="btn-primary" onClick={() => downloadFile(file)}>{t.download} {file.fileName}</button>
          </div>
        )}
      </div>
    </section>
  );
});

function TextView({ url, markdown }: { url: string; markdown: boolean }) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => { fetch(url).then((r) => r.text()).then(setText).catch(() => setText('')); }, [url]);
  if (text === null) return null;
  return (
    <div className="h-full overflow-auto px-6 py-4" tabIndex={0}>
      {markdown
        ? <article className="markdown mx-auto max-w-3xl" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(marked.parse(text, { async: false }) as string) }} />
        : <pre className="mx-auto max-w-4xl whitespace-pre-wrap font-mono text-sm">{text}</pre>}
    </div>
  );
}
