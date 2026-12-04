# Biblioteca de Marcus

Sitio **100 % estático** (sin servidor ni base de datos) publicado en Netlify en
**https://biblioteca.marcusescalona.art**.

- **`/`** – *Mis artículos*: públicos, sin iniciar sesión. Se generan desde `public/research/research.json`.
- **`/biblioteca`** – *Mi biblioteca*: tu carpeta de **Google Drive** (solo tú, con tu cuenta de Google) o una
  **carpeta de tu computadora** (no se sube nada).
- **`/ver`** – visor con **pantalla dividida**. Puedes mezclar orígenes, por ejemplo
  `/ver?izq=research:planet-formation:en&der=drive:<idDeArchivo>&pi=12&pd=3`.

**Stack:** React 19 + TypeScript + Vite + Tailwind · PDF.js · Google Identity Services + Drive API v3 (solo en el navegador) · Netlify.

---

## Qué hace

| Parte | Cómo funciona |
|---|---|
| Mis artículos | Archivos en `public/research/`. La portada muestra portada, título, resumen, versión y páginas, con **Leer**, **Descargar**, **Leer EN y ES lado a lado** y **Citar** (copia la entrada de `citations.bib`). |
| Mi biblioteca (Drive) | Inicias sesión con Google (permiso **solo de lectura** `drive.readonly`). Las subcarpetas de tu carpeta raíz son las colecciones. Búsqueda por nombre (en la carpeta o en toda la biblioteca), filtros por tipo, orden por nombre/fecha/tamaño, cuadrícula o lista, miniaturas de Drive y botón **Abrir en Drive** para administrar (renombrar, mover, borrar se hace en Drive). Funciona con carpetas compartidas contigo. |
| Carpeta local | **Abrir carpeta local** (Chrome/Edge) o elegir archivos (Safari/iPhone). Los archivos se leen en el navegador, nunca se suben. |
| Visor | PDF (miniaturas, índice, ir a página, zoom, búsqueda, página oscura, pantalla completa), imágenes, `.txt` y `.md`. Solo dibuja las páginas visibles (libros de 800+ páginas sin trabas). |
| Pantalla dividida | Divisor arrastrable 20–80 % y botón 50/50, intercambiar y cerrar paneles, sincronizar desplazamiento. Atajos **Ctrl/Cmd+F** (buscar), **←/→** (página), **Ctrl/Cmd+\\** (dividir). La URL guarda todo. |
| Tus datos | Favoritos, recientes, última página leída, tema e idioma se guardan **solo en tu navegador** (localStorage). |

La sesión de Google dura una hora y se renueva sola. Si Google pidiera confirmarlo, aparece un aviso
**Renovar sesión** y lo que tengas abierto no se cierra.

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

## 2. Configurar Google (una sola vez, unos 15 minutos)

No hace falta tarjeta ni verificación de Google: la app queda en modo «Prueba» y solo tu cuenta puede usarla.

### 2.1 Crear el proyecto y activar las API
1. Entra en <https://console.cloud.google.com> con tu cuenta de Google.
2. Arriba, en el selector de proyectos → **Proyecto nuevo** → nombre `biblioteca-marcus` → **Crear**. Asegúrate de que queda seleccionado.
3. Menú ☰ → **APIs y servicios → Biblioteca**. Busca **Google Drive API** → **Habilitar**.
4. Vuelve a la Biblioteca, busca **Google Picker API** → **Habilitar**.

### 2.2 Pantalla de consentimiento OAuth
1. Menú ☰ → **APIs y servicios → Pantalla de consentimiento de OAuth** (en la consola nueva se llama
   **Google Auth Platform → Descripción general → Comenzar**).
2. Nombre de la app: `Biblioteca de Marcus`; correo de asistencia: el tuyo → Siguiente.
3. Público / tipo de usuario: **Externo** → Siguiente. Información de contacto: tu correo → Siguiente → acepta y **Crear**.
4. En **Público** (o *Usuarios de prueba*): deja el estado de publicación en **Prueba** y en **Usuarios de prueba**
   pulsa **Add users** y escribe **tu cuenta de Google** (la que tiene la biblioteca en Drive) → Guardar.
   *En modo Prueba no necesitas la verificación de Google. Google mostrará «Google no ha verificado esta app»:
   pulsa **Continuar**; es tu propia app.*
5. (Opcional) En **Acceso a los datos** puedes añadir el permiso `https://www.googleapis.com/auth/drive.readonly`.

### 2.3 ID de cliente OAuth
1. **APIs y servicios → Credenciales** (o *Google Auth Platform → Clientes*) → **Crear credenciales → ID de cliente de OAuth**.
2. Tipo: **Aplicación web**. Nombre: `Biblioteca web`.
3. **Orígenes de JavaScript autorizados** → añade estos tres (sin barra al final):
   - `https://biblioteca.marcusescalona.art`
   - `https://<tu-sitio>.netlify.app` (la URL que te da Netlify, ver paso 3)
   - `http://localhost:5173`
4. *URI de redireccionamiento autorizados*: déjalo **vacío**. → **Crear**.
5. Copia el **ID de cliente** (termina en `.apps.googleusercontent.com`). Ese es `VITE_GOOGLE_CLIENT_ID`.

### 2.4 Clave de API (para elegir la carpeta con Google Picker)
1. **Credenciales → Crear credenciales → Clave de API**. Copia la clave: es `VITE_GOOGLE_API_KEY`.
2. Pulsa la clave para **editarla**:
   - **Restricciones de aplicación → Sitios web (referentes HTTP)** → añade
     `https://biblioteca.marcusescalona.art/*`, `https://<tu-sitio>.netlify.app/*` y `http://localhost:5173/*`.
   - **Restricciones de API → Restringir clave** → marca solo **Google Picker API** → **Guardar**.

### 2.5 Carpeta raíz de tu biblioteca
1. Abre en Drive la carpeta que contiene tu biblioteca (sus subcarpetas serán las colecciones).
2. Mira la dirección del navegador: `https://drive.google.com/drive/folders/1AbC...xyz`.
   Lo que va después de `folders/` es el id: `VITE_DRIVE_ROOT_FOLDER_ID`.
   Funciona también si la carpeta es de otra persona y la compartió contigo.
3. Es opcional: si no lo pones, la primera vez la app te deja elegir la carpeta (con Google Picker o pegando el enlace)
   y la recuerda en ese navegador.

---

## 3. Publicar en Netlify

1. Entra en <https://app.netlify.com> → **Add new site → Import an existing project → GitHub** → elige `MarcusPicazo/FISICAWEB`.
2. Rama: **main**. Netlify lee `netlify.toml` (comando `npm run build`, carpeta `dist`). → **Deploy**.
3. Anota la URL que te asigna (`https://<tu-sitio>.netlify.app`) y añádela en Google (pasos 2.3 y 2.4) si aún no lo hiciste.
4. **Site configuration → Environment variables → Add a variable** y crea:

   | Clave | Valor |
   |---|---|
   | `VITE_GOOGLE_CLIENT_ID` | el ID de cliente del paso 2.3 |
   | `VITE_GOOGLE_API_KEY` | la clave del paso 2.4 |
   | `VITE_DRIVE_ROOT_FOLDER_ID` | el id del paso 2.5 (opcional) |

5. **Deploys → Trigger deploy → Deploy site** (las variables solo se aplican al volver a publicar).

### Dominio `biblioteca.marcusescalona.art`
1. En Netlify: **Domain management → Add a domain** → `biblioteca.marcusescalona.art` → **Verify** → **Add domain**.
2. En el proveedor DNS de `marcusescalona.art` crea un registro:
   - Tipo **CNAME** · Nombre/Host **`biblioteca`** · Valor **`<tu-sitio>.netlify.app`** · TTL automático.
3. Espera unos minutos (hasta 24 h). Netlify emite el certificado HTTPS solo (**HTTPS → Verify DNS configuration**).
4. Prueba: abre `https://biblioteca.marcusescalona.art/biblioteca` → **Iniciar sesión con Google**.

---

## Desarrollo en tu computadora (opcional)

```bash
npm install
```

```bash
cp .env.example .env.local
```

Rellena `.env.local` y ejecuta:

```bash
npm run dev
```

Abre <http://localhost:5173>.

### Pruebas
`npm test` compila el sitio, crea artículos de prueba y ejecuta una prueba de extremo a extremo con Playwright
que **simula Google** (no usa credenciales reales). Si Playwright no encuentra su navegador, indica uno con `CHROMIUM_PATH`:

```bash
CHROMIUM_PATH=/ruta/a/chromium npm test
```

## Estructura

```
public/research/   tus artículos (research.json, citations.bib, PDFs y portadas)
src/lib/           research.ts (artículos y BibTeX), google.tsx (inicio de sesión y Drive API),
                   drive.ts / local.ts (orígenes de la biblioteca), resolve.ts (abrir archivos), store.ts (localStorage)
src/pages/         HomePage (portada pública), LibraryPage (biblioteca)
src/viewer/        ViewerPage (pantalla dividida), Panel, PdfViewer, FilePicker
tests/             e2e.mjs (Playwright con Google simulado) y fixtures.mjs
```

## Privacidad
- No hay servidor: el navegador habla directamente con Google. El token de acceso solo vive en la pestaña (sessionStorage).
- El permiso es de **solo lectura**: la app no puede renombrar, mover ni borrar nada en tu Drive.
- Las claves `VITE_*` no son secretas (viajan al navegador); por eso están restringidas a tus dominios.
