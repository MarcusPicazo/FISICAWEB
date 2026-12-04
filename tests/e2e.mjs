// Prueba E2E con Playwright. Simula Google (accounts.google.com y googleapis.com) con respuestas
// falsas: no hace falta ninguna credencial real. Uso: npm test
import { spawn, execSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { chromium } from 'playwright';
import { makePdf, PNG, writeResearch } from './fixtures.mjs';

const PORT = 4179, BASE = `http://localhost:${PORT}`;
const OUT = 'dist-e2e';

// ---------- Build con variables de prueba + datos de research ----------
rmSync(OUT, { recursive: true, force: true });
execSync(`npx vite build --outDir ${OUT} --logLevel warn`, {
  stdio: 'inherit',
  env: { ...process.env, VITE_GOOGLE_CLIENT_ID: 'test-client.apps.googleusercontent.com', VITE_GOOGLE_API_KEY: 'test-key', VITE_DRIVE_ROOT_FOLDER_ID: 'ROOT' },
});
writeResearch(OUT);
const server = spawn('node_modules/.bin/vite', ['preview', '--outDir', OUT, '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
process.on('exit', () => server.kill());
await new Promise((res, rej) => {
  server.stdout.on('data', (d) => String(d).includes(String(PORT)) && res());
  server.on('exit', (c) => rej(new Error('preview salió con ' + c)));
  setTimeout(() => rej(new Error('preview no arrancó')), 20000);
});

// ---------- Google Drive falso ----------
const FOLDER = 'application/vnd.google-apps.folder';
const DRIVE = [
  { id: 'F1', name: 'Física', mimeType: FOLDER, parents: ['ROOT'] },
  { id: 'F2', name: 'Cuántica', mimeType: FOLDER, parents: ['F1'] },
  { id: 'F3', name: 'Matemáticas', mimeType: FOLDER, parents: ['ROOT'] },
  { id: 'D1', name: 'Mecánica clásica.pdf', mimeType: 'application/pdf', parents: ['F1'], body: makePdf(6, 'Drive mecanica') },
  { id: 'D2', name: 'Libro grande.pdf', mimeType: 'application/pdf', parents: ['F2'], body: makePdf(800, 'Big book') },
  { id: 'D3', name: 'Álgebra lineal.pdf', mimeType: 'application/pdf', parents: ['F3'], body: makePdf(2, 'Algebra') },
  { id: 'D4', name: 'notas.md', mimeType: 'text/markdown', parents: ['ROOT'], body: Buffer.from('# Notas de prueba\n\nHola **Drive**.') },
  { id: 'D5', name: 'foto.png', mimeType: 'image/png', parents: ['F2'], body: PNG, thumb: true },
  { id: 'D6', name: 'Hoja de cálculo', mimeType: 'application/vnd.google-apps.spreadsheet', parents: ['ROOT'] },
];
for (let i = 0; i < 230; i++) DRIVE.push({ id: `M${i}`, name: `Apunte ${String(i).padStart(3, '0')}.txt`, mimeType: 'text/plain', parents: ['F3'], body: Buffer.from(`apunte ${i}`) });

const meta = (f) => ({
  id: f.id, name: f.name, mimeType: f.mimeType, parents: f.parents, modifiedTime: '2026-11-0' + ((f.id.charCodeAt(1) % 9) + 1) + 'T10:00:00Z',
  ...(f.body ? { size: String(f.body.length) } : {}),
  ...(f.thumb ? { thumbnailLink: 'https://lh3.googleusercontent.com/thumb-' + f.id } : {}),
  webViewLink: f.mimeType === FOLDER ? `https://drive.google.com/drive/folders/${f.id}` : `https://drive.google.com/file/d/${f.id}/view`,
});
const state = { expireNext: false, allow401: false, driveCalls: [] };

async function fakeGoogle(context) {
  await context.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({
    contentType: 'text/javascript',
    body: `window.google = window.google || {};
      window.google.accounts = { oauth2: {
        initTokenClient(cfg) { return { requestAccessToken(o) {
          window.__tokenRequests = (window.__tokenRequests || []).concat([o && o.prompt]);
          setTimeout(() => cfg.callback({ access_token: 'tok-' + Date.now() + '-' + Math.random(), expires_in: 3600 }), 30);
        } }; },
        revoke(t, cb) { cb && cb(); },
      } };`,
  }));
  await context.route('https://lh3.googleusercontent.com/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
  await context.route('https://www.googleapis.com/drive/v3/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const auth = req.headers()['authorization'] || '';
    state.driveCalls.push(url.pathname + url.search);
    if (!auth.startsWith('Bearer tok-')) return route.fulfill({ status: 401, json: { error: 'no auth' } });
    if (state.expireNext && url.searchParams.get('alt') === 'media') { state.expireNext = false; return route.fulfill({ status: 401, json: { error: 'expired' } }); }
    const path = url.pathname.replace('/drive/v3', '');
    if (path === '/about') return route.fulfill({ json: { user: { displayName: 'Marcus Prueba', emailAddress: 'marcus@example.com' } } });
    if (path === '/files') {
      const q = url.searchParams.get('q') || '';
      const parents = [...q.matchAll(/'([^']+)' in parents/g)].map((m) => m[1]);
      const name = q.match(/name contains '((?:[^'\\]|\\.)*)'/)?.[1]?.toLowerCase();
      const onlyFolders = q.includes(`mimeType='${FOLDER}'`);
      const noFolders = q.includes(`mimeType != '${FOLDER}'`);
      let list = DRIVE.filter((f) => (!parents.length || f.parents.some((p) => parents.includes(p)))
        && (!name || f.name.toLowerCase().includes(name)) && (!onlyFolders || f.mimeType === FOLDER) && (!noFolders || f.mimeType !== FOLDER));
      const size = Number(url.searchParams.get('pageSize') || 100);
      const start = Number(url.searchParams.get('pageToken') || 0);
      const page = list.slice(start, start + size);
      return route.fulfill({ json: { files: page.map(meta), ...(start + size < list.length ? { nextPageToken: String(start + size) } : {}) } });
    }
    const id = decodeURIComponent(path.split('/')[2] || '');
    if (id === 'ROOT') return route.fulfill({ json: { id: 'ROOT', name: 'Biblioteca', mimeType: FOLDER, webViewLink: 'https://drive.google.com/drive/folders/ROOT' } });
    const f = DRIVE.find((x) => x.id === id);
    if (!f) return route.fulfill({ status: 404, json: { error: 'not found' } });
    if (url.searchParams.get('alt') === 'media') return route.fulfill({ contentType: f.mimeType, body: f.body });
    return route.fulfill({ json: meta(f) });
  });
}

// ---------- Utilidades ----------
const errors = [];
let failures = 0, passed = 0;
async function step(name, fn) {
  try { await fn(); passed++; console.log(`  ✓ ${name}`); }
  catch (e) { failures++; console.log(`  ✗ ${name}\n    ${String(e.stack || e).split('\n').slice(0, 4).join('\n    ')}`); }
}
function assert(c, msg) { if (!c) throw new Error(msg); }
async function newPage(context) {
  const page = await context.newPage();
  page.on('console', (m) => {
    // El 401 que simula un token caducado es intencionado: Chrome lo anota como error de red.
    if (m.type() === 'error' && !(state.allow401 && /status of 401/.test(m.text()))) errors.push(`[console] ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  return page;
}
const canvasPainted = (page, sel) => page.waitForFunction((s) => {
  const c = document.querySelector(s);
  if (!c || !c.width) return false;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  for (let i = 0; i < d.length; i += 4 * 7) if (d[i + 3] > 0 && d[i] < 120) return true; // hay texto negro
  return false;
}, sel, { timeout: 15000 });
const textOf = (page, sel) => page.waitForFunction((s) => document.querySelector(s)?.textContent || '', sel, { timeout: 15000 }).then((h) => h.jsonValue());

// CHROMIUM_PATH permite usar un Chromium ya instalado (p. ej. /opt/pw-browsers/chromium).
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
try {
  // ======== 1. Portada pública ========
  console.log('Portada pública (sin sesión)');
  const pub = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true, viewport: { width: 1400, height: 900 } });
  await fakeGoogle(pub);
  let page = await newPage(pub);
  await page.goto(BASE + '/');

  await step('muestra los 2 artículos desde research.json', async () => {
    await page.locator('[data-article]').nth(1).waitFor();
    assert(await page.locator('[data-article]').count() === 2, 'no hay 2 artículos');
    const txt = await page.locator('main').innerText();
    assert(txt.includes('Formación planetaria: una revisión') && txt.includes('Ondas gravitacionales: una revisión'), 'faltan títulos');
    assert(txt.includes('Del polvo a los planetas.'), 'falta resumen');
    assert(/Versión 1\.1/.test(txt) && /4 páginas/.test(txt), 'falta versión/páginas');
    const src = await page.locator('[data-article="planet-formation"] img').getAttribute('src');
    assert(src === '/research/planet-formation/cover-es.webp', 'ruta de portada no convertida: ' + src);
    assert(await page.locator('[data-article="planet-formation"] img').evaluate((i) => i.complete && i.naturalWidth > 0), 'portada no carga');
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

  await step('"Leer EN y ES lado a lado" abre dos paneles', async () => {
    await page.goto(BASE + '/');
    await page.locator('[data-article="gravitational-waves"]').getByRole('link', { name: 'Leer EN y ES lado a lado' }).click();
    await canvasPainted(page, '[data-side=left] canvas');
    await canvasPainted(page, '[data-side=right] canvas');
    const u = decodeURIComponent(page.url());
    assert(u.includes('izq=research:gravitational-waves:en') && u.includes('der=research:gravitational-waves:es'), u);
    assert((await page.locator('[data-side=right] h2').innerText()).includes('(ES)'), 'panel derecho no es ES');
  });

  await step('Drive en la URL sin sesión pide iniciar sesión y luego abre el archivo', async () => {
    await page.goto(BASE + '/ver?izq=research:planet-formation:en&der=drive:D1');
    await page.locator('[data-side=right]').getByText('Inicia sesión para abrirlo').waitFor();
    await canvasPainted(page, '[data-side=left] canvas');
    await page.locator('[data-side=right]').getByRole('button', { name: 'Iniciar sesión con Google' }).click();
    await canvasPainted(page, '[data-side=right] canvas');
    assert((await page.locator('[data-side=right] h2').innerText()) === 'Mecánica clásica.pdf', 'no abrió D1');
    assert((await page.locator('[data-side=left] h2').innerText()).includes('Planet formation'), 'perdió el panel izquierdo');
  });
  await pub.close();

  // ======== 2. Biblioteca con sesión simulada ========
  console.log('Biblioteca de Drive (sesión simulada)');
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await fakeGoogle(ctx);
  page = await newPage(ctx);
  await page.goto(BASE + '/biblioteca');

  await step('iniciar sesión y cargar el árbol de carpetas', async () => {
    await page.getByRole('button', { name: 'Iniciar sesión con Google' }).click();
    await page.getByRole('tree').getByRole('button', { name: /Física/ }).waitFor();
    await page.getByRole('tree').getByRole('button', { name: /Matemáticas/ }).waitFor();
    await page.getByRole('button', { name: /Cerrar sesión \(Marcus\)/ }).waitFor();
    await page.getByRole('tree').getByRole('button', { name: /Física/ }).click();
    await page.getByRole('tree').getByRole('button', { name: /Cuántica/ }).click(); // anidada
    await page.locator('[data-entry=D2]').waitFor();
    await page.locator('[data-entry=D5] img').waitFor();
    const crumbs = await page.getByRole('navigation', { name: 'Ruta' }).innerText();
    assert(crumbs.includes('Biblioteca') && crumbs.includes('Física') && crumbs.includes('Cuántica'), 'ruta: ' + crumbs);
  });

  await step('paginación con pageToken en carpetas grandes', async () => {
    await page.getByRole('tree').getByRole('button', { name: /Matemáticas/ }).click();
    await page.locator('[data-entry=D3]').waitFor();
    const before = await page.locator('[data-entry]').count();
    await page.getByRole('button', { name: 'Cargar más' }).click();
    await page.waitForFunction((n) => document.querySelectorAll('[data-entry]').length > n, before);
    assert(await page.locator('[data-entry]').count() === 231, 'faltan elementos: ' + (await page.locator('[data-entry]').count()));
  });

  await step('vista de lista, filtro por tipo y orden', async () => {
    await page.getByRole('button', { name: /Lista/ }).click();
    await page.locator('table tbody tr').first().waitFor();
    await page.selectOption('#type', 'pdf');
    assert(await page.locator('tbody tr').count() === 1, 'filtro PDF');
    await page.selectOption('#type', 'all');
    await page.selectOption('#sort', 'name');
    await page.getByRole('button', { name: '↑' }).click();
    const first = await page.locator('tbody tr').first().innerText();
    assert(first.includes('Apunte 229'), 'orden descendente: ' + first);
    await page.getByRole('button', { name: /Cuadrícula/ }).click();
    await page.getByRole('button', { name: '↓' }).click();
  });

  await step('búsqueda en la carpeta actual y en toda la biblioteca', async () => {
    await page.fill('#q', 'grande');
    await page.getByText('Sin resultados.').waitFor(); // no está en Matemáticas
    await page.selectOption('#scope', 'all');
    await page.locator('[data-entry=D2]').waitFor();
    assert((await page.locator('[data-entry=D2]').innerText()).includes('Física / Cuántica'), 'falta la ruta del resultado');
    const searchCall = state.driveCalls.map((c) => new URL('https://x' + c).searchParams)
      .find((sp) => (sp.get('q') || '').includes("name contains 'grande'") && sp.get('q').includes("'F2' in parents") && sp.get('q').includes("'ROOT' in parents"));
    assert(searchCall && searchCall.get('supportsAllDrives') === 'true' && searchCall.get('includeItemsFromAllDrives') === 'true', 'la búsqueda no usa la raíz/subcarpetas o allDrives');
    await page.fill('#q', '');
  });

  await step('abrir un PDF de Drive en el visor (descarga con alt=media y token)', async () => {
    await page.getByRole('tree').getByRole('button', { name: /Física/ }).click();
    await page.locator('[data-entry=D1]').getByRole('button', { name: /Abrir/ }).first().click();
    await page.waitForURL(/drive%3AD1|drive:D1/);
    await canvasPainted(page, '[data-side=left] canvas');
    assert(state.driveCalls.some((c) => c.startsWith('/drive/v3/files/D1?alt=media')), 'no descargó con alt=media');
  });

  await step('markdown y archivos de Google muestran contenido o "Abrir en Drive"', async () => {
    await page.goto(BASE + '/ver?izq=drive:D4&der=drive:D6');
    await page.locator('[data-side=left] .markdown h1').getByText('Notas de prueba').waitFor();
    await page.locator('[data-side=right]').getByRole('link', { name: /Abrir en Drive/ }).first().waitFor();
  });

  await step('pantalla dividida mezcla un artículo y un archivo de Drive', async () => {
    await page.goto(BASE + '/ver?izq=research:planet-formation:en&der=drive:D1');
    await canvasPainted(page, '[data-side=left] canvas');
    await canvasPainted(page, '[data-side=right] canvas');
    assert((await page.locator('[data-side=right] h2').innerText()) === 'Mecánica clásica.pdf', 'derecha');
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

  await step('la URL restaura el estado (archivos y páginas)', async () => {
    await page.goto(BASE + '/ver?izq=research:gravitational-waves:en&der=drive:D1&pi=3&pd=5');
    await canvasPainted(page, '[data-side=right] canvas');
    await page.waitForFunction(() => document.querySelector('[data-side=left] input[inputmode=numeric]')?.value === '3');
    await page.waitForFunction(() => document.querySelector('[data-side=right] input[inputmode=numeric]')?.value === '5');
    await page.reload();
    await page.waitForFunction(() => document.querySelector('[data-side=right] input[inputmode=numeric]')?.value === '5');
  });

  await step('Ctrl/Cmd+\\ alterna la pantalla dividida y ←/→ cambian de página', async () => {
    await page.locator('[data-side=left] [role=img]').first().click();
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => document.querySelector('[data-side=left] input[inputmode=numeric]')?.value === '4');
    await page.keyboard.press('Control+Backslash');
    await page.waitForFunction(() => !new URL(location.href).searchParams.has('der'));
    assert(await page.getByRole('separator').count() === 0, 'sigue dividido');
    await page.keyboard.press('Control+Backslash');
    await page.waitForFunction(() => new URL(location.href).searchParams.get('der') === 'drive:D1');
    await canvasPainted(page, '[data-side=right] canvas');
  });

  await step('Ctrl/Cmd+F enfoca la búsqueda en el documento', async () => {
    await page.locator('[data-side=right] [role=img]').first().click();
    await page.keyboard.press('Control+f');
    const focused = await page.evaluate(() => document.activeElement?.closest('[data-side]')?.getAttribute('data-side') + ':' + document.activeElement?.getAttribute('type'));
    assert(focused === 'right:search', focused);
  });

  await step('el token caducado se renueva sin perder el panel abierto', async () => {
    const reqBefore = await page.evaluate(() => (window.__tokenRequests || []).length);
    state.expireNext = true; state.allow401 = true;
    await page.locator('[data-side=right]').getByRole('button', { name: /Cambiar archivo/ }).click();
    await page.getByRole('searchbox', { name: 'Buscar en la biblioteca' }).fill('lgebra');
    await page.getByRole('button', { name: /Álgebra lineal\.pdf/ }).click();
    await page.waitForFunction(() => document.querySelector('[data-side=right] h2')?.textContent === 'Álgebra lineal.pdf');
    await canvasPainted(page, '[data-side=right] canvas');
    const reqs = await page.evaluate(() => window.__tokenRequests);
    assert(reqs.length > reqBefore && reqs.at(-1) === 'none', 'no renovó en silencio: ' + JSON.stringify(reqs));
    assert((await page.locator('[data-side=left] h2').innerText()).includes('Gravitational'), 'perdió el panel izquierdo');
    state.allow401 = false;
  });

  await step('favoritos, recientes y última página se guardan en localStorage', async () => {
    await page.locator('[data-side=left]').getByRole('button', { name: 'Añadir a favoritos' }).click();
    const ls = await page.evaluate(() => ({ f: localStorage.getItem('lib.favorites'), r: localStorage.getItem('lib.recents'), p: localStorage.getItem('lib.progress') }));
    assert(ls.f.includes('research:gravitational-waves:en'), 'favorito');
    assert(ls.r.includes('drive:D3') && ls.r.includes('drive:D1'), 'recientes');
    assert(JSON.parse(ls.p)['research:gravitational-waves:en'] >= 3, 'progreso: ' + ls.p);
    await page.goto(BASE + '/biblioteca?vista=favorites');
    await page.getByText('Gravitational waves').first().waitFor();
  });

  await step('un libro de 800 páginas no traba el navegador', async () => {
    await page.goto(BASE + '/ver?izq=drive:D2');
    await canvasPainted(page, '[data-side=left] canvas');
    await page.waitForFunction(() => document.querySelector('[data-side=left] form span')?.textContent?.includes('800'));
    const input = page.locator('[data-side=left] input[inputmode=numeric]');
    await input.fill('790'); await input.press('Enter');
    await page.waitForFunction(() => document.querySelector('[data-side=left] [aria-label="Página 790"] canvas')?.width > 0);
    await canvasPainted(page, '[data-side=left] [aria-label="Página 790"] canvas');
    const pagesInDom = await page.locator('[data-side=left] [role=img]').count();
    assert(pagesInDom < 15, `demasiadas páginas en el DOM: ${pagesInDom}`);
    // Desplazamiento rápido: el hilo principal debe seguir respondiendo.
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

  // ======== 3. Consola ========
  await step('no hay errores en la consola', async () => {
    assert(!errors.length, errors.join('\n'));
  });
} finally {
  await browser.close();
  server.kill();
}
console.log(`\n${passed} correctas, ${failures} fallidas`);
process.exit(failures ? 1 : 0);
