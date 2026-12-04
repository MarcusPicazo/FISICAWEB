/**
 * Sube los artículos de Marcus (PDF EN/ES + portadas) desde ./research usando Firebase Admin SDK.
 *
 * Uso (producción):
 *   GOOGLE_APPLICATION_CREDENTIALS=./service-account.json \
 *   FIREBASE_STORAGE_BUCKET=tu-proyecto.firebasestorage.app \
 *   npm run seed
 *
 * Uso (emulador):
 *   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_STORAGE_EMULATOR_HOST=127.0.0.1:9199 \
 *   GCLOUD_PROJECT=demo-biblioteca FIREBASE_STORAGE_BUCKET=demo-biblioteca.appspot.com npm run seed
 *
 * Es idempotente: los IDs son deterministas (article-<carpeta>-<idioma>), así que puedes
 * volver a ejecutarlo tras publicar una versión nueva y se actualizan los documentos.
 */
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';

const ROOT = resolve(process.argv[2] || 'research');
const BUCKET = process.env.FIREBASE_STORAGE_BUCKET;
const AUTHOR = process.env.SEED_AUTHOR || 'Marcus Escalona';
const FOLDER = 'mis-articulos';
const INITIAL = [
  ['mis-articulos', 'Mis artículos'], ['mecanica-clasica', 'Mecánica clásica'], ['electromagnetismo', 'Electromagnetismo'],
  ['termodinamica', 'Termodinámica y mecánica estadística'], ['mecanica-cuantica', 'Mecánica cuántica'],
  ['relatividad-cosmologia', 'Relatividad y cosmología'], ['astrofisica', 'Astrofísica'], ['fisica-matematica', 'Física matemática'], ['otros', 'Otros'],
];

if (!BUCKET) { console.error('Falta FIREBASE_STORAGE_BUCKET (p. ej. mi-proyecto.firebasestorage.app)'); process.exit(1); }
if (!existsSync(join(ROOT, 'research.json'))) { console.error(`No encuentro ${join(ROOT, 'research.json')}`); process.exit(1); }

const usingEmulator = !!process.env.FIRESTORE_EMULATOR_HOST;
initializeApp({
  ...(usingEmulator ? {} : { credential: applicationDefault() }),
  projectId: process.env.GCLOUD_PROJECT || process.env.FIREBASE_PROJECT_ID,
  storageBucket: BUCKET,
});
const db = getFirestore();
const bucket = getStorage().bucket();

type Loc = Partial<Record<'en' | 'es' | 'it' | 'ca', string>>;
interface Meta {
  slug: string; version: string; date: string | null; pages: Partial<Record<'en' | 'es', number>>;
  references: number | null; titles: Loc; abstracts: Loc; authors: string[]; tags: string[]; topic: string;
}

/** Acepta varias formas razonables de research.json (lista, {articles: [...]}, o un mapa por carpeta). */
function readMeta(): Meta[] {
  const raw = JSON.parse(readFileSync(join(ROOT, 'research.json'), 'utf8'));
  const list: any[] = Array.isArray(raw) ? raw : Array.isArray(raw.articles) ? raw.articles
    : Object.entries(raw).map(([slug, v]: [string, any]) => ({ slug, ...v }));
  return list.map((a) => {
    const pages = typeof a.pages === 'number' ? { en: a.pages, es: a.pages } : (a.pages || {});
    const refs = Array.isArray(a.references) ? a.references.length : a.references ?? a.refs ?? null;
    return {
      slug: a.slug || a.id || a.folder || a.dir,
      version: String(a.version ?? '1.0'),
      date: a.date || a.published || a.publishedAt || null,
      pages, references: refs,
      titles: a.titles || a.title || {},
      abstracts: a.abstracts || a.abstract || a.summary || a.summaries || {},
      authors: a.authors || (a.author ? [a.author] : [AUTHOR]),
      tags: a.tags || a.keywords || [],
      topic: a.topic || 'Astrofísica',
    };
  });
}

async function upload(local: string, dest: string, contentType: string) {
  await bucket.upload(local, {
    destination: dest,
    metadata: { contentType, cacheControl: 'public, max-age=3600', metadata: { firebaseStorageDownloadTokens: randomUUID() } },
  });
}

async function main() {
  const batch = db.batch();
  INITIAL.forEach(([id, name], i) => batch.set(db.doc(`folders/${id}`), { name, parentId: null, order: i }, { merge: true }));
  await batch.commit();

  const metas = readMeta();
  const dirs = readdirSync(ROOT).filter((d) => statSync(join(ROOT, d)).isDirectory());
  for (const dir of dirs) {
    const meta = metas.find((m) => m.slug === dir) || metas.find((m) => dir.includes(m.slug) || m.slug?.includes(dir));
    if (!meta) { console.warn(`⚠ ${dir}: sin entrada en research.json, se omite`); continue; }
    const files = readdirSync(join(ROOT, dir));
    const ids: Record<string, string> = {};
    for (const lang of ['en', 'es'] as const) {
      const pdf = files.find((f) => f.toLowerCase().endsWith(`-${lang}.pdf`));
      if (!pdf) { console.warn(`⚠ ${dir}: falta el PDF -${lang}.pdf`); continue; }
      const id = `article-${dir}-${lang}`;
      ids[lang] = id;
      const local = join(ROOT, dir, pdf);
      const buf = readFileSync(local);
      const storagePath = `files/${id}/v/${meta.version}/${pdf}`;
      await upload(local, storagePath, 'application/pdf');
      const cover = files.find((f) => f.toLowerCase() === `cover-${lang}.webp`) || files.find((f) => f.toLowerCase().startsWith('cover'));
      let thumbPath: string | null = null;
      if (cover) { thumbPath = `files/${id}/thumb.webp`; await upload(join(ROOT, dir, cover), thumbPath, 'image/webp'); }
      const ref = db.doc(`files/${id}`);
      const prev = await ref.get();
      await ref.set({
        title: meta.titles[lang] || meta.titles.en || pdf, titles: meta.titles, abstracts: meta.abstracts,
        fileName: pdf, mime: 'application/pdf', authors: meta.authors, year: meta.date ? Number(String(meta.date).slice(0, 4)) : null,
        publisher: 'Biblioteca de Marcus', language: lang, topic: meta.topic, tags: meta.tags, version: meta.version, notes: '',
        visibility: 'public', folderId: FOLDER, size: buf.length, pages: meta.pages[lang] ?? null,
        hash: createHash('sha256').update(buf).digest('hex'), storagePath, thumbPath, trashed: false, trashedAt: null,
        references: meta.references, publishedAt: meta.date, articleKey: dir,
        uploadedAt: prev.exists ? prev.get('uploadedAt') : FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
        versionCount: prev.exists ? prev.get('versionCount') ?? 1 : 1,
      }, { merge: true });
      console.log(`✓ ${id}  (${pdf})`);
    }
    // Enlaza EN ↔ ES para el botón «Leer EN y ES lado a lado»
    if (ids.en && ids.es) {
      await db.doc(`files/${ids.en}`).update({ linkedId: ids.es });
      await db.doc(`files/${ids.es}`).update({ linkedId: ids.en });
      console.log(`  ↔ enlazados ${ids.en} y ${ids.es}`);
    }
  }
  console.log('Listo.');
}
main().catch((e) => { console.error(e); process.exit(1); });
