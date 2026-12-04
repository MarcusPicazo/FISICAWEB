// Prueba E2E con Playwright, sin cuentas ni servicios externos. Uso: npm test
// Compila el sitio (con su service worker), crea artículos de prueba y prueba la portada,
// Mi biblioteca, la carpeta local, el visor con pantalla dividida y el modo sin conexión.
import { spawn, execSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { makePdf, PNG, writeResearch } from './fixtures.mjs';

const PORT = 4179, BASE = `http://localhost:${PORT}`;
const OUT = 'dist-e2e';

// ---------- Build + datos de research de prueba ----------
rmSync(OUT, { recursive: true, force: true });
execSync(`npx vite build --outDir ${OUT} --logLevel warn`, { stdio: 'inherit' });
writeResearch(OUT);
const server = spawn('node_modules/.bin/vite', ['preview', '--outDir', OUT, '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
process.on('exit', () => server.kill());
await new Promise((res, rej) => {
  server.stdout.on('data', (d) => String(d).includes(String(PORT)) && res());
  server.on('exit', (c) => rej(new Error('preview salió con ' + c)));
  setTimeout(() => rej(new Error('preview no arrancó')), 20000);
});

// ---------- Carpeta local de prueba (en disco, para <input webkitdirectory>) ----------
// Nombres sin acentos: al subir carpetas, Playwright entrega vacíos los archivos con rutas no ASCII.
// Los acentos se prueban con el selector de archivos sueltos (más abajo).
const DIR = mkdtempSync(join(tmpdir(), 'biblioteca-'));
const LIB = join(DIR, 'Mis libros');
const put = (rel, body) => { const p = join(LIB, rel); mkdirSync(join(p, '..'), { recursive: true }); writeFileSync(p, body); };
put('Fisica/Mecanica clasica.pdf', makePdf(6, 'Local mecanica'));
put('Fisica/Cuantica/Libro grande.pdf', makePdf(800, 'Big book'));
put('Fisica/Cuantica/foto.png', PNG);
put('Matematicas/Algebra lineal.pdf', makePdf(2, 'Algebra'));
put('notas.md', '# Notas de prueba\n\nHola **local**.');
for (let i = 0; i < 30; i++) put(`Matematicas/Apunte ${String(i).padStart(2, '0')}.txt`, `apunte ${i}`);

// ---------- Utilidades ----------
const errors = [];
const externalRequests = [];
let failures = 0, passed = 0;
async function step(name, fn) {
  try { await fn(); passed++; console.log(`  ✓ ${name}`); }
  catch (e) { failures++; console.log(`  ✗ ${name}\n    ${String(e.stack || e).split('\n').slice(0, 4).join('\n    ')}`); }
}
function assert(c, msg) { if (!c) throw new Error(msg); }
async function newContext(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, ...opts });
  ctx.on('request', (r) => { if (!r.url().startsWith(BASE) && !/^(data|blob):/.test(r.url())) externalRequests.push(r.url()); });
  return ctx;
}
async function newPage(context) {
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[console] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  return page;
}
/** Simula un navegador sin File System Access API (Safari, iPhone). */
const withoutDirectoryPicker = (ctx) => ctx.addInitScript(() => {
  try { Object.defineProperty(window, 'showDirectoryPicker', { value: undefined, configurable: true }); } catch { /* */ }
});
const canvasPainted = (page, sel) => page.waitForFunction((s) => {
  const c = document.querySelector(s);
  if (!c || !c.width) return false;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  for (let i = 0; i < d.length; i += 4 * 7) if (d[i + 3] > 0 && d[i] < 120) return true; // hay texto negro
  return false;
}, sel, { timeout: 15000 });
const noSignIn = async (page) => {
  const n = await page.getByRole('button', { name: /iniciar sesi|sign in|google/i }).count()
    + await page.getByRole('link', { name: /iniciar sesi|sign in|google/i }).count();
  assert(n === 0, 'hay un botón de inicio de sesión');
  assert(!/google|iniciar sesión|renovar sesión/i.test(await page.locator('body').innerText()), 'el texto menciona Google o la sesión');
};

// CHROMIUM_PATH permite usar un Chromium ya instalado (p. ej. /opt/pw-browsers/chromium).
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
try {
  // ======== 1. Portada pública ========
  console.log('Portada pública');
  const pub = await newContext({ permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true });
  let page = await newPage(pub);
  await page.goto(BASE + '/');

  await step('muestra los 2 artículos desde research.json, sin inicio de sesión', async () => {
    await page.locator('[data-article]').nth(1).waitFor();
    assert(await page.locator('[data-article]').count() === 2, 'no hay 2 artículos');
    const txt = await page.locator('main').innerText();
    assert(txt.includes('Formación planetaria: una revisión') && txt.includes('Ondas gravitacionales: una revisión'), 'faltan títulos');
    assert(txt.includes('Del polvo a los planetas.'), 'falta resumen');
    assert(/Versión 1\.1/.test(txt) && /4 páginas/.test(txt), 'falta versión/páginas');
    const src = await page.locator('[data-article="planet-formation"] img').getAttribute('src');
    assert(src === '/research/planet-formation/cover-es.webp', 'ruta de portada no convertida: ' + src);
    assert(await page.locator('[data-article="planet-formation"] img').evaluate((i) => i.complete && i.naturalWidth > 0), 'portada no carga');
    await page.locator('[data-article="gravitational-waves"]').getByRole('link', { name: 'Código LaTeX' }).waitFor();
    await noSignIn(page);
  });

  await step('"Citar" copia el BibTeX correspondiente', async () => {
    await page.locator('[data-article="gravitational-waves"]').getByRole('button', { name: 'Citar' }).click();
    await page.getByText('BibTeX copiado').waitFor();
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    assert(clip.startsWith('@article{escalona2026gw') && clip.includes('Gravitational waves') && !clip.includes('Planet'), 'BibTeX incorrecto: ' + clip);
  });

  await step('"Descargar" descarga el PDF', async () => {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-article="planet-formation"]').getByRole('link', { name: 'Descargar' }).click()]);
    assert(dl.suggestedFilename() === 'formacion-planetaria-revision-v1.1-es.pdf', 'nombre: ' + dl.suggestedFilename());
  });

  await step('"Leer" abre el visor con el PDF', async () => {
    await page.locator('[data-article="planet-formation"]').getByRole('link', { name: 'Leer', exact: true }).click();
    await page.waitForURL(/\/ver\?izq=research%3Aplanet-formation%3Aes|\/ver\?izq=research:planet-formation:es/);
    await canvasPainted(page, '[data-side=left] canvas');
    assert((await page.locator('[data-side=left] input[inputmode=numeric]').inputValue()) === '1', 'no está en la página 1');
  });

  await step('"Leer EN y ES lado a lado" abre dos PDFs', async () => {
    await page.goto(BASE + '/');
    await page.locator('[data-article="gravitational-waves"]').getByRole('link', { name: 'Leer EN y ES lado a lado' }).click();
    await canvasPainted(page, '[data-side=left] canvas');
    await canvasPainted(page, '[data-side=right] canvas');
    const u = decodeURIComponent(page.url());
    assert(u.includes('izq=research:gravitational-waves:en') && u.includes('der=research:gravitational-waves:es'), u);
    assert((await page.locator('[data-side=left] h2').innerText()).includes('(EN)'), 'panel izquierdo no es EN');
    assert((await page.locator('[data-side=right] h2').innerText()).includes('(ES)'), 'panel derecho no es ES');
  });

  await step('la URL restaura el estado (archivos y páginas)', async () => {
    await page.goto(BASE + '/ver?izq=research:gravitational-waves:en&der=research:gravitational-waves:es&pi=3&pd=5');
    await canvasPainted(page, '[data-side=right] canvas');
    await page.waitForFunction(() => document.querySelector('[data-side=left] input[inputmode=numeric]')?.value === '3');
    await page.waitForFunction(() => document.querySelector('[data-side=right] input[inputmode=numeric]')?.value === '5');
    await page.reload();
    await page.waitForFunction(() => document.querySelector('[data-side=left] input[inputmode=numeric]')?.value === '3');
    await page.waitForFunction(() => document.querySelector('[data-side=right] input[inputmode=numeric]')?.value === '5');
    assert((await page.locator('[data-side=right] h2').innerText()).includes('(ES)'), 'perdió el panel derecho');
  });

  await step('un enlace viejo (drive:…) muestra «ya no está disponible» sin romper el otro panel', async () => {
    await page.goto(BASE + '/ver?izq=research:planet-formation:en&der=drive:D1');
    await page.locator('[data-side=right]').getByText('Este archivo ya no está disponible').waitFor();
    await canvasPainted(page, '[data-side=left] canvas');
    assert((await page.locator('[data-side=left] h2').innerText()).includes('Planet formation'), 'perdió el panel izquierdo');
    await noSignIn(page);
  });
  await pub.close();

  // ======== 2. Mi biblioteca y carpeta local (sin File System Access API) ========
  console.log('Mi biblioteca y carpeta local');
  const ctx = await newContext();
  await withoutDirectoryPicker(ctx);
  page = await newPage(ctx);
  await page.goto(BASE + '/biblioteca');

  await step('muestra «Mis artículos» y «Carpeta local» sin pedir nada', async () => {
    const arts = page.getByRole('list', { name: 'Mis artículos' });
    await arts.locator('[data-entry]').nth(1).waitFor();
    assert(await arts.locator('[data-entry]').count() === 2, 'faltan artículos');
    await page.getByRole('heading', { name: 'Carpeta local' }).waitFor();
    await page.getByText('no se suben a ningún lado').waitFor();
    await page.getByText('no puede recordar carpetas').waitFor(); // explicación de la alternativa
    await noSignIn(page);
  });

  await step('comparar un artículo desde Mi biblioteca (EN y ES lado a lado)', async () => {
    await page.locator('[data-entry="gravitational-waves:es"]').getByRole('button', { name: /Acciones/ }).click();
    await page.getByRole('menuitem', { name: 'Leer EN y ES lado a lado' }).click();
    await canvasPainted(page, '[data-side=left] canvas');
    await canvasPainted(page, '[data-side=right] canvas');
    await page.goto(BASE + '/biblioteca');
  });

  await step('elegir archivos sueltos con el input múltiple', async () => {
    await page.locator('[data-testid=local-files]').setInputFiles([
      { name: 'Física cuántica.pdf', mimeType: 'application/pdf', buffer: makePdf(3, 'Suelto') },
      { name: 'apuntes.md', mimeType: 'text/markdown', buffer: Buffer.from('# Apuntes sueltos\n\nTexto.') },
    ]);
    await page.locator('[data-entry="apuntes.md"]').getByRole('button', { name: /Abrir/ }).first().click();
    await page.locator('[data-side=left] .markdown h1').getByText('Apuntes sueltos').waitFor();
    await page.goBack();
    await page.locator('[data-entry="Física cuántica.pdf"]').getByRole('button', { name: /Abrir/ }).first().click();
    await canvasPainted(page, '[data-side=left] canvas');
    await page.goto(BASE + '/biblioteca'); // recargar pierde los archivos sueltos: se vuelve a elegir
  });

  await step('elegir una carpeta: árbol de subcarpetas y ruta', async () => {
    await page.locator('[data-testid=local-dir]').setInputFiles(LIB);
    const tree = page.getByRole('tree');
    await tree.getByRole('button', { name: /Fisica/ }).click();
    await tree.getByRole('button', { name: /Cuantica/ }).click(); // anidada
    await page.locator('[data-entry="Fisica/Cuantica/Libro grande.pdf"]').waitFor();
    const crumbs = await page.getByRole('navigation', { name: 'Ruta' }).innerText();
    assert(crumbs.includes('Mis libros') && crumbs.includes('Fisica') && crumbs.includes('Cuantica'), 'ruta: ' + crumbs);
  });

  await step('vista de lista, filtro por tipo y orden', async () => {
    await page.getByRole('tree').getByRole('button', { name: /Matematicas/ }).click();
    await page.locator('[data-entry="Matematicas/Algebra lineal.pdf"]').waitFor();
    assert(await page.locator('[data-entry]').count() === 31 + 2, 'elementos: ' + await page.locator('[data-entry]').count()); // + 2 artículos
    await page.getByRole('button', { name: /Lista/ }).click();
    await page.locator('table tbody tr').first().waitFor();
    await page.selectOption('#type', 'pdf');
    assert(await page.locator('tbody tr').count() === 1, 'filtro PDF');
    await page.selectOption('#type', 'all');
    await page.selectOption('#sort', 'name');
    await page.getByRole('button', { name: '↑' }).click();
    const first = await page.locator('tbody tr').first().innerText();
    assert(first.includes('Apunte 29'), 'orden descendente: ' + first);
    await page.getByRole('button', { name: /Cuadrícula/ }).click();
    await page.getByRole('button', { name: '↓' }).click();
  });

  await step('búsqueda por nombre en la carpeta actual y en toda la carpeta', async () => {
    await page.fill('#q', 'grande');
    await page.getByText('Sin resultados.').waitFor(); // no está en Matematicas
    await page.selectOption('#scope', 'all');
    const hit = page.locator('[data-entry="Fisica/Cuantica/Libro grande.pdf"]');
    await hit.waitFor();
    assert((await hit.innerText()).includes('Fisica / Cuantica'), 'falta la ruta del resultado');
    await page.fill('#q', '');
  });

  await step('pantalla dividida mezcla un artículo y un archivo local', async () => {
    await page.getByRole('tree').getByRole('button', { name: /Fisica/ }).first().click();
    await page.locator('[data-entry="Fisica/Mecanica clasica.pdf"]').getByRole('button', { name: /Abrir/ }).first().click();
    await page.waitForURL(/local/);
    await canvasPainted(page, '[data-side=left] canvas');
    await page.getByRole('button', { name: /Alternar pantalla dividida/ }).click();
    await page.locator('[data-side=right]').getByRole('button', { name: 'Elige un archivo' }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Planet formation: a review\s*EN/ }).click();
    await canvasPainted(page, '[data-side=right] canvas');
    assert((await page.locator('[data-side=left] h2').innerText()) === 'Mecanica clasica.pdf', 'izquierda');
    const sp = new URL(page.url()).searchParams;
    assert(sp.get('izq') === 'local:Fisica/Mecanica clasica.pdf' && sp.get('der') === 'research:planet-formation:en', page.url());
  });

  await step('el divisor llega al 20 % y vuelve a 50/50', async () => {
    const sep = page.getByRole('separator');
    const box = await sep.boundingBox();
    await page.mouse.move(box.x + 4, box.y + 200);
    await page.mouse.down();
    await page.mouse.move(5, box.y + 200, { steps: 8 });
    await page.mouse.up();
    assert(await sep.getAttribute('aria-valuenow') === '20', 'no llegó a 20: ' + await sep.getAttribute('aria-valuenow'));
    await page.getByRole('button', { name: /Volver a 50\/50/ }).click();
    assert(await sep.getAttribute('aria-valuenow') === '50', 'no volvió a 50');
  });

  await step('Ctrl/Cmd+\\ alterna la pantalla dividida y ←/→ cambian de página', async () => {
    await page.locator('[data-side=left] [role=img]').first().click();
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => document.querySelector('[data-side=left] input[inputmode=numeric]')?.value === '2');
    await page.keyboard.press('Control+Backslash');
    await page.waitForFunction(() => !new URL(location.href).searchParams.has('der'));
    assert(await page.getByRole('separator').count() === 0, 'sigue dividido');
    await page.keyboard.press('Control+Backslash');
    await page.waitForFunction(() => new URL(location.href).searchParams.get('der') === 'research:planet-formation:en');
    await canvasPainted(page, '[data-side=right] canvas');
  });

  await step('Ctrl/Cmd+F enfoca la búsqueda en el documento', async () => {
    await page.locator('[data-side=right] [role=img]').first().click();
    await page.keyboard.press('Control+f');
    const focused = await page.evaluate(() => document.activeElement?.closest('[data-side]')?.getAttribute('data-side') + ':' + document.activeElement?.getAttribute('type'));
    assert(focused === 'right:search', focused);
  });

  await step('favoritos, recientes y última página se guardan en localStorage', async () => {
    await page.locator('[data-side=right]').getByRole('button', { name: 'Añadir a favoritos' }).click();
    // La última página se guarda con un pequeño retardo (para no escribir en cada desplazamiento).
    await page.waitForFunction(() => (JSON.parse(localStorage.getItem('lib.progress') || '{}')['local:Fisica/Mecanica clasica.pdf'] || 0) >= 2, null, { timeout: 5000 });
    const ls = await page.evaluate(() => ({ f: localStorage.getItem('lib.favorites'), r: localStorage.getItem('lib.recents'), p: localStorage.getItem('lib.progress') }));
    assert(ls.f.includes('research:planet-formation:en'), 'favorito');
    assert(ls.r.includes('local:Fisica/Mecanica clasica.pdf'), 'recientes');
    assert(JSON.parse(ls.p)['local:Fisica/Mecanica clasica.pdf'] >= 2, 'progreso: ' + ls.p);
    await page.goto(BASE + '/biblioteca?vista=favorites');
    await page.getByText('Planet formation').first().waitFor();
  });

  await step('un archivo local sin la carpeta abierta pide volver a abrirla', async () => {
    await page.goto(BASE + '/ver?izq=local:Fisica/Mecanica clasica.pdf');
    await page.locator('[data-side=left]').getByText('Vuelve a abrir la carpeta').waitFor();
  });

  await step('un libro local de 800 páginas no traba el navegador', async () => {
    await page.goto(BASE + '/biblioteca');
    await page.locator('[data-testid=local-dir]').setInputFiles(LIB);
    await page.fill('#q', 'grande');
    await page.selectOption('#scope', 'all');
    await page.locator('[data-entry="Fisica/Cuantica/Libro grande.pdf"]').getByRole('button', { name: /Abrir/ }).first().click();
    await canvasPainted(page, '[data-side=left] canvas');
    await page.waitForFunction(() => document.querySelector('[data-side=left] form span')?.textContent?.includes('800'));
    const input = page.locator('[data-side=left] input[inputmode=numeric]');
    await input.fill('790'); await input.press('Enter');
    await page.waitForFunction(() => document.querySelector('[data-side=left] [aria-label="Página 790"] canvas')?.width > 0);
    await canvasPainted(page, '[data-side=left] [aria-label="Página 790"] canvas');
    const pagesInDom = await page.locator('[data-side=left] [role=img]').count();
    assert(pagesInDom < 15, `demasiadas páginas en el DOM: ${pagesInDom}`);
    const worst = await page.evaluate(async () => {
      const el = document.querySelector('[data-side=left] [tabindex="0"][aria-label*="Página"]');
      let worst = 0;
      for (let i = 0; i < 40; i++) {
        const t0 = performance.now();
        el.scrollTop = Math.random() * el.scrollHeight;
        await new Promise((r) => requestAnimationFrame(() => r()));
        worst = Math.max(worst, performance.now() - t0);
      }
      return worst;
    });
    assert(worst < 500, `fotograma demasiado lento: ${worst.toFixed(0)} ms`);
    console.log(`    (peor fotograma al desplazarse: ${worst.toFixed(0)} ms; páginas en el DOM: ${pagesInDom})`);
  });
  await ctx.close();

  // ======== 3. Con File System Access API (Chrome/Edge) ========
  console.log('Carpeta local con File System Access API');
  const fsa = await newContext();
  page = await newPage(fsa);
  await page.goto(BASE + '/biblioteca');
  await step('ofrece «Abrir carpeta local» en lugar del input', async () => {
    await page.getByRole('button', { name: /Abrir carpeta local/ }).waitFor();
    assert(await page.locator('[data-testid=local-files]').count() === 0, 'muestra el input alternativo');
  });
  await fsa.close();

  // ======== 4. Sin conexión (PWA) ========
  console.log('Sin conexión');
  const off = await newContext();
  page = await newPage(off);
  await step('primera visita: el service worker precachea la app y los artículos', async () => {
    await page.goto(BASE + '/');
    await page.locator('[data-article]').nth(1).waitFor();
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 30000 });
    const cached = await page.evaluate(async () => {
      const names = await caches.keys();
      const urls = [];
      for (const n of names) for (const r of await (await caches.open(n)).keys()) urls.push(new URL(r.url).pathname);
      return urls;
    });
    for (const p of ['/index.html', '/research/research.json', '/research/citations.bib', '/research/gravitational-waves/latex-source.zip',
      '/research/planet-formation/planet-formation-review-v1.1-en.pdf', '/research/gravitational-waves/cover-es.webp'])
      assert(cached.includes(p), 'no está en caché: ' + p);
    assert(cached.some((u) => /pdf\.worker\.min-.*\.mjs$/.test(u)), 'falta el worker de PDF.js');
    const manifest = await page.evaluate(() => fetch('/manifest.webmanifest').then((r) => r.json()));
    assert(manifest.name === 'Biblioteca de Marcus' && manifest.short_name === 'Biblioteca' && manifest.display === 'standalone' && manifest.start_url === '/', 'manifiesto');
    assert(['192x192', '512x512'].every((s) => manifest.icons.some((i) => i.sizes === s)), 'íconos del manifiesto');
  });

  await off.setOffline(true);
  await step('sin red: la portada abre y muestra «Sin conexión»', async () => {
    const r = await page.goto(BASE + '/');
    assert(r.fromServiceWorker(), 'la portada no vino del service worker');
    await page.locator('[data-article]').nth(1).waitFor();
    await page.getByText('Sin conexión').first().waitFor();
    assert(await page.locator('[data-article="planet-formation"] img').evaluate((i) => i.complete && i.naturalWidth > 0), 'portada sin conexión');
  });
  await step('sin red: /biblioteca abre', async () => {
    const r = await page.goto(BASE + '/biblioteca');
    assert(r.fromServiceWorker(), 'no vino del service worker');
    await page.getByRole('list', { name: 'Mis artículos' }).locator('[data-entry]').nth(1).waitFor();
  });
  await step('sin red: un artículo abre en el visor (EN y ES lado a lado)', async () => {
    const r = await page.goto(BASE + '/ver?izq=research:gravitational-waves:en&der=research:gravitational-waves:es&pd=2');
    assert(r.fromServiceWorker(), 'no vino del service worker');
    await canvasPainted(page, '[data-side=left] canvas');
    await canvasPainted(page, '[data-side=right] canvas');
    await page.waitForFunction(() => document.querySelector('[data-side=right] input[inputmode=numeric]')?.value === '2');
  });
  await off.setOffline(false);
  await off.close();

  // ======== 5. Consola y red ========
  await step('no hay errores en la consola', async () => {
    assert(!errors.length, errors.join('\n'));
  });
  await step('no hay peticiones a servidores externos (ni Google)', async () => {
    assert(!externalRequests.length, externalRequests.join('\n'));
  });
} finally {
  await browser.close();
  server.kill();
  rmSync(DIR, { recursive: true, force: true });
}
console.log(`\n${passed} correctas, ${failures} fallidas`);
process.exit(failures ? 1 : 0);
