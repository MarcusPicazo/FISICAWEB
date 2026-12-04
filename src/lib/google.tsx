// Inicio de sesión con Google Identity Services (token client) y llamadas a la Drive API v3.
// Todo ocurre en el navegador: no hay servidor propio ni secretos. El token de acceso dura ~1 h
// y se renueva solo; si Google pide interacción, se muestra un aviso "Renovar sesión".
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { readStr, writeStr } from './store';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global { interface Window { google?: any; gapi?: any } }

export const CLIENT_ID: string = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
export const API_KEY: string = import.meta.env.VITE_GOOGLE_API_KEY || '';
export const SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
export const DRIVE = 'https://www.googleapis.com/drive/v3';

type Status = 'signedOut' | 'signedIn' | 'expired';
export interface GUser { name: string; email: string; photo?: string }
interface State { status: Status; user: GUser | null }

const TOKEN_KEY = 'g.token', HINT_KEY = 'g.hint';
let token: { value: string; exp: number } | null = (() => {
  try { const t = JSON.parse(sessionStorage.getItem(TOKEN_KEY) || 'null'); return t && t.exp > Date.now() + 60_000 ? t : null; } catch { return null; }
})();
let state: State = { status: token ? 'signedIn' : 'signedOut', user: null };
try { const u = sessionStorage.getItem('g.user'); if (token && u) state.user = JSON.parse(u); } catch { /* */ }
const listeners = new Set<(s: State) => void>();
function setState(s: Partial<State>) { state = { ...state, ...s }; listeners.forEach((l) => l(state)); }

const scripts = new Map<string, Promise<void>>();
export function loadScript(src: string): Promise<void> {
  if (!scripts.has(src)) {
    scripts.set(src, new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.async = true; s.onload = () => res(); s.onerror = () => { scripts.delete(src); rej(new Error(`No se pudo cargar ${src}`)); };
      document.head.appendChild(s);
    }));
  }
  return scripts.get(src)!;
}

let client: any = null;
let waiting: { res: (t: string) => void; rej: (e: Error) => void } | null = null;
let inflight: Promise<string> | null = null;
let renewTimer = 0;

async function getClient() {
  if (!CLIENT_ID) throw new Error('Falta VITE_GOOGLE_CLIENT_ID');
  await loadScript('https://accounts.google.com/gsi/client');
  if (!client) {
    client = window.google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      callback: (r: any) => {
        const w = waiting; waiting = null;
        if (r.error || !r.access_token) { w?.rej(new Error(r.error_description || r.error || 'sin token')); return; }
        setToken(r.access_token, Number(r.expires_in) || 3600);
        w?.res(r.access_token);
      },
      error_callback: (e: any) => { const w = waiting; waiting = null; w?.rej(new Error(e?.type || 'popup')); },
    });
  }
  return client;
}

function setToken(value: string, expiresIn: number) {
  token = { value, exp: Date.now() + expiresIn * 1000 };
  try { sessionStorage.setItem(TOKEN_KEY, JSON.stringify(token)); } catch { /* */ }
  setState({ status: 'signedIn' });
  scheduleRenew();
}
function scheduleRenew() {
  clearTimeout(renewTimer);
  if (!token) return;
  // Renueva 5 minutos antes de caducar, sin interrumpir la lectura.
  renewTimer = window.setTimeout(() => { requestToken(false).catch(() => setState({ status: 'expired' })); }, Math.max(10_000, token.exp - Date.now() - 5 * 60_000));
}
if (token) scheduleRenew();

/** Pide un token. interactive=false intenta renovar sin mostrar consentimiento. */
export function requestToken(interactive: boolean): Promise<string> {
  if (inflight) return inflight;
  inflight = (async () => {
    const c = await getClient();
    return new Promise<string>((res, rej) => {
      waiting = { res, rej };
      const hint = readStr(HINT_KEY) || undefined;
      c.requestAccessToken({ prompt: interactive ? (hint ? '' : 'select_account') : 'none', login_hint: hint });
    });
  })().finally(() => { inflight = null; });
  return inflight;
}

export class AuthNeeded extends Error { constructor() { super('auth'); } }

export async function getToken(): Promise<string> {
  if (token && token.exp > Date.now() + 60_000) return token.value;
  if (state.status === 'signedOut') throw new AuthNeeded();
  try { return await requestToken(false); } catch { setState({ status: 'expired' }); throw new AuthNeeded(); }
}

/** fetch a la Drive API con el token; ante un 401 renueva el token y reintenta una vez. */
export async function driveFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const full = url.startsWith('http') ? url : DRIVE + url;
  for (let attempt = 0; ; attempt++) {
    const tk = await getToken();
    const r = await fetch(full, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${tk}` } });
    if (r.status === 401 && attempt === 0) { token = null; continue; }
    if (!r.ok) throw new Error(`Drive ${r.status}`);
    return r;
  }
}
export const driveJSON = <T,>(url: string) => driveFetch(url).then((r) => r.json() as Promise<T>);

async function loadUser() {
  try {
    const a = await driveJSON<{ user: { displayName: string; emailAddress: string; photoLink?: string } }>('/about?fields=user');
    const user = { name: a.user.displayName, email: a.user.emailAddress, photo: a.user.photoLink };
    writeStr(HINT_KEY, user.email);
    try { sessionStorage.setItem('g.user', JSON.stringify(user)); } catch { /* */ }
    setState({ user });
  } catch { /* el nombre es solo decorativo */ }
}

export async function signIn() {
  await requestToken(true);
  await loadUser();
}
export function signOut() {
  const t = token?.value;
  token = null; clearTimeout(renewTimer);
  try { sessionStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem('g.user'); } catch { /* */ }
  writeStr(HINT_KEY, null);
  if (t) window.google?.accounts?.oauth2?.revoke?.(t, () => {});
  setState({ status: 'signedOut', user: null });
}

const Ctx = createContext<State>(state);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [s, set] = useState(state);
  useEffect(() => {
    listeners.add(set);
    if (state.status === 'signedIn' && !state.user) loadUser();
    return () => { listeners.delete(set); };
  }, []);
  return <Ctx.Provider value={s}>{children}</Ctx.Provider>;
}
export function useAuth() {
  const s = useContext(Ctx);
  return { ...s, configured: !!CLIENT_ID, signIn, signOut };
}

/** Google Picker para elegir la carpeta raíz. Devuelve el id o null si se cancela. */
export async function pickFolder(): Promise<{ id: string; name: string } | null> {
  const tk = await getToken();
  await loadScript('https://apis.google.com/js/api.js');
  await new Promise<void>((res) => window.gapi.load('picker', () => res()));
  const g = window.google.picker;
  return new Promise((res) => {
    const view = new g.DocsView(g.ViewId.FOLDERS).setIncludeFolders(true).setSelectFolderEnabled(true).setMimeTypes('application/vnd.google-apps.folder');
    const shared = new g.DocsView(g.ViewId.FOLDERS).setIncludeFolders(true).setSelectFolderEnabled(true).setOwnedByMe(false);
    const picker = new g.PickerBuilder()
      .addView(view).addView(shared)
      .enableFeature(g.Feature.SUPPORT_DRIVES)
      .setOAuthToken(tk)
      .setDeveloperKey(API_KEY)
      .setCallback((d: any) => {
        if (d.action === g.Action.PICKED) res({ id: d.docs[0].id, name: d.docs[0].name });
        else if (d.action === g.Action.CANCEL) res(null);
      })
      .build();
    picker.setVisible(true);
  });
}
