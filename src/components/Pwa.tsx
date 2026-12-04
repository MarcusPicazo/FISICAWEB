// Piezas de la PWA: registro del service worker, aviso de versión nueva, indicador
// «Sin conexión» y botón «Instalar app» (solo cuando el navegador lo permite).
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useI18n } from '../i18n';
import { isIOS } from '../lib/local';

interface InstallPromptEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }

// Estado global sencillo (fuera de React) para que los eventos que llegan antes de montar no se pierdan.
const state = { installEvent: null as InstallPromptEvent | null, updateReady: false };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); state.installEvent = e as InstallPromptEvent; emit(); });
  window.addEventListener('appinstalled', () => { state.installEvent = null; emit(); });
}

export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  import('workbox-window').then(({ Workbox }) => {
    const wb = new Workbox('/sw.js');
    // Con registerType "autoUpdate" el service worker nuevo se activa solo; aquí solo avisamos
    // para que la página se recargue cuando la persona quiera (no a mitad de una lectura).
    wb.addEventListener('activated', (e) => { if (e.isUpdate || e.isExternal) { state.updateReady = true; emit(); } });
    wb.register().then((reg) => {
      if (!reg) return;
      const check = () => { if (navigator.onLine) reg.update().catch(() => {}); };
      setInterval(check, 60 * 60 * 1000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    }).catch(() => {});
  });
}

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  return online;
}

/** Indicador discreto «Sin conexión». */
export function OfflineBadge() {
  const { t } = useI18n();
  if (useOnline()) return null;
  return (
    <span role="status" className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-950 dark:bg-amber-900/60 dark:text-amber-50">
      <span aria-hidden>●</span> {t.offline}
    </span>
  );
}

const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** «Instalar app»: con beforeinstallprompt (Chrome/Edge/Android) o una nota breve en iPhone/iPad. */
export function InstallButton() {
  const { t } = useI18n();
  const ev = useSyncExternalStore(subscribe, () => state.installEvent);
  const [note, setNote] = useState(false);
  if (standalone()) return null;
  if (ev) {
    return <button className="btn" onClick={async () => { await ev.prompt(); await ev.userChoice.catch(() => null); state.installEvent = null; emit(); }}>⤓ {t.install}</button>;
  }
  if (!isIOS()) return null;
  return (
    <span className="relative">
      <button className="btn" aria-expanded={note} onClick={() => setNote(!note)}>⤓ {t.install}</button>
      {note && <span role="note" className="absolute right-0 z-30 mt-2 w-64 rounded-md border border-slate-200 bg-white p-3 text-sm shadow-lg dark:border-slate-700 dark:bg-slate-900">{t.iosInstall}</span>}
    </span>
  );
}

/** Aviso «Hay una versión nueva, recargar». */
export function UpdateToast() {
  const { t } = useI18n();
  const ready = useSyncExternalStore(subscribe, () => state.updateReady);
  if (!ready) return null;
  return (
    <div role="status" className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white shadow-lg dark:bg-slate-100 dark:text-slate-900">
      <span>{t.updateReady}</span>
      <button className="font-semibold underline" onClick={() => location.reload()}>{t.reload}</button>
      <button aria-label={t.close} onClick={() => { state.updateReady = false; emit(); }}>✕</button>
    </div>
  );
}
