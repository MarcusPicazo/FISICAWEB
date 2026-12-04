import { forwardRef, useEffect, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n';
import { AuthNeeded, useAuth } from '../lib/google';
import { NeedsLocalFolder, downloadView, resolveRef, type ViewFile } from '../lib/resolve';
import { isFavorite, loadProgress, pushRecent, saveProgress, toggleFavorite } from '../lib/store';
import { parseRef } from '../lib/types';
import { PdfViewer, type PdfSource, type ViewerApi } from './PdfViewer';

interface Props {
  fileRef: string | null;
  page: number | null;
  side: 'left' | 'right';
  active: boolean;
  onActivate: () => void;
  onPageChange: (p: number) => void;
  onScroll?: (f: number) => void;
  onChangeFile: () => void;
  onClose?: () => void;
}

type Content = { pdf: PdfSource } | { objectUrl: string } | { text: string } | { none: true };
type Problem = null | 'auth' | 'local' | 'error';

export const Panel = forwardRef<ViewerApi, Props>(function Panel(props, apiRef) {
  const { fileRef, page, side, active, onActivate, onPageChange, onScroll, onChangeFile, onClose } = props;
  const { t, lang } = useI18n();
  const auth = useAuth();
  const [file, setFile] = useState<ViewFile | null | undefined>(undefined);
  const [content, setContent] = useState<Content | null>(null);
  const [startPage, setStartPage] = useState<number | null>(null);
  const [problem, setProblem] = useState<Problem>(null);
  const [fav, setFav] = useState(false);
  const root = useRef<HTMLElement>(null);
  const label = side === 'left' ? t.leftPanel : t.rightPanel;
  // Si falta sesión, se reintenta cuando el usuario inicia sesión (sin perder el panel).
  const [retry, setRetry] = useState(0);
  useEffect(() => { if (problem === 'auth' && auth.status === 'signedIn') setRetry((r) => r + 1); }, [auth.status, problem]);

  useEffect(() => {
    let off = false; let objectUrl: string | null = null;
    setFile(undefined); setContent(null); setProblem(null); setStartPage(null);
    const ref = parseRef(fileRef);
    if (!ref) { setFile(null); return; }
    if (ref.origin === 'drive' && auth.status === 'signedOut') { setProblem('auth'); return; }
    (async () => {
      try {
        const f = await resolveRef(ref, lang);
        if (off) return;
        setFile(f); setFav(isFavorite(f.key));
        setStartPage(page ?? loadProgress(f.key) ?? 1);
        pushRecent({ key: f.key, name: f.title, mime: f.mime, size: f.size, thumb: f.thumb, webViewLink: f.webViewLink });
        let c: Content;
        if (f.kind === 'other') c = { none: true };
        else if (f.url && f.kind === 'pdf') c = { pdf: { url: f.url } };
        else if (f.url) c = f.kind === 'image' ? { objectUrl: f.url } : { text: await (await fetch(f.url)).text() };
        else {
          const blob = await f.load!();
          if (off) return;
          if (f.kind === 'pdf') c = { pdf: { data: new Uint8Array(await blob.arrayBuffer()) } };
          else if (f.kind === 'image') c = { objectUrl: (objectUrl = URL.createObjectURL(blob)) };
          else c = { text: await blob.text() };
        }
        if (!off) setContent(c);
      } catch (e) {
        if (off) return;
        setProblem(e instanceof AuthNeeded ? 'auth' : e instanceof NeedsLocalFolder ? 'local' : 'error');
      }
    })();
    return () => { off = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [fileRef, retry]); // eslint-disable-line react-hooks/exhaustive-deps

  // Guardar la última página leída (con retardo para no escribir en cada scroll)
  const saveTimer = useRef<number>(0);
  const handlePage = (p: number) => {
    onPageChange(p);
    if (!file) return;
    clearTimeout(saveTimer.current);
    const key = file.key;
    saveTimer.current = window.setTimeout(() => saveProgress(key, p), 800);
  };

  const fullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else root.current?.requestFullscreen?.();
  };

  return (
    <section ref={root} aria-label={label} onPointerDown={onActivate} onFocusCapture={onActivate} data-side={side}
      className={`flex h-full min-h-0 min-w-0 flex-col bg-white dark:bg-slate-950 ${active ? 'ring-2 ring-inset ring-blue-600/60 dark:ring-blue-300/60' : ''}`}>
      <header className="flex items-center gap-1 border-b border-slate-200 px-2 py-1 dark:border-slate-700">
        <h2 className="min-w-0 flex-1 truncate font-serif text-base" title={file?.title}>{file?.title || t.emptyPanel}</h2>
        {file && <button className="btn-ghost" aria-pressed={fav} title={fav ? t.unfavorite : t.favorite} aria-label={fav ? t.unfavorite : t.favorite}
          onClick={() => { toggleFavorite({ key: file.key, name: file.title, mime: file.mime, size: file.size, thumb: file.thumb, webViewLink: file.webViewLink }); setFav(!fav); }}>{fav ? '★' : '☆'}</button>}
        <button className="btn-ghost" onClick={onChangeFile} title={t.changeFile} aria-label={`${t.changeFile} (${label})`}>⇄<span className="hidden lg:inline"> {t.changeFile}</span></button>
        {file && file.kind !== 'other' && <button className="btn-ghost" onClick={() => downloadView(file)} title={t.download} aria-label={t.download}>⤓</button>}
        {file?.webViewLink && <a className="btn-ghost" href={file.webViewLink} target="_blank" rel="noreferrer" title={t.openInDrive} aria-label={t.openInDrive}>↗</a>}
        <button className="btn-ghost" onClick={fullscreen} title={t.fullscreen} aria-label={`${t.fullscreen} (${label})`}>⛶</button>
        {onClose && <button className="btn-ghost" onClick={onClose} title={t.closePanel} aria-label={`${t.closePanel} (${label})`}>✕</button>}
      </header>
      <div className="min-h-0 flex-1">
        {problem === 'auth' && (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <p>{t.signInToOpen}</p>
            {auth.configured ? <button className="btn-primary" onClick={() => auth.signIn().catch(() => {})}>{t.signIn}</button> : <p role="alert">{t.notConfigured}</p>}
          </div>
        )}
        {problem === 'local' && (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <p>{t.localGone}</p><Link className="btn" to="/biblioteca">{t.library}</Link>
          </div>
        )}
        {problem === 'error' && <p role="alert" className="p-6 text-red-700 dark:text-red-300">{t.notFound}</p>}
        {!problem && file === null && (
          <div className="flex h-full items-center justify-center"><button className="btn-primary" onClick={onChangeFile}>{t.chooseFile}</button></div>
        )}
        {!problem && file && !content && <p className="p-6">{t.loading}</p>}
        {!problem && file === undefined && <p className="p-6">{t.loading}</p>}
        {file && content && 'pdf' in content && startPage && (
          <PdfViewer ref={apiRef} src={content.pdf} initialPage={startPage} onPageChange={handlePage} onScroll={onScroll} onActivate={onActivate} labelPrefix={label} />
        )}
        {file && content && 'objectUrl' in content && (
          <div className="flex h-full items-center justify-center overflow-auto bg-slate-100 p-4 dark:bg-slate-900">
            <img src={content.objectUrl} alt={file.title} className="max-h-full max-w-full object-contain" />
          </div>
        )}
        {file && content && 'text' in content && <TextView text={content.text} markdown={file.kind === 'markdown'} />}
        {file && content && 'none' in content && (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <p>{t.downloadOnly}</p>
            {file.webViewLink
              ? <a className="btn-primary" href={file.webViewLink} target="_blank" rel="noreferrer">{t.openInDrive} ↗</a>
              : <button className="btn-primary" onClick={() => downloadView(file)}>{t.download} {file.name}</button>}
          </div>
        )}
      </div>
    </section>
  );
});

function TextView({ text, markdown }: { text: string; markdown: boolean }) {
  return (
    <div className="h-full overflow-auto px-6 py-4" tabIndex={0}>
      {markdown
        ? <article className="markdown mx-auto max-w-3xl" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(marked.parse(text, { async: false }) as string) }} />
        : <pre className="mx-auto max-w-4xl whitespace-pre-wrap font-mono text-sm">{text}</pre>}
    </div>
  );
}
