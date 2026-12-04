import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Header } from '../components/Header';
import { useI18n } from '../i18n';
import { downloadFile, fileUrl, useFiles } from '../lib/data';
import { ARTICLES_FOLDER, type LibFile } from '../lib/types';

export default function HomePage() {
  const { t, lang } = useI18n();
  // La portada muestra siempre solo lo público (también para el admin, como lo ve un visitante).
  const { files, error } = useFiles(false);

  // Agrupa los pares EN/ES en un único artículo y elige la versión del idioma de la interfaz.
  const articles = useMemo(() => {
    const pub = (files || []).filter((f) => f.folderId === ARTICLES_FOLDER);
    const byId = new Map(pub.map((f) => [f.id, f]));
    const seen = new Set<string>();
    const out: { main: LibFile; en?: LibFile; es?: LibFile }[] = [];
    for (const f of pub) {
      if (seen.has(f.id)) continue;
      const other = f.linkedId ? byId.get(f.linkedId) : undefined;
      seen.add(f.id); if (other) seen.add(other.id);
      const pair = [f, other].filter(Boolean) as LibFile[];
      const en = pair.find((x) => x.language === 'en');
      const es = pair.find((x) => x.language === 'es');
      out.push({ main: (lang === 'es' ? es : en) || f, en, es });
    }
    return out.sort((a, b) => (b.main.publishedAt || '').localeCompare(a.main.publishedAt || '') || a.main.title.localeCompare(b.main.title));
  }, [files, lang]);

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
          {error && <p role="alert">{error}</p>}
          {!files && <p>{t.loading}</p>}
          {files && !articles.length && <p className="text-slate-600 dark:text-slate-300">{t.empty}</p>}
          <ul className="space-y-10">
            {articles.map(({ main, en, es }) => <ArticleCard key={main.id} f={main} en={en} es={es} lang={lang} />)}
          </ul>
        </section>
      </main>
      <footer className="mx-auto max-w-5xl px-4 py-8 text-sm text-slate-600 dark:text-slate-400">© Marcus Escalona · biblioteca.marcusescalona.art</footer>
    </div>
  );
}

function ArticleCard({ f, en, es, lang }: { f: LibFile; en?: LibFile; es?: LibFile; lang: 'es' | 'en' }) {
  const { t } = useI18n();
  const [cover, setCover] = useState<string | null>(null);
  useEffect(() => { if (f.thumbPath) fileUrl(f.thumbPath).then(setCover).catch(() => {}); }, [f.thumbPath]);
  const title = f.titles?.[lang] || f.title;
  const abstract = f.abstracts?.[lang] || f.abstracts?.en || f.notes;
  return (
    <li className="grid gap-6 sm:grid-cols-[180px_1fr]">
      <div className="aspect-[3/4] w-[180px] overflow-hidden rounded border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
        {cover && <img src={cover} alt="" loading="lazy" className="h-full w-full object-cover" />}
      </div>
      <article>
        <h3 className="text-2xl font-semibold leading-snug">{title}</h3>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          {f.authors.join(', ')}{f.publishedAt ? ` · ${f.publishedAt}` : ''} · {t.version} {f.version}
          {f.pages ? ` · ${f.pages} ${t.pages}` : ''}{f.references ? ` · ${f.references} ${t.references}` : ''}
        </p>
        {abstract && <p className="mt-3 leading-7 text-slate-800 dark:text-slate-200">{abstract}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <Link className="btn-primary" to={`/ver?izq=${f.id}`}>{t.read}</Link>
          <button className="btn" onClick={() => downloadFile(f)}>{t.download}</button>
          {en && es && <Link className="btn" to={`/ver?izq=${en.id}&der=${es.id}`}>{t.readSideBySide}</Link>}
        </div>
      </article>
    </li>
  );
}
