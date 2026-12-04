# Biblioteca de Marcus

Sitio **100 % estático**, sin servidor, sin base de datos y **sin inicio de sesión**, publicado en Netlify en
**https://biblioteca.marcusescalona.art**. Es una **app instalable (PWA)** que funciona **sin internet**.

- **`/`** – *Mis artículos*: públicos para cualquiera. Se generan desde `public/research/research.json`.
- **`/biblioteca`** – *Mi biblioteca*: **Mis artículos** (listos para abrir o comparar) y tu **carpeta local**
  (tus libros, leídos solo en tu dispositivo; no se sube nada).
- **`/ver`** – visor con **pantalla dividida**. Puedes mezclar un artículo y un archivo local, por ejemplo
  `/ver?izq=research:planet-formation:en&der=local:Física/Mecánica.pdf&pi=12&pd=3`.

**Stack:** React 19 + TypeScript + Vite + Tailwind · PDF.js · vite-plugin-pwa (Workbox) · Netlify.

---

## Qué hace

| Parte | Cómo funciona |
|---|---|
| Mis artículos | Archivos en `public/research/`. La portada muestra portada, título, resumen, versión y páginas, con **Leer**, **Descargar**, **Leer EN y ES lado a lado**, **Citar** (copia la entrada de `citations.bib`) y **Código LaTeX**. |
| Carpeta local | **Abrir carpeta local** (Chrome/Edge en computadora) con árbol de subcarpetas, búsqueda por nombre, filtros por tipo, orden y cuadrícula o lista. La app **recuerda la carpeta**: al volver aparece **Volver a abrir «nombre»** y el navegador pide permiso con un clic. En Safari y iPhone se eligen los archivos con un selector múltiple (no se pueden recordar carpetas). Los archivos **nunca se suben**: se leen solo en tu dispositivo. |
| Visor | PDF (miniaturas, índice, ir a página, zoom, búsqueda, página oscura, pantalla completa), imágenes, `.txt` y `.md`. Solo dibuja las páginas visibles (libros de 800+ páginas sin trabas). |
| Pantalla dividida | Divisor arrastrable 20–80 % y botón 50/50, intercambiar y cerrar paneles, sincronizar desplazamiento. Atajos **Ctrl/Cmd+F** (buscar), **←/→** (página), **Ctrl/Cmd+\\** (dividir). La URL guarda todo. |
| Sin conexión | Después de la primera visita, la app y **todos los artículos** (PDFs, portadas, `research.json`, `citations.bib`, `latex-source.zip`) quedan guardados en el dispositivo. Arriba aparece **Sin conexión** cuando no hay red. Cuando publicas cambios aparece **Hay una versión nueva · Recargar**. |
| Tus datos | Favoritos, recientes, última página leída, tema e idioma se guardan **solo en tu navegador** (localStorage); la carpeta recordada, en IndexedDB. |

Los enlaces antiguos con archivos que ya no existen muestran «Este archivo ya no está disponible» en ese panel,
sin afectar al otro.

---

## 1. Subir tus artículos

Pon los archivos **exactamente** así dentro del repositorio (carpeta `public/research/`, ya creada):

```
public/research/
├── research.json
├── citations.bib
├── README.md
├── planet-formation/
│   ├── planet-formation-review-v1.1-en.pdf
│   ├── formacion-planetaria-revision-v1.1-es.pdf
│   ├── cover-en.webp
│   └── cover-es.webp
└── gravitational-waves/
    ├── gravitational-waves-review-v1.0-en.pdf
    ├── ondas-gravitacionales-revision-v1.0-es.pdf
    ├── cover-en.webp
    ├── cover-es.webp
    └── latex-source.zip
```

Desde la web de GitHub: abre el repositorio → entra en `public` → `research` → **Add file → Upload files** →
arrastra los archivos (para las subcarpetas, arrastra la carpeta completa `planet-formation` y `gravitational-waves`) →
**Commit changes**. Netlify vuelve a publicar solo.

En `research.json` las rutas pueden seguir empezando por `assets/research/...`: la app las convierte a `/research/...`.
Para añadir un artículo nuevo, agrega su carpeta y su entrada en `research.json` (y su BibTeX en `citations.bib`).

---

## 2. Instalar la app

**Computadora (Chrome o Edge):** abre <https://biblioteca.marcusescalona.art> y pulsa **Instalar app** arriba a la
derecha (o el ícono de instalar en la barra de direcciones). Queda como una aplicación más, con su ícono, y abre sin internet.

**iPhone / iPad (Safari):** abre la página, toca **Compartir** (el cuadrado con la flecha) → **Agregar a inicio** → **Agregar**.
La app aparece en la pantalla de inicio y abre sin internet. En iPhone la carpeta local se usa con **Elegir archivos**
(puedes escoger archivos de la app Archivos, también los de iCloud).

**Android (Chrome):** pulsa **Instalar app** o el menú ⋮ → **Instalar app**.

Abre la app una vez con internet para que descargue los artículos (unos 8 MB); desde ahí funciona sin conexión.
Cuando publiques una versión nueva, la app la descarga sola y te avisa **Hay una versión nueva · Recargar**.

---

## 3. Publicar en Netlify

1. Entra en <https://app.netlify.com> → **Add new site → Import an existing project → GitHub** → elige `MarcusPicazo/FISICAWEB`.
2. Rama: **main**. Netlify lee `netlify.toml` (comando `npm run build`, carpeta `dist`). → **Deploy**.
No hace falta ninguna variable de entorno. Cada commit en `main` se publica solo.

`netlify.toml` también hace que `sw.js` y `manifest.webmanifest` se sirvan con `Cache-Control: no-cache`,
para que las actualizaciones de la app lleguen enseguida.

### Dominio `biblioteca.marcusescalona.art`
1. En Netlify: **Domain management → Add a domain** → `biblioteca.marcusescalona.art` → **Verify** → **Add domain**.
2. En el proveedor DNS de `marcusescalona.art` crea un registro:
   - Tipo **CNAME** · Nombre/Host **`biblioteca`** · Valor **`<tu-sitio>.netlify.app`** · TTL automático.
3. Espera unos minutos (hasta 24 h). Netlify emite el certificado HTTPS solo (**HTTPS → Verify DNS configuration**).
4. Prueba: abre `https://biblioteca.marcusescalona.art/biblioteca`.

---

## Desarrollo en tu computadora (opcional)

```bash
npm install
```

```bash
npm run dev
```

Abre <http://localhost:5173>. El service worker solo se activa en la versión compilada:

```bash
npm run build
```

```bash
npm run preview
```

### Pruebas
`npm test` compila el sitio, crea artículos de prueba y ejecuta una prueba de extremo a extremo con Playwright:
portada y biblioteca sin inicio de sesión, lado a lado EN/ES, la URL que restaura el estado, la carpeta local,
el modo sin conexión (`context.setOffline(true)`) y que no haya errores en la consola ni peticiones a otros servidores.
Si Playwright no encuentra su navegador, indica uno con `CHROMIUM_PATH`:

```bash
CHROMIUM_PATH=/ruta/a/chromium npm test
```

Los íconos de la app (`public/pwa-*.png`, `maskable-512x512.png`, `apple-touch-icon.png`) se generan desde
`public/favicon.svg`:

```bash
node scripts/generate-icons.mjs
```

## Estructura

```
public/research/   tus artículos (research.json, citations.bib, PDFs y portadas)
src/lib/           research.ts (artículos y BibTeX), local.ts (carpeta local e IndexedDB),
                   resolve.ts (abrir archivos), store.ts (localStorage)
src/components/    Pwa.tsx (instalar, sin conexión, versión nueva), Header, FileCard, FolderTree
src/pages/         HomePage (portada pública), LibraryPage (biblioteca)
src/viewer/        ViewerPage (pantalla dividida), Panel, PdfViewer, FilePicker
tests/             e2e.mjs (Playwright) y fixtures.mjs
```

## Privacidad
- No hay servidor ni cuentas: la app no envía nada a ningún sitio.
- Los archivos de la carpeta local se leen en tu dispositivo y nunca se suben.
- El service worker solo guarda en el dispositivo los archivos de la propia app y de tus artículos.
