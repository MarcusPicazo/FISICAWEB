import { Link } from 'react-router-dom';
import { useI18n } from '../i18n';
import { writeStr } from '../lib/store';
import { InstallButton, OfflineBadge } from './Pwa';

export function toggleTheme() {
  const dark = document.documentElement.classList.toggle('dark');
  writeStr('theme', dark ? 'dark' : 'light');
}

export function Header({ children }: { children?: React.ReactNode }) {
  const { t, lang, setLang } = useI18n();
  return (
    <header className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
      <Link to="/" className="font-serif text-xl font-semibold">{t.appName}</Link>
      <OfflineBadge />
      {children}
      <nav aria-label="Principal" className="ml-auto flex items-center gap-2">
        <InstallButton />
        <Link to="/biblioteca" className="btn-ghost">{t.library}</Link>
        <button className="btn-ghost" onClick={() => setLang(lang === 'es' ? 'en' : 'es')} aria-label={t.language} title={t.language}>
          {lang === 'es' ? 'EN' : 'ES'}
        </button>
        <button className="btn-ghost" onClick={toggleTheme} aria-label={t.theme} title={t.theme}>◐</button>
      </nav>
    </header>
  );
}

