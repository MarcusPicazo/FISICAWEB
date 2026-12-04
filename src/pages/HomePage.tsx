import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Header } from '../components/Header';
import { useI18n } from '../i18n';
import { fileNameOf, findBib, loadBib, loadResearch, pickLang, type Article, type ResearchIndex } from '../lib/research';

export default function HomePage() {
  const { t } = useI18n();
  const [data, setData] = useState<ResearchIndex | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => { loadResearch().then(setData).catch(() => setError(true)); }, []);
  const articles = [...(data?.articles || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  return (
    <div className="min-h-dvh">
      <Header />
      <main className="mx-auto max-w-5xl px-4 py-10">
        <section aria-labelledby="hero" className="mb-12">
          <h1 id="hero" className="text-4xl font-semibold sm:text-5xl">{t.appName}</h1>
          <p className="mt-3 max-w-2xl text-lg text-slate-700 dark:text-slate-300">{t.tagline}</p>
        </section>
        <section aria-labelledby="arts">
          <h2 id="arts" className="mb-6 border-b border-slate-200 pb-2 text-2xl dark:border-slate-800">{t.myArticles}</h2>
          {!data && !error && <p>{t.loading}</p>}
          {(error || (data && !articles.length)) && <p className="text-slate-600 dark:text-slate-300">{t.researchMissing}</p>}
          <ul className="space-y-10">
            {articles.map((a) => <ArticleCard key={a.id} a={a} author={data?.author} />)}
          </ul>
        </section>
      </main>
      <footer className="mx-auto max-w-5xl px-4 py-8 text-sm text-slate-600 dark:text-slate-400">
        © {data?.author || 'Marcus Escalona'} · biblioteca.marcusescalona.art{data?.updated ? ` · ${data.updated}` : ''}
      </footer>
    </div>
  );
}

function ArticleCard({ a, author }: { a: Article; author?: string }) {
  const { t, lang } = useI18n();
  const [msg, setMsg] = useState('');
  // Idioma del archivo: el de la interfaz si existe, si no el otro.
  const fl: 'en' | 'es' = a.files[lang] ? lang : a.files.en ? 'en' : 'es';
  const title = pickLang(a.title, lang);
  const summary = pickLang(a.summary, lang);
  const pages = a.pages?.[fl];
  const cite = async () => {
    const e = findBib(await loadBib().catch(() => []), a);
    if (!e) { setMsg(t.citeMissing); return; }
    try { await navigator.clipboard.writeText(e.text); setMsg(t.citeCopied); }
    catch { setMsg(e.text); }
  };
  return (
    <li className="grid gap-6 sm:grid-cols-[180px_1fr]" data-article={a.id}>
      <div className="aspect-[3/4] w-[180px] overflow-hidden rounded border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
        {a.covers?.[fl] && <img src={a.covers[fl]} alt="" loading="lazy" className="h-full w-full object-cover" />}
      </div>
      <article>
        <h3 className="text-2xl font-semibold leading-snug">{title}</h3>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          {author ? `${author} · ` : ''}{a.date ? `${a.date} · ` : ''}{t.version} {a.version}
          {pages ? ` · ${pages} ${t.pages}` : ''}{a.figures ? ` · ${a.figures} ${t.figures}` : ''}{a.references ? ` · ${a.references} ${t.references}` : ''}
          {a.doi ? <> · DOI <a className="underline" href={`https://doi.org/${a.doi}`}>{a.doi}</a></> : null}
        </p>
        {summary && <p className="mt-3 leading-7 text-slate-800 dark:text-slate-200">{summary}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <Link className="btn-primary" to={`/ver?izq=research:${a.id}:${fl}`}>{t.read}</Link>
          <a className="btn" href={a.files[fl]} download={fileNameOf(a.files[fl])}>{t.download}</a>
          {a.files.en && a.files.es && <Link className="btn" to={`/ver?izq=research:${a.id}:en&der=research:${a.id}:es`}>{t.readSideBySide}</Link>}
          <button className="btn" onClick={cite}>{t.cite}</button>
          {a.source && <a className="btn-ghost" href={a.source} download>{t.sourceZip}</a>}
        </div>
        {msg && (msg.startsWith('@')
          ? <pre className="mt-3 overflow-auto rounded bg-slate-100 p-3 text-xs dark:bg-slate-800">{msg}</pre>
          : <p role="status" className="mt-2 text-sm text-green-800 dark:text-green-300">{msg}</p>)}
      </article>
    </li>
  );
}
