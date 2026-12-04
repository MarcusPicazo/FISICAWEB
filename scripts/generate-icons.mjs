// Genera los íconos PNG de la PWA a partir de public/favicon.svg (usa el Chromium de Playwright).
// Uso: node scripts/generate-icons.mjs
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const svg = readFileSync('public/favicon.svg', 'utf8');
const glyph = svg.match(/<path[^>]*\/>/)[0];
const BG = '#1e293b';
// any: el favicon tal cual (esquinas redondeadas). maskable/apple: fondo completo y el dibujo
// dentro de la zona segura (80 %), para que Android/iOS puedan recortarlo sin cortar el dibujo.
const full = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="${BG}"/><g transform="translate(${pad} ${pad}) scale(${(32 - 2 * pad) / 32})">${glyph}</g></svg>`;
const icons = [
  { file: 'public/pwa-192x192.png', size: 192, svg },
  { file: 'public/pwa-512x512.png', size: 512, svg },
  { file: 'public/maskable-512x512.png', size: 512, svg: full(5) },
  { file: 'public/apple-touch-icon.png', size: 180, svg: full(3) },
];

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const page = await browser.newPage();
for (const i of icons) {
  await page.setViewportSize({ width: i.size, height: i.size });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${i.size}px;height:${i.size}px}</style>${i.svg}`);
  await page.screenshot({ path: i.file, omitBackground: true });
  console.log('✓', i.file);
}
await browser.close();
