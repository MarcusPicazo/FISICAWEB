import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useI18n } from '../i18n';
import { SessionBanner } from '../components/Header';
import { Panel } from './Panel';
import { FilePicker } from './FilePicker';
import type { ViewerApi } from './PdfViewer';

type Side = 'left' | 'right';
const KEYS = { left: ['izq', 'pi'], right: ['der', 'pd'] } as const;

function useIsMobile() {
  const [m, setM] = useState(() => matchMedia('(max-width: 767px)').matches);
  useEffect(() => {
    const mq = matchMedia('(max-width: 767px)');
    const h = () => setM(mq.matches);
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, []);
  return m;
}

export default function ViewerPage() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const left = params.get('izq');
  const right = params.get('der');
  const split = params.has('der');
  const [pct, setPct] = useState(50);
  const [active, setActive] = useState<Side>('left');
  const [sync, setSync] = useState(false);
  const [picker, setPicker] = useState<Side | null>(null);
  const mobile = useIsMobile();
  const apis = { left: useRef<ViewerApi>(null), right: useRef<ViewerApi>(null) };
  const container = useRef<HTMLDivElement>(null);

  const update = useCallback((fn: (p: URLSearchParams) => void) => {
    setParams((prev) => { const p = new URLSearchParams(prev); fn(p); return p; }, { replace: true });
  }, [setParams]);

  useEffect(() => { sessionStorage.setItem('lastViewer', params.toString()); }, [params]);

  const pageOf = (s: Side) => { const v = Number(params.get(KEYS[s][1])); return v > 0 ? v : null; };
  // La página inicial solo se lee al cargar el archivo: guardamos una copia para que
  // actualizar la URL al desplazarse no recargue el panel.
  const initialPages = useRef({ left: pageOf('left'), right: pageOf('right') });

  const setPage = (s: Side) => (n: number) => update((p) => p.set(KEYS[s][1], String(n)));
  const setFile = (s: Side, id: string) => {
    initialPages.current[s] = null;
    update((p) => { p.set(KEYS[s][0], id); p.delete(KEYS[s][1]); });
  };
  const swap = () => {
    initialPages.current = { left: initialPages.current.right, right: initialPages.current.left };
    update((p) => {
      const [l, r, pl, pr] = [p.get('izq'), p.get('der'), p.get('pi'), p.get('pd')];
      p.set('izq', r ?? ''); p.set('der', l ?? '');
      pr ? p.set('pi', pr) : p.delete('pi'); pl ? p.set('pd', pl) : p.delete('pd');
    });
  };
  const close = (s: Side) => update((p) => {
    if (s === 'left') {
      const [r, pr] = [p.get('der'), p.get('pd')];
      initialPages.current.left = initialPages.current.right;
      r ? p.set('izq', r) : p.delete('izq'); pr ? p.set('pi', pr) : p.delete('pi');
    }
    p.delete('der'); p.delete('pd');
    setActive('left');
  });
  const lastRight = useRef('');
  const toggleSplit = useCallback(() => {
    if (params.has('der')) { lastRight.current = params.get('der') || ''; close('right'); }
    else { initialPages.current.right = null; update((p) => p.set('der', lastRight.current)); setActive('right'); }
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  // Atajos de teclado
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const target = e.target as HTMLElement;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable;
      if (mod && e.key.toLowerCase() === 'f') { const a = apis[active].current; if (a) { e.preventDefault(); a.focusSearch(); } }
      else if (mod && (e.key === '\\' || e.code === 'Backslash')) { e.preventDefault(); toggleSplit(); }
      else if (!typing && !mod && e.key === 'ArrowRight' && !target.closest('[role=separator]')) { apis[active].current?.next(); e.preventDefault(); }
      else if (!typing && !mod && e.key === 'ArrowLeft' && !target.closest('[role=separator]')) { apis[active].current?.prev(); e.preventDefault(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, toggleSplit]); // eslint-disable-line react-hooks/exhaustive-deps

  // Divisor arrastrable (20 % – 80 %)
  const clamp = (v: number) => Math.max(20, Math.min(80, v));
  const onDividerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    const el = container.current!; const rect = el.getBoundingClientRect();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => setPct(clamp(mobile ? ((ev.clientY - rect.top) / rect.height) * 100 : ((ev.clientX - rect.left) / rect.width) * 100));
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  const onDividerKey = (e: React.KeyboardEvent) => {
    const dec = mobile ? 'ArrowUp' : 'ArrowLeft', inc = mobile ? 'ArrowDown' : 'ArrowRight';
    if (e.key === dec) { setPct((p) => clamp(p - 2)); e.preventDefault(); }
    if (e.key === inc) { setPct((p) => clamp(p + 2)); e.preventDefault(); }
    if (e.key === 'Home') { setPct(20); e.preventDefault(); }
    if (e.key === 'End') { setPct(80); e.preventDefault(); }
    if (e.key === 'Enter') { setPct(50); e.preventDefault(); }
  };

  const onScroll = (from: Side) => (f: number) => {
    if (!sync) return;
    apis[from === 'left' ? 'right' : 'left'].current?.setScrollFraction(f);
  };

  const panel = (s: Side) => (
    <Panel key={s} ref={apis[s]} side={s} fileRef={params.get(KEYS[s][0]) || null} page={initialPages.current[s]}
      active={split && active === s} onActivate={() => setActive(s)} onPageChange={setPage(s)} onScroll={onScroll(s)}
      onChangeFile={() => setPicker(s)} onClose={split ? () => close(s) : undefined} />
  );

  return (
    <div className="flex h-dvh flex-col">
      <div role="toolbar" aria-label={t.viewer} className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-3 py-1.5 dark:border-slate-700">
        <Link to={/(drive|local):/.test(params.toString().replace(/%3A/gi, ':')) ? '/biblioteca' : '/'} className="btn-ghost">← {t.back}</Link>
        <span className="font-serif text-lg">{t.appName}</span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <button className="btn" aria-pressed={split} onClick={toggleSplit} title={t.splitToggle}>◫ <span className="hidden sm:inline">{t.splitToggle}</span></button>
          {split && <>
            <button className="btn" onClick={swap} title={t.swap}>⇆ <span className="hidden sm:inline">{t.swap}</span></button>
            <button className="btn" onClick={() => setPct(50)} title={t.reset5050}>½ <span className="hidden sm:inline">{t.reset5050}</span></button>
            <label className="flex items-center gap-1 text-sm">
              <input type="checkbox" checked={sync} onChange={(e) => setSync(e.target.checked)} /> {t.syncScroll}
            </label>
          </>}
        </div>
      </div>
      <SessionBanner />
      <p className="sr-only">{t.shortcuts}</p>
      {!left && !split ? (
        <div className="flex flex-1 items-center justify-center"><button className="btn-primary" onClick={() => setPicker('left')}>{t.chooseFile}</button></div>
      ) : (
        <div ref={container} className={`flex min-h-0 flex-1 ${mobile ? 'flex-col' : 'flex-row'}`}>
          <div style={split ? { flexBasis: `${pct}%` } : { flexBasis: '100%' }} className="min-h-0 min-w-0 shrink grow-0">{panel('left')}</div>
          {split && <>
            <div role="separator" tabIndex={0} aria-label={t.divider} aria-orientation={mobile ? 'horizontal' : 'vertical'}
              aria-valuemin={20} aria-valuemax={80} aria-valuenow={Math.round(pct)} title={`${t.divider} — ${t.reset5050}: doble clic`}
              onPointerDown={onDividerDown} onKeyDown={onDividerKey} onDoubleClick={() => setPct(50)}
              className={`shrink-0 touch-none bg-slate-300 hover:bg-blue-500 focus-visible:bg-blue-600 dark:bg-slate-700 ${mobile ? 'h-2 cursor-row-resize' : 'w-2 cursor-col-resize'}`} />
            <div style={{ flexBasis: `${100 - pct}%` }} className="min-h-0 min-w-0 shrink grow-0">{panel('right')}</div>
          </>}
        </div>
      )}
      {picker && <FilePicker onPick={(id) => setFile(picker, id)} onClose={() => setPicker(null)} />}
    </div>
  );
}
