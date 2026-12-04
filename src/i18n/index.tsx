import { readStr, writeStr } from '../lib/store';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Lang = 'es' | 'en';

const es = {
  appName: 'Biblioteca de Marcus',
  tagline: 'Artículos de física y biblioteca personal',
  myArticles: 'Mis artículos',
  read: 'Leer', download: 'Descargar', readSideBySide: 'Leer EN y ES lado a lado', cite: 'Citar', citeCopied: 'BibTeX copiado',
  citeMissing: 'No hay entrada BibTeX para este artículo.', sourceZip: 'Código LaTeX',
  version: 'Versión', pages: 'páginas', references: 'referencias', figures: 'figuras',
  researchMissing: 'Todavía no hay artículos publicados.',
  signIn: 'Iniciar sesión con Google', signOut: 'Cerrar sesión', renew: 'Renovar sesión',
  sessionExpired: 'Tu sesión de Google caducó. Lo que tienes abierto sigue disponible.',
  notConfigured: 'Falta configurar VITE_GOOGLE_CLIENT_ID (ver README).',
  signInToOpen: 'Este archivo está en Google Drive. Inicia sesión para abrirlo.',
  theme: 'Cambiar tema claro/oscuro', language: 'Switch to English',
  library: 'Mi biblioteca', drive: 'Google Drive', localFolder: 'Carpeta local', recents: 'Recientes', favorites: 'Favoritos',
  openLocal: 'Abrir carpeta local', openLocalFiles: 'Elegir archivos de la computadora', localHint: 'Nada se sube: los archivos se leen en este navegador.',
  localGone: 'Este archivo es de una carpeta local. Vuelve a abrir la carpeta para verlo.',
  chooseRoot: 'Elegir carpeta de Drive', changeRoot: 'Cambiar carpeta raíz', rootIdLabel: 'O pega el enlace o id de la carpeta',
  use: 'Usar', noRoot: 'Elige la carpeta de Google Drive que contiene tu biblioteca.',
  collections: 'Colecciones', openInDrive: 'Abrir en Drive',
  search: 'Buscar por nombre…', searchLabel: 'Buscar en la biblioteca', scopeFolder: 'En esta carpeta', scopeAll: 'En toda la biblioteca',
  type: 'Tipo', any: 'Todos', typePdf: 'PDF', typeImage: 'Imágenes', typeText: 'Texto', typeFolder: 'Carpetas', typeOther: 'Otros',
  sortBy: 'Ordenar por', sortName: 'Nombre', sortDate: 'Fecha', sortSize: 'Tamaño',
  grid: 'Cuadrícula', list: 'Lista', name: 'Nombre', modified: 'Modificado', size: 'Tamaño',
  close: 'Cerrar', loadMore: 'Cargar más',
  open: 'Abrir', openLeft: 'Abrir a la izquierda', openRight: 'Abrir a la derecha',
  favorite: 'Añadir a favoritos', unfavorite: 'Quitar de favoritos', actions: 'Acciones',
  empty: 'No hay archivos aquí.', noResults: 'Sin resultados.', loading: 'Cargando…', notFound: 'Archivo no disponible.', error: 'Error',
  // Visor
  viewer: 'Visor', leftPanel: 'Panel izquierdo', rightPanel: 'Panel derecho', page: 'Página', of: 'de', goToPage: 'Ir a la página',
  prevPage: 'Página anterior', nextPage: 'Página siguiente', zoomIn: 'Acercar', zoomOut: 'Alejar', fitWidth: 'Ajustar al ancho', fitPage: 'Ajustar a la página',
  findInPdf: 'Buscar en el documento', findPrev: 'Resultado anterior', findNext: 'Siguiente resultado', matches: 'coincidencias',
  thumbnails: 'Miniaturas', outline: 'Índice', noOutline: 'Este documento no tiene índice.', darkPage: 'Página oscura', fullscreen: 'Pantalla completa',
  swap: 'Intercambiar paneles', closePanel: 'Cerrar panel', changeFile: 'Cambiar archivo', splitToggle: 'Alternar pantalla dividida (Ctrl+\\)',
  reset5050: 'Volver a 50/50', syncScroll: 'Sincronizar desplazamiento', divider: 'Divisor entre paneles', chooseFile: 'Elige un archivo',
  emptyPanel: 'Panel vacío', back: 'Volver', downloadOnly: 'Este tipo de archivo no se puede previsualizar aquí.',
  shortcuts: 'Atajos: Ctrl/Cmd+F buscar · ←/→ página · Ctrl/Cmd+\\ dividir',
  searchDrive: 'Buscar en Drive por nombre…',
};
type Dict = typeof es;
const en: Dict = {
  appName: "Marcus's Library", tagline: 'Physics papers and personal library', myArticles: 'My articles',
  read: 'Read', download: 'Download', readSideBySide: 'Read EN and ES side by side', cite: 'Cite', citeCopied: 'BibTeX copied',
  citeMissing: 'No BibTeX entry for this article.', sourceZip: 'LaTeX source',
  version: 'Version', pages: 'pages', references: 'references', figures: 'figures',
  researchMissing: 'No articles published yet.',
  signIn: 'Sign in with Google', signOut: 'Sign out', renew: 'Renew session',
  sessionExpired: 'Your Google session expired. What you have open is still available.',
  notConfigured: 'VITE_GOOGLE_CLIENT_ID is not configured (see README).',
  signInToOpen: 'This file is in Google Drive. Sign in to open it.',
  theme: 'Toggle light/dark theme', language: 'Cambiar a español',
  library: 'My library', drive: 'Google Drive', localFolder: 'Local folder', recents: 'Recent', favorites: 'Favorites',
  openLocal: 'Open local folder', openLocalFiles: 'Choose files from this computer', localHint: 'Nothing is uploaded: files are read in this browser.',
  localGone: 'This file comes from a local folder. Open the folder again to view it.',
  chooseRoot: 'Choose Drive folder', changeRoot: 'Change root folder', rootIdLabel: 'Or paste the folder link or id',
  use: 'Use', noRoot: 'Choose the Google Drive folder that holds your library.',
  collections: 'Collections', openInDrive: 'Open in Drive',
  search: 'Search by name…', searchLabel: 'Search the library', scopeFolder: 'In this folder', scopeAll: 'In the whole library',
  type: 'Type', any: 'All', typePdf: 'PDF', typeImage: 'Images', typeText: 'Text', typeFolder: 'Folders', typeOther: 'Other',
  sortBy: 'Sort by', sortName: 'Name', sortDate: 'Date', sortSize: 'Size',
  grid: 'Grid', list: 'List', name: 'Name', modified: 'Modified', size: 'Size',
  close: 'Close', loadMore: 'Load more',
  open: 'Open', openLeft: 'Open on the left', openRight: 'Open on the right',
  favorite: 'Add to favorites', unfavorite: 'Remove from favorites', actions: 'Actions',
  empty: 'No files here.', noResults: 'No results.', loading: 'Loading…', notFound: 'File unavailable.', error: 'Error',
  viewer: 'Viewer', leftPanel: 'Left panel', rightPanel: 'Right panel', page: 'Page', of: 'of', goToPage: 'Go to page',
  prevPage: 'Previous page', nextPage: 'Next page', zoomIn: 'Zoom in', zoomOut: 'Zoom out', fitWidth: 'Fit width', fitPage: 'Fit page',
  findInPdf: 'Find in document', findPrev: 'Previous match', findNext: 'Next match', matches: 'matches',
  thumbnails: 'Thumbnails', outline: 'Outline', noOutline: 'This document has no outline.', darkPage: 'Dark page', fullscreen: 'Full screen',
  swap: 'Swap panels', closePanel: 'Close panel', changeFile: 'Change file', splitToggle: 'Toggle split view (Ctrl+\\)',
  reset5050: 'Reset to 50/50', syncScroll: 'Sync scrolling', divider: 'Panel divider', chooseFile: 'Choose a file',
  emptyPanel: 'Empty panel', back: 'Back', downloadOnly: 'This file type cannot be previewed here.',
  shortcuts: 'Shortcuts: Ctrl/Cmd+F find · ←/→ page · Ctrl/Cmd+\\ split',
  searchDrive: 'Search Drive by name…',
};

const dicts = { es, en };
const Ctx = createContext<{ lang: Lang; t: Dict; setLang: (l: Lang) => void }>({ lang: 'es', t: es, setLang: () => {} });

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => (readStr('lang') === 'en' ? 'en' : 'es'));
  useEffect(() => {
    writeStr('lang', lang);
    document.documentElement.lang = lang;
  }, [lang]);
  return <Ctx.Provider value={{ lang, t: dicts[lang], setLang }}>{children}</Ctx.Provider>;
}
export const useI18n = () => useContext(Ctx);
