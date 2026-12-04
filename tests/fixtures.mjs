// Genera los archivos de prueba: PDFs mínimos, portadas, research.json y citations.bib.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** PDF válido con `n` páginas; cada página dice "<label> page <i>". */
export function makePdf(n, label = 'Test') {
  const objs = [];
  const add = (s) => { objs.push(s); return objs.length; };
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const pagesId = add(null); // se rellena después
  const kids = [];
  for (let i = 1; i <= n; i++) {
    const text = `BT /F1 24 Tf 72 700 Td (${label} page ${i}) Tj ET`;
    const content = add(`<< /Length ${text.length} >>\nstream\n${text}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${content} 0 R >>`));
  }
  objs[pagesId - 1] = `<< /Type /Pages /Count ${n} /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] >>`;
  const catalog = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  let out = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

export const research = {
  author: 'Marcus Escalona',
  updated: '2026-11-30',
  articles: [
    {
      id: 'planet-formation', type: 'review', version: '1.1', date: '2026-10-01', pages: { en: 4, es: 4 }, figures: 6, references: 120, doi: '10.5281/zenodo.0000001',
      title: { en: 'Planet formation: a review', es: 'Formación planetaria: una revisión', it: 'Formazione planetaria', ca: 'Formació planetària' },
      summary: { en: 'From dust to planets.', es: 'Del polvo a los planetas.', it: 'Dalla polvere ai pianeti.', ca: 'De la pols als planetes.' },
      keywords: ['planets'],
      files: { en: 'assets/research/planet-formation/planet-formation-review-v1.1-en.pdf', es: 'assets/research/planet-formation/formacion-planetaria-revision-v1.1-es.pdf' },
      covers: { en: 'assets/research/planet-formation/cover-en.webp', es: 'assets/research/planet-formation/cover-es.webp' },
    },
    {
      id: 'gravitational-waves', type: 'review', version: '1.0', date: '2026-11-15', pages: { en: 5, es: 5 }, figures: 4, references: 90, doi: '10.5281/zenodo.0000002',
      title: { en: 'Gravitational waves: a review', es: 'Ondas gravitacionales: una revisión', it: 'Onde gravitazionali', ca: 'Ones gravitacionals' },
      summary: { en: 'Ripples in spacetime.', es: 'Ondulaciones del espacio-tiempo.', it: 'Increspature.', ca: 'Ondulacions.' },
      keywords: ['gw'],
      files: { en: 'assets/research/gravitational-waves/gravitational-waves-review-v1.0-en.pdf', es: 'assets/research/gravitational-waves/ondas-gravitacionales-revision-v1.0-es.pdf' },
      covers: { en: 'assets/research/gravitational-waves/cover-en.webp', es: 'assets/research/gravitational-waves/cover-es.webp' },
      source: 'assets/research/gravitational-waves/latex-source.zip',
    },
  ],
};

export const bib = `@article{escalona2026planet,
  author = {Escalona, Marcus},
  title = {Planet formation: a review},
  year = {2026},
  doi = {10.5281/zenodo.0000001}
}

@article{escalona2026gw,
  author = {Escalona, Marcus},
  title = {Gravitational waves: a review},
  year = {2026},
  doi = {10.5281/zenodo.0000002}
}
`;

/** Escribe la carpeta research/ de prueba dentro de `dir`. */
export function writeResearch(dir) {
  const r = join(dir, 'research');
  for (const a of research.articles) {
    mkdirSync(join(r, a.id), { recursive: true });
    for (const l of ['en', 'es']) {
      writeFileSync(join(dir, a.files[l].replace(/^assets\//, '')), makePdf(a.pages[l], `${a.id} ${l}`));
      writeFileSync(join(dir, a.covers[l].replace(/^assets\//, '')), PNG);
    }
    if (a.source) writeFileSync(join(dir, a.source.replace(/^assets\//, '')), Buffer.from('PK\x05\x06' + '\0'.repeat(18), 'latin1'));
  }
  writeFileSync(join(r, 'research.json'), JSON.stringify(research, null, 2));
  writeFileSync(join(r, 'citations.bib'), bib);
}
