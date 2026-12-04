# Biblioteca de Marcus

Biblioteca personal de archivos (sobre todo PDF de física) con visor integrado y **pantalla dividida**.
Portada pública con *Mis artículos* en `/`, administración privada en `/admin` y visor en `/ver`.

**Stack:** React 19 + TypeScript + Vite + Tailwind · PDF.js (`pdfjs-dist`) · Firebase v13 modular (Auth con Google, Firestore, Storage) · Netlify.

## Qué incluye

- **Privacidad en el servidor**: `firestore.rules` y `storage.rules` solo dejan escribir a `marcuspicazo@outlook.com` con correo verificado.
  Los visitantes solo leen archivos con `visibility == "public"` que no estén en la papelera. Las versiones anteriores
  siempre son privadas. Todo lo que subes es **privado por defecto**.
- **Biblioteca**: árbol de carpetas anidadas, colecciones iniciales, metadatos editables, miniatura de la 1.ª página,
  subida de archivos sueltos, varios o carpetas completas (botón o arrastrar) con progreso, reintento y detección de
  duplicados por SHA-256; renombrar, mover (también arrastrando a una carpeta), duplicar, reemplazar versión, descargar,
  copiar enlace, papelera; búsqueda, filtros, orden, cuadrícula/lista, Recientes y Favoritos.
- **Visor**: PDF (miniaturas, ir a página, zoom, ajustar a ancho/página, búsqueda, índice, página oscura, pantalla completa),
  imágenes, `.txt` y `.md`. Solo se renderizan las páginas visibles y el PDF se descarga por rangos. Recuerda la última página.
- **Pantalla dividida**: `/ver?izq=<id>&der=<id>&pi=12&pd=3`, divisor 20–80 % (ratón, táctil o teclado: ←/→, Inicio/Fin, Intro = 50/50),
  intercambiar, cerrar, cambiar archivo, sincronizar desplazamiento. Atajos: **Ctrl/Cmd+F**, **←/→**, **Ctrl/Cmd+\\**.

## Estructura

```
src/lib/        firebase.ts (init + emuladores), data.ts (Firestore/Storage), auth.tsx, types.ts
src/pages/      HomePage (pública), AdminPage (biblioteca)
src/viewer/     ViewerPage (pantalla dividida), Panel, PdfViewer, pdfjs.ts (carga diferida del worker)
src/components/ Uploader, FolderTree, MetadataDialog, FileCard, Dialog, Header
scripts/        seed-articles.ts, reset-emulator.sh
tests/          rules.test.ts (reglas), e2e.mjs (Playwright contra emuladores)
```

Modelo de datos: `folders/{id}`, `files/{id}` (+ `versions/{id}`), `users/{uid}/progress/{fileId}`, `users/{uid}/meta/state`.
Storage: `files/{id}/v/{versión}/{nombre}` y `files/{id}/thumb.jpg`.

---

## Puesta en marcha paso a paso

### 1. Proyecto de Firebase
1. Entra en <https://console.firebase.google.com> → **Agregar proyecto** (por ejemplo `biblioteca-marcus`). Analytics no hace falta.
2. **Plan Blaze (obligatorio para Storage)**. Desde el 30‑oct‑2024 los proyectos nuevos necesitan el plan Blaze (pago por uso)
   para crear el bucket predeterminado de Cloud Storage, y desde febrero de 2026 también para seguir accediendo a los buckets
   `*.appspot.com` antiguos. Blaze mantiene una cuota sin coste (en `us-central1`, `us-east1` o `us-west1`: unos 5 GB almacenados
   y descargas/operaciones mensuales gratuitas), así que una biblioteca personal normalmente cuesta 0 USD.
   - Consola → ⚙️ **Uso y facturación** → **Detalles y configuración** → **Modificar plan** → **Blaze** → vincula una cuenta de facturación de Google Cloud.
   - **Alerta de presupuesto de 1 USD** (muy recomendable): <https://console.cloud.google.com/billing> → tu cuenta de facturación →
     **Presupuestos y alertas** → **Crear presupuesto** → ámbito: el proyecto → tipo *Importe especificado* = **1 USD** →
     umbrales 50 %, 90 % y 100 % → marca *Enviar alertas por correo a administradores de facturación* → **Finalizar**.
     (Una alerta avisa, **no corta** el servicio.)
3. **Authentication** → *Comenzar* → *Método de acceso* → **Google** → Habilitar → correo de asistencia → Guardar.
   En *Configuración → Dominios autorizados* añade `biblioteca.marcusescalona.art` (y tu dominio `*.netlify.app` si lo usas).
4. **Firestore Database** → *Crear base de datos* → modo **producción** → ubicación (p. ej. `us-central1` o `eur3`).
5. **Storage** → *Comenzar* → modo producción → misma región (para la cuota gratuita: `us-central1`, `us-east1` o `us-west1`).
6. ⚙️ *Configuración del proyecto* → *Tus apps* → **Web** (`</>`) → registra la app y copia la configuración.

### 2. Variables de entorno
```bash
cp .env.example .env.local
```
Rellena los `VITE_FIREBASE_*` con la configuración del paso 1.6 (`.env.local` no se sube a git; no hay claves en el código).

### 3. Desplegar reglas y CORS
```bash
npm install
npx firebase login
npx firebase use --add        # elige tu proyecto y ponle el alias "default"
npx firebase deploy --only firestore:rules,firestore:indexes,storage
```
El visor lee los PDF por HTTP desde Storage, así que el bucket necesita CORS (una sola vez, con Google Cloud SDK):
```bash
gcloud storage buckets update gs://TU-BUCKET --cors-file=cors.json
```
Firestore pedirá una vez permiso para que las reglas de Storage consulten Firestore (`firestore.get`): acéptalo al desplegar.

### 4. Probar en local
```bash
npm run dev
```
Abre <http://localhost:5173/admin>, entra con Google y la app crea las colecciones iniciales.

### 5. Netlify con `biblioteca.marcusescalona.art`
1. <https://app.netlify.com> → **Add new site → Import an existing project** → GitHub → `MarcusPicazo/FISICAWEB`, rama `main`.
   `netlify.toml` ya define `npm run build`, la carpeta `dist` y la redirección SPA.
2. *Site configuration → Environment variables*: añade todas las `VITE_*` de `.env.local` (con `VITE_USE_EMULATORS=false`). Redeploy.
3. *Domain management → Add a domain* → `biblioteca.marcusescalona.art`. En el DNS de `marcusescalona.art` crea
   `CNAME  biblioteca  →  <tu-sitio>.netlify.app`. Netlify emite el certificado HTTPS solo.
4. Añade el dominio a *Dominios autorizados* de Firebase Auth (paso 1.3) y a `cors.json` si usas otro.

### 6. Subir tus artículos (seed)
Coloca la carpeta **`research/` en la raíz del repo** (junto a `package.json`; está en `.gitignore`, no se sube a GitHub):
```
FISICAWEB/research/research.json
FISICAWEB/research/planet-formation/planet-formation-review-v1.1-en.pdf
FISICAWEB/research/planet-formation/formacion-planetaria-revision-v1.1-es.pdf
FISICAWEB/research/planet-formation/cover-en.webp, cover-es.webp
FISICAWEB/research/gravitational-waves/... (igual)
```
`research.json` puede ser una lista o `{ "articles": [...] }`; cada artículo usa el nombre de su carpeta como `slug`:
```json
{ "articles": [ {
  "slug": "planet-formation", "version": "1.1", "date": "2026-03-01",
  "pages": { "en": 48, "es": 52 }, "references": 120,
  "title":    { "en": "…", "es": "…", "it": "…", "ca": "…" },
  "abstract": { "en": "…", "es": "…", "it": "…", "ca": "…" }
} ] }
```
(También acepta `titles`, `abstracts`/`summary`, `pages` numérico y `references` como lista.)

Clave de servicio: consola → ⚙️ *Configuración del proyecto* → **Cuentas de servicio** → *Generar nueva clave privada* →
guárdala como `service-account.json` en la raíz (ignorada por git). Luego:
```bash
GOOGLE_APPLICATION_CREDENTIALS=./service-account.json FIREBASE_STORAGE_BUCKET=TU-BUCKET npm run seed
```
`TU-BUCKET` es el `storageBucket` de tu configuración (p. ej. `biblioteca-marcus.firebasestorage.app`). El script es idempotente,
marca los artículos como **públicos**, los pone en *Mis artículos* y enlaza EN ↔ ES para «Leer EN y ES lado a lado».

---

## Pruebas con el Emulator Suite (requiere Java 11+)

```bash
npm run test:rules            # 18 pruebas de firestore.rules y storage.rules
```
Prueba completa de la app (visitante, subida de carpeta, mover, renombrar, papelera, pantalla dividida, URL, consola):
```bash
npm run emulators                                   # terminal 1
VITE_USE_EMULATORS=true npm run dev                 # terminal 2
scripts/reset-emulator.sh research                  # terminal 3: vacía y siembra
node tests/e2e.mjs ruta/a/una/carpeta-de-prueba     # con subcarpetas, ≥1 PDF y un lista.txt
```
