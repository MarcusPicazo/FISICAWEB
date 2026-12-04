// Prueba de extremo a extremo contra el Emulator Suite.
// Requisitos: `npm run emulators` + `VITE_USE_EMULATORS=true npm run dev` + seed en el emulador.
// Uso: node tests/e2e.mjs <carpeta-con-libros-de-prueba>
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const BASE = process.env.BASE || 'http://localhost:5173';
const LIB_DIR = process.argv[2];
const errors = [];
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
const step = (s) => console.log('▶', s);

// 1. Sin sesión: portada pública
step('Visitante: la portada muestra los artículos públicos');
await page.goto(BASE + '/');
await page.getByRole('heading', { name: /Formación planetaria: una revisión/ }).waitFor();
await page.getByRole('heading', { name: /Ondas gravitacionales/ }).waitFor();
assert.equal(await page.getByRole('link', { name: 'Leer EN y ES lado a lado' }).count(), 2);

step('Visitante: lado a lado abre dos PDF distintos');
await page.getByRole('link', { name: 'Leer EN y ES lado a lado' }).first().click();
await page.waitForURL(/izq=article-.*-en&der=article-.*-es/);
await page.locator('section[aria-label="Panel izquierdo"] canvas').first().waitFor();
await page.locator('section[aria-label="Panel derecho"] canvas').first().waitFor();
const titles = await page.locator('section h2').allTextContents();
assert.notEqual(titles[0], titles[1]);

// 2. Con sesión del administrador
step('Admin: iniciar sesión');
await page.goto(BASE + '/admin');
await page.waitForFunction(() => !!window.__testSignIn);
await page.evaluate(() => window.__testSignIn('marcuspicazo@outlook.com'));
await page.getByRole('heading', { name: 'Todos los archivos' }).waitFor();
await page.getByRole('button', { name: /Mecánica cuántica/ }).waitFor();

step('Admin: subir carpeta completa (con subcarpetas)');
await page.getByRole('button', { name: /Mecánica cuántica/ }).first().click();
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: /Subir carpeta/ }).click()]);
await chooser.setFiles(LIB_DIR);
await page.getByRole('heading', { name: /Subir archivos \(4\/4\)/ }).waitFor({ timeout: 120000 });
await page.getByRole('button', { name: /^🗀 libros/ }).click();
await page.getByRole('button', { name: /^🗀 Cuantica/ }).click();
await page.getByRole('button', { name: /Abrir: griffiths-demo/ }).waitFor();

step('Admin: duplicado detectado por hash');
const [ch2] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: /Subir archivos/ }).first().click()]);
await ch2.setFiles(LIB_DIR + '/lista.txt');
await page.getByText(/Ya existe un archivo idéntico/).waitFor();
await page.getByRole('button', { name: 'Omitir' }).click();

step('Admin: renombrar');
await page.getByRole('button', { name: 'Acciones: griffiths-demo' }).click();
await page.getByRole('menuitem', { name: 'Renombrar' }).click();
await page.getByLabel('Título').fill('Libro cuántico');
await page.getByRole('button', { name: 'Guardar' }).click();
await page.getByRole('button', { name: 'Abrir: Libro cuántico' }).waitFor();

step('Admin: mover a Otros');
await page.getByRole('button', { name: 'Acciones: Libro cuántico' }).click();
await page.getByRole('menuitem', { name: 'Mover', exact: true }).click();
await page.getByLabel('Elige la carpeta de destino').selectOption('otros');
await page.getByRole('button', { name: 'Guardar' }).click();
await page.getByRole('button', { name: 'Abrir: Libro cuántico' }).waitFor({ state: 'detached' });
await page.getByRole('button', { name: /^Otros/ }).click();
await page.getByRole('button', { name: 'Abrir: Libro cuántico' }).waitFor();

step('Admin: borrar → papelera → restaurar');
await page.getByRole('button', { name: 'Acciones: Libro cuántico' }).click();
await page.getByRole('menuitem', { name: 'Mover a la papelera' }).click();
await page.getByRole('button', { name: 'Abrir: Libro cuántico' }).waitFor({ state: 'detached' });
await page.getByRole('button', { name: /^Papelera/ }).click();
await page.getByRole('button', { name: 'Acciones: Libro cuántico' }).click();
await page.getByRole('menuitem', { name: 'Restaurar' }).click();
await page.getByRole('button', { name: /^Otros/ }).click();
await page.getByRole('button', { name: 'Abrir: Libro cuántico' }).waitFor();

step('Admin: búsqueda');
await page.getByLabel('Buscar en la biblioteca').fill('sakurai');
await page.getByRole('heading', { name: 'Otros' }).waitFor();
await page.getByRole('button', { name: /^Todos los archivos/ }).click();
await page.getByRole('button', { name: 'Abrir: sakurai-demo' }).waitFor();
await page.getByLabel('Buscar en la biblioteca').fill('');

step('Pantalla dividida: comparar dos PDF, divisor y URL');
await page.getByRole('checkbox', { name: 'sakurai-demo' }).check();
await page.getByRole('checkbox', { name: 'Libro cuántico' }).check();
await page.getByRole('button', { name: /Comparar/ }).click();
await page.waitForURL(/izq=.+&der=.+/);
await page.locator('section[aria-label="Panel izquierdo"] canvas').first().waitFor();
await page.locator('section[aria-label="Panel derecho"] canvas').first().waitFor();
const sep = page.getByRole('separator', { name: 'Divisor entre paneles' });
const box = await sep.boundingBox();
await page.mouse.move(box.x + 4, box.y + 300); await page.mouse.down();
await page.mouse.move(box.x - 400, box.y + 300, { steps: 5 }); await page.mouse.up();
const now = Number(await sep.getAttribute('aria-valuenow'));
assert.ok(now < 30 && now >= 20, 'divisor arrastrado: ' + now);
await page.mouse.move(box.x - 2000, box.y + 300);
await page.getByRole('button', { name: /Volver a 50\/50/ }).click();
assert.equal(await sep.getAttribute('aria-valuenow'), '50');

step('Libro de 800 páginas: ir a página 640 y buscar');
const right = page.locator('section[aria-label="Panel derecho"]');
const rightTitle = await right.locator('h2').textContent();
const big = rightTitle === 'Libro cuántico' ? right : page.locator('section[aria-label="Panel izquierdo"]');
const pg = big.getByLabel('Ir a la página');
await pg.fill('640'); await pg.press('Enter');
await page.waitForURL(/(pi|pd)=640/);
const canvases = await big.locator('canvas').count();
assert.ok(canvases < 20, 'solo se renderizan páginas visibles: ' + canvases);
await big.click({ position: { x: 300, y: 300 } });
await page.keyboard.press('Control+f');
await page.keyboard.type('section 700');
await big.getByText(/1 coincidencias/).waitFor({ timeout: 60000 });
await page.waitForURL(/(pi|pd)=700/);

step('Restaurar estado desde la URL');
const url = page.url();
await page.goto('about:blank'); await page.goto(url);
await big.getByLabel('Ir a la página').waitFor();
await page.waitForFunction(() => [...document.querySelectorAll('input[id$="-pg"]')].some((i) => i.value === '700'));

step('Ctrl+\\ alterna la pantalla dividida');
await page.keyboard.press('Escape');
await page.locator('body').click({ position: { x: 5, y: 5 } });
await page.keyboard.press('Control+Backslash');
await page.getByRole('separator').waitFor({ state: 'detached' });
await page.keyboard.press('Control+Backslash');
await page.getByRole('separator').waitFor();

step('Visitante (contexto nuevo) no puede abrir un privado');
const anon = await browser.newPage();
anon.on('pageerror', (e) => errors.push(String(e)));
const privateId = new URL(url).searchParams.get('izq');
await anon.goto(`${BASE}/ver?izq=${privateId}`);
await anon.getByRole('alert').waitFor();

await page.screenshot({ path: process.env.SHOT || 'split.png' });
// Los 403 esperados del visitante no son errores de la app; los filtramos.
const real = errors.filter((e) => !/403|permission|Permission|insufficient/i.test(e));
console.log(real.length ? 'Errores de consola:\n' + real.join('\n') : '✓ Sin errores en la consola');
await browser.close();
assert.equal(real.length, 0);
console.log('✓ E2E OK');
