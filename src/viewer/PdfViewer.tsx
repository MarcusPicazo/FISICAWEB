import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { loadPdfjs, type PDFDocumentProxy } from './pdfjs';
import { useI18n } from '../i18n';

export interface ViewerApi {
  next(): void; prev(): void; goTo(page: number): void; focusSearch(): void;
  getScrollFraction(): number; setScrollFraction(f: number): void;
}
export type PdfSource = { url: string } | { data: Uint8Array };
interface Props {
  src: PdfSource;
  initialPage: number;
  onPageChange?: (page: number) => void;
  onScroll?: (fraction: number) => void;
  onActivate?: () => void;
  labelPrefix: string;
}
type Size = { w: number; h: number };
type ZoomMode = 'width' | 'page' | 'custom';
const GAP = 12;

export const PdfViewer = forwardRef<ViewerApi, Props>(function PdfViewer({ src, initialPage, onPageChange, onScroll, onActivate, labelPrefix }, apiRef) {
  const { t } = useI18n();
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sizes, setSizes] = useState<Size[]>([]);
  const [scale, setScale] = useState(1);
  const [mode, setMode] = useState<ZoomMode>('width');
  const [page, setPage] = useState(initialPage || 1);
  const [pageInput, setPageInput] = useState(String(initialPage || 1));
  const [range, setRange] = useState<[number, number]>([0, 2]);
  const [side, setSide] = useState<'none' | 'thumbs' | 'outline'>('none');
  const [dark, setDark] = useState(false);
  const [queryText, setQueryText] = useState('');
  const [matches, setMatches] = useState<{ page: number; n: number }[]>([]);
  const [matchIdx, setMatchIdx] = useState(0);
  const [searching, setSearching] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const restored = useRef(false);
  const ignoreScroll = useRef(false);

  // Cargar documento (streaming por rangos: no descarga entero un libro de 800 páginas)
  useEffect(() => {
    let cancelled = false; let task: { destroy(): Promise<void> } | null = null;
    setPdf(null); setError(null); restored.current = false;
    loadPdfjs().then(async (pdfjs) => {
      if (cancelled) return;
      // URL pública: streaming por rangos (no descarga entero un libro de 800 páginas).
      // Bytes (Drive/local): se pasa una copia porque PDF.js transfiere el búfer al worker.
      const t = 'url' in src
        ? pdfjs.getDocument({ url: src.url, disableAutoFetch: true, rangeChunkSize: 262144 })
        : pdfjs.getDocument({ data: src.data.slice() });
      task = t;
      const doc = await t.promise;
      if (cancelled) { t.destroy(); return; }
      const p1 = await doc.getPage(1);
      const vp = p1.getViewport({ scale: 1 });
      setSizes(Array.from({ length: doc.numPages }, () => ({ w: vp.width, h: vp.height })));
      setPdf(doc);
    }).catch((e) => !cancelled && setError(String(e?.message || e)));
    return () => { cancelled = true; task?.destroy(); };
  }, [src]);

  const tops = useMemo(() => {
    const arr: number[] = []; let y = GAP;
    for (const s of sizes) { arr.push(y); y += s.h * scale + GAP; }
    arr.push(y);
    return arr;
  }, [sizes, scale]);

  const fit = useCallback((m: ZoomMode) => {
    const el = scroller.current; if (!el || !sizes.length) return;
    const s = sizes[Math.max(0, page - 1)] || sizes[0];
    const w = (el.clientWidth - 32) / s.w;
    const h = (el.clientHeight - 2 * GAP) / s.h;
    setScale(Math.max(0.2, Math.min(6, m === 'width' ? w : Math.min(w, h))));
  }, [sizes, page]);

  useEffect(() => {
    if (mode === 'custom' || !scroller.current) return;
    fit(mode);
    const ro = new ResizeObserver(() => fit(mode));
    ro.observe(scroller.current);
    return () => ro.disconnect();
  }, [mode, fit]);

  const updateRange = useCallback(() => {
    const el = scroller.current; if (!el || tops.length < 2) return;
    const top = el.scrollTop, bottom = top + el.clientHeight;
    const find = (y: number) => { let lo = 0, hi = tops.length - 2; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (tops[mid] <= y) lo = mid; else hi = mid - 1; } return lo; };
    const first = find(top - el.clientHeight * 0.5), last = find(bottom + el.clientHeight * 0.5);
    setRange((r) => (r[0] === first && r[1] === last ? r : [first, last]));
    const cur = find(top + el.clientHeight * 0.3) + 1;
    setPage(cur);
  }, [tops]);

  const goTo = useCallback((n: number) => {
    const el = scroller.current; if (!el || !pdf) return;
    const p = Math.max(1, Math.min(pdf.numPages, n));
    el.scrollTop = tops[p - 1] - GAP;
    setPage(p); updateRange();
  }, [pdf, tops, updateRange]);

  // Restaurar página inicial y conservar la página al cambiar el zoom
  const pageRef = useRef(page); pageRef.current = page;
  useEffect(() => {
    if (!pdf || tops.length < 2) return;
    if (!restored.current) { restored.current = true; goTo(initialPage || 1); return; }
    goTo(pageRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scale, pdf]);

  useEffect(() => { setPageInput(String(page)); onPageChange?.(page); }, [page]); // eslint-disable-line

  useImperativeHandle(apiRef, () => ({
    next: () => goTo(pageRef.current + 1),
    prev: () => goTo(pageRef.current - 1),
    goTo,
    focusSearch: () => { searchInput.current?.focus(); searchInput.current?.select(); },
    getScrollFraction: () => { const el = scroller.current; return el ? el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight) : 0; },
    setScrollFraction: (f) => { const el = scroller.current; if (!el) return; ignoreScroll.current = true; el.scrollTop = f * (el.scrollHeight - el.clientHeight); },
  }), [goTo]);

  const onScrollEvt = () => {
    updateRange();
    if (ignoreScroll.current) { ignoreScroll.current = false; return; }
    const el = scroller.current!;
    onScroll?.(el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight));
  };

  const setPageSize = useCallback((i: number, s: Size) => {
    setSizes((arr) => (arr[i] && Math.abs(arr[i].w - s.w) < 0.5 && Math.abs(arr[i].h - s.h) < 0.5 ? arr : Object.assign([...arr], { [i]: s })));
  }, []);

  // Búsqueda progresiva en todo el documento
  useEffect(() => {
    if (!pdf) return;
    const q = queryText.trim().toLowerCase();
    setMatches([]); setMatchIdx(0);
    if (q.length < 2) return;
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      const found: { page: number; n: number }[] = [];
      for (let i = 1; i <= pdf.numPages && !cancelled; i++) {
        const text = await pageText(pdf, i);
        let n = 0, at = text.indexOf(q);
        while (at !== -1) { n++; at = text.indexOf(q, at + q.length); }
        if (n) { found.push({ page: i, n }); if (found.length === 1) goTo(i); setMatches([...found]); }
      }
      if (!cancelled) setSearching(false);
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); setSearching(false); };
  }, [queryText, pdf]); // eslint-disable-line

  const totalMatches = matches.reduce((a, m) => a + m.n, 0);
  const stepMatch = (d: number) => {
    if (!matches.length) return;
    const i = (matchIdx + d + matches.length) % matches.length;
    setMatchIdx(i); goTo(matches[i].page);
  };

  const zoom = (f: number) => { setMode('custom'); setScale((s) => Math.max(0.2, Math.min(6, s * f))); };

  if (error) return <p role="alert" className="p-6 text-red-700 dark:text-red-300">{t.notFound} ({error})</p>;

  return (
    <div className="flex h-full min-h-0 flex-col" onPointerDown={onActivate} onFocus={onActivate}>
      <div role="toolbar" aria-label={`${labelPrefix}: PDF`} className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900">
        <button className="btn-ghost" aria-pressed={side === 'thumbs'} onClick={() => setSide(side === 'thumbs' ? 'none' : 'thumbs')} title={t.thumbnails} aria-label={t.thumbnails}>▦</button>
        <button className="btn-ghost" aria-pressed={side === 'outline'} onClick={() => setSide(side === 'outline' ? 'none' : 'outline')} title={t.outline} aria-label={t.outline}>☰</button>
        <span className="mx-1 h-5 w-px bg-slate-300 dark:bg-slate-600" aria-hidden />
        <button className="btn-ghost" onClick={() => goTo(page - 1)} aria-label={t.prevPage} title={t.prevPage}>‹</button>
        <form onSubmit={(e) => { e.preventDefault(); goTo(Number(pageInput) || 1); }} className="flex items-center gap-1">
          <label className="sr-only" htmlFor={`${labelPrefix}-pg`}>{t.goToPage}</label>
          <input id={`${labelPrefix}-pg`} className="input w-14 px-1 py-0.5 text-center" inputMode="numeric" value={pageInput} onChange={(e) => setPageInput(e.target.value)} />
          <span className="text-slate-600 dark:text-slate-300">/ {pdf?.numPages ?? '…'}</span>
        </form>
        <button className="btn-ghost" onClick={() => goTo(page + 1)} aria-label={t.nextPage} title={t.nextPage}>›</button>
        <span className="mx-1 h-5 w-px bg-slate-300 dark:bg-slate-600" aria-hidden />
        <button className="btn-ghost" onClick={() => zoom(1 / 1.2)} aria-label={t.zoomOut} title={t.zoomOut}>−</button>
        <span className="w-12 text-center tabular-nums" aria-live="polite">{Math.round(scale * 100)}%</span>
        <button className="btn-ghost" onClick={() => zoom(1.2)} aria-label={t.zoomIn} title={t.zoomIn}>+</button>
        <button className="btn-ghost" aria-pressed={mode === 'width'} onClick={() => setMode('width')} title={t.fitWidth}>↔<span className="sr-only">{t.fitWidth}</span></button>
        <button className="btn-ghost" aria-pressed={mode === 'page'} onClick={() => setMode('page')} title={t.fitPage}>⤢<span className="sr-only">{t.fitPage}</span></button>
        <button className="btn-ghost" aria-pressed={dark} onClick={() => setDark(!dark)} title={t.darkPage}>◐<span className="sr-only">{t.darkPage}</span></button>
        <div className="ml-auto flex items-center gap-1">
          <label className="sr-only" htmlFor={`${labelPrefix}-q`}>{t.findInPdf}</label>
          <input id={`${labelPrefix}-q`} ref={searchInput} type="search" className="input w-36 py-0.5" placeholder={t.findInPdf}
            value={queryText} onChange={(e) => setQueryText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); stepMatch(e.shiftKey ? -1 : 1); } if (e.key === 'Escape') setQueryText(''); }} />
          {queryText.trim().length >= 2 && (
            <span className="whitespace-nowrap text-xs text-slate-600 dark:text-slate-300" aria-live="polite">
              {totalMatches} {t.matches}{searching ? '…' : ''}
            </span>
          )}
          <button className="btn-ghost" onClick={() => stepMatch(-1)} aria-label={t.findPrev} title={t.findPrev}>▲</button>
          <button className="btn-ghost" onClick={() => stepMatch(1)} aria-label={t.findNext} title={t.findNext}>▼</button>
        </div>
      </div>
      <div className="flex min-h-0 flex-1">
        {side !== 'none' && pdf && (
          <aside aria-label={side === 'thumbs' ? t.thumbnails : t.outline} className="w-40 shrink-0 overflow-auto border-r border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
            {side === 'thumbs' ? <Thumbs pdf={pdf} current={page} onPick={goTo} dark={dark} /> : <Outline pdf={pdf} onPick={goTo} />}
          </aside>
        )}
        <div ref={scroller} onScroll={onScrollEvt} tabIndex={0} aria-label={`${labelPrefix}: ${t.page} ${page}`}
          className={`relative min-h-0 flex-1 overflow-auto bg-slate-200 dark:bg-slate-800 ${dark ? 'pdf-dark' : ''}`}>
          {!pdf && <p className="p-6 text-slate-600 dark:text-slate-300">{t.loading}</p>}
          {pdf && (
            <div style={{ height: tops[tops.length - 1], position: 'relative', minWidth: (sizes[0]?.w ?? 0) * scale + 32 }}>
              {sizes.slice(range[0], range[1] + 1).map((s, k) => {
                const i = range[0] + k;
                return (
                  <PageView key={i} pdf={pdf} index={i} scale={scale} top={tops[i]} size={s} onSize={setPageSize}
                    query={queryText.trim().length >= 2 ? queryText.trim() : ''} current={matches[matchIdx]?.page === i + 1} />
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

const textCache = new WeakMap<PDFDocumentProxy, Map<number, string>>();
async function pageText(pdf: PDFDocumentProxy, n: number) {
  let m = textCache.get(pdf); if (!m) { m = new Map(); textCache.set(pdf, m); }
  if (!m.has(n)) {
    const p = await pdf.getPage(n);
    const tc = await p.getTextContent();
    m.set(n, tc.items.map((it: any) => it.str ?? '').join(' ').toLowerCase());
  }
  return m.get(n)!;
}

const PageView = memo(function PageView({ pdf, index, scale, top, size, onSize, query, current }: {
  pdf: PDFDocumentProxy; index: number; scale: number; top: number; size: Size; onSize: (i: number, s: Size) => void; query: string; current: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const [rendered, setRendered] = useState(0);

  useEffect(() => {
    let cancelled = false; let task: any; let tl: any;
    (async () => {
      const pdfjs = await loadPdfjs();
      const p = await pdf.getPage(index + 1);
      if (cancelled) return;
      const vp1 = p.getViewport({ scale: 1 });
      onSize(index, { w: vp1.width, h: vp1.height });
      const vp = p.getViewport({ scale });
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const c = canvasRef.current;
      if (!c) return;
      c.width = Math.floor(vp.width * dpr); c.height = Math.floor(vp.height * dpr);
      c.style.width = `${vp.width}px`; c.style.height = `${vp.height}px`;
      task = p.render({ canvas: c, canvasContext: c.getContext('2d')!, viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined });
      await task.promise.catch(() => {});
      if (cancelled || !textRef.current) return;
      textRef.current.replaceChildren();
      textRef.current.style.setProperty('--scale-factor', String(scale));
      textRef.current.style.setProperty('--total-scale-factor', String(scale));
      tl = new pdfjs.TextLayer({ textContentSource: p.streamTextContent(), container: textRef.current, viewport: vp });
      await tl.render().catch(() => {});
      if (!cancelled) setRendered((r) => r + 1);
    })();
    return () => { cancelled = true; task?.cancel?.(); tl?.cancel?.(); };
  }, [pdf, index, scale, onSize]);

  // Resaltar coincidencias en la capa de texto
  useEffect(() => {
    const el = textRef.current; if (!el) return;
    const q = query.toLowerCase();
    let first: HTMLElement | null = null;
    el.querySelectorAll('span').forEach((s) => {
      const on = !!q && (s.textContent || '').toLowerCase().includes(q);
      s.classList.toggle('hl', on); s.classList.toggle('current', on && current);
      if (on && !first) first = s;
    });
  }, [query, current, rendered]);

  return (
    <div className="absolute left-1/2 -translate-x-1/2 bg-white shadow" style={{ top, width: size.w * scale, height: size.h * scale }}
      role="img" aria-label={`Página ${index + 1}`}>
      <canvas ref={canvasRef} className="block" />
      <div ref={textRef} className="textLayer" />
    </div>
  );
});

function Thumbs({ pdf, current, onPick, dark }: { pdf: PDFDocumentProxy; current: number; onPick: (n: number) => void; dark: boolean }) {
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    listRef.current?.querySelector(`[data-p="${current}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [current]);
  return (
    <ol ref={listRef} className={`space-y-2 p-2 ${dark ? 'pdf-dark' : ''}`}>
      {Array.from({ length: pdf.numPages }, (_, i) => (
        <li key={i} data-p={i + 1}>
          <button onClick={() => onPick(i + 1)} aria-current={current === i + 1 ? 'page' : undefined} aria-label={`Página ${i + 1}`}
            className={`block w-full rounded border-2 p-0.5 text-center text-xs ${current === i + 1 ? 'border-blue-600 dark:border-blue-300' : 'border-transparent'}`}>
            <LazyThumb pdf={pdf} n={i + 1} />
            <span>{i + 1}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function LazyThumb({ pdf, n }: { pdf: PDFDocumentProxy; n: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!; let task: any; let done = false;
    const io = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting || done || !c) return;
      done = true; io.disconnect();
      const p = await pdf.getPage(n);
      const vp = p.getViewport({ scale: 220 / p.getViewport({ scale: 1 }).width });
      c.width = vp.width; c.height = vp.height;
      task = p.render({ canvas: c, canvasContext: c.getContext('2d')!, viewport: vp });
      task.promise.catch(() => {});
    }, { rootMargin: '200px' });
    io.observe(c);
    return () => { io.disconnect(); task?.cancel?.(); };
  }, [pdf, n]);
  return <canvas ref={ref} className="mx-auto block aspect-[3/4] w-full bg-white object-contain" width={110} height={146} />;
}

function Outline({ pdf, onPick }: { pdf: PDFDocumentProxy; onPick: (n: number) => void }) {
  const { t } = useI18n();
  const [items, setItems] = useState<any[] | null>(null);
  useEffect(() => { pdf.getOutline().then((o) => setItems(o || [])); }, [pdf]);
  const go = async (dest: any) => {
    const d = typeof dest === 'string' ? await pdf.getDestination(dest) : dest;
    if (!d) return;
    const idx = typeof d[0] === 'number' ? d[0] : await pdf.getPageIndex(d[0]);
    onPick(idx + 1);
  };
  if (!items) return <p className="p-2 text-xs">{t.loading}</p>;
  if (!items.length) return <p className="p-2 text-xs text-slate-600 dark:text-slate-300">{t.noOutline}</p>;
  const render = (list: any[]) => (
    <ul className="pl-2">
      {list.map((it, i) => (
        <li key={i}>
          <button className="w-full rounded px-1 py-0.5 text-left text-xs hover:bg-slate-200 dark:hover:bg-slate-700" onClick={() => go(it.dest)}>{it.title}</button>
          {it.items?.length ? render(it.items) : null}
        </li>
      ))}
    </ul>
  );
  return <nav className="p-1">{render(items)}</nav>;
}
