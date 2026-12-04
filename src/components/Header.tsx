import { Link } from 'react-router-dom';
import { useI18n } from '../i18n';
import { useAuth } from '../lib/google';
import { writeStr } from '../lib/store';

export function toggleTheme() {
  const dark = document.documentElement.classList.toggle('dark');
  writeStr('theme', dark ? 'dark' : 'light');
}

export function Header({ children }: { children?: React.ReactNode }) {
  const { t, lang, setLang } = useI18n();
  const { status, user, signOut } = useAuth();
  return (
    <header className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
      <Link to="/" className="font-serif text-xl font-semibold">{t.appName}</Link>
      {children}
      <nav aria-label="Principal" className="ml-auto flex items-center gap-2">
        <Link to="/biblioteca" className="btn-ghost">{t.library}</Link>
        <button className="btn-ghost" onClick={() => setLang(lang === 'es' ? 'en' : 'es')} aria-label={t.language} title={t.language}>
          {lang === 'es' ? 'EN' : 'ES'}
        </button>
        <button className="btn-ghost" onClick={toggleTheme} aria-label={t.theme} title={t.theme}>◐</button>
        {status !== 'signedOut' && (
          <button className="btn" onClick={signOut} title={user?.email}>{t.signOut}{user ? ` (${user.name.split(' ')[0]})` : ''}</button>
        )}
      </nav>
    </header>
  );
}

/** Aviso no bloqueante cuando el token caducó y Google pide interacción para renovarlo. */
export function SessionBanner() {
  const { t } = useI18n();
  const { status, signIn } = useAuth();
  if (status !== 'expired') return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 bg-amber-100 px-4 py-2 text-sm text-amber-950 dark:bg-amber-900/60 dark:text-amber-50">
      <span>{t.sessionExpired}</span>
      <button className="btn" onClick={() => signIn().catch(() => {})}>{t.renew}</button>
    </div>
  );
}
