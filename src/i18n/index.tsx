import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Lang = 'es' | 'en';

const es = {
  appName: 'Biblioteca de Marcus',
  tagline: 'Artículos de física y biblioteca personal',
  myArticles: 'Mis artículos',
  read: 'Leer', download: 'Descargar', readSideBySide: 'Leer EN y ES lado a lado',
  version: 'Versión', pages: 'páginas', references: 'referencias',
  admin: 'Administración', signIn: 'Iniciar sesión con Google', signOut: 'Cerrar sesión',
  notAdmin: 'Esta cuenta no tiene permisos de administración.',
  adminRequired: 'La administración requiere iniciar sesión.',
  theme: 'Cambiar tema claro/oscuro', language: 'Switch to English',
  library: 'Biblioteca', all: 'Todos los archivos', recents: 'Recientes', favorites: 'Favoritos', trash: 'Papelera',
  collections: 'Colecciones', newFolder: 'Nueva carpeta', newSubfolder: 'Nueva subcarpeta', renameFolder: 'Renombrar carpeta', deleteFolder: 'Eliminar carpeta',
  folderNotEmpty: 'La carpeta no está vacía. Mueve o borra su contenido primero.',
  search: 'Buscar por título, autor, etiqueta o tema…', searchLabel: 'Buscar en la biblioteca',
  language_: 'Idioma', year: 'Año', visibility: 'Visibilidad', collection: 'Colección', any: 'Cualquiera',
  public: 'Público', private: 'Privado',
  sortBy: 'Ordenar por', sortTitle: 'Título', sortAuthor: 'Autor', sortYear: 'Año', sortUploaded: 'Fecha de subida', sortSize: 'Tamaño',
  grid: 'Cuadrícula', list: 'Lista',
  upload: 'Subir archivos', uploadFolder: 'Subir carpeta', dropHere: 'Suelta archivos o carpetas aquí',
  uploading: 'Subiendo', done: 'Listo', failed: 'Error', retry: 'Reintentar', duplicate: 'Duplicado',
  duplicateOf: 'Ya existe un archivo idéntico', uploadAnyway: 'Subir de todos modos', skip: 'Omitir', close: 'Cerrar', clearDone: 'Limpiar completados',
  open: 'Abrir', openLeft: 'Abrir a la izquierda', openRight: 'Abrir a la derecha', compare: 'Comparar',
  edit: 'Editar metadatos', rename: 'Renombrar', move: 'Mover', duplicateTo: 'Duplicar en…', replace: 'Reemplazar por nueva versión',
  copyLink: 'Copiar enlace', linkCopied: 'Enlace copiado', delete: 'Mover a la papelera', restore: 'Restaurar', deleteForever: 'Eliminar definitivamente',
  emptyTrash: 'Vaciar papelera', confirmEmptyTrash: '¿Eliminar definitivamente todos los archivos de la papelera? No se puede deshacer.',
  confirmDeleteForever: '¿Eliminar definitivamente este archivo y todas sus versiones?',
  favorite: 'Añadir a favoritos', unfavorite: 'Quitar de favoritos', actions: 'Acciones',
  title: 'Título', authors: 'Autores (separados por comas)', publisher: 'Editorial o revista', topic: 'Tema', tags: 'Etiquetas (separadas por comas)',
  notes: 'Notas', uploadedAt: 'Fecha de subida', size: 'Tamaño', save: 'Guardar', cancel: 'Cancelar', versions: 'Versiones anteriores',
  selectFolder: 'Elige la carpeta de destino', root: '(raíz)', empty: 'No hay archivos aquí.', selected: 'seleccionados', clearSelection: 'Quitar selección',
  noResults: 'Sin resultados.', loading: 'Cargando…', notFound: 'Archivo no disponible o privado.',
  // Visor
  viewer: 'Visor', leftPanel: 'Panel izquierdo', rightPanel: 'Panel derecho', page: 'Página', of: 'de', goToPage: 'Ir a la página',
  prevPage: 'Página anterior', nextPage: 'Página siguiente', zoomIn: 'Acercar', zoomOut: 'Alejar', fitWidth: 'Ajustar al ancho', fitPage: 'Ajustar a la página',
  findInPdf: 'Buscar en el documento', findPrev: 'Resultado anterior', findNext: 'Siguiente resultado', matches: 'coincidencias',
  thumbnails: 'Miniaturas', outline: 'Índice', noOutline: 'Este documento no tiene índice.', darkPage: 'Página oscura', fullscreen: 'Pantalla completa',
  swap: 'Intercambiar paneles', closePanel: 'Cerrar panel', changeFile: 'Cambiar archivo', splitToggle: 'Alternar pantalla dividida (Ctrl+\\)',
  reset5050: 'Volver a 50/50', syncScroll: 'Sincronizar desplazamiento', divider: 'Divisor entre paneles', chooseFile: 'Elige un archivo',
  emptyPanel: 'Panel vacío', back: 'Volver', downloadOnly: 'Este tipo de archivo no se puede previsualizar.',
  shortcuts: 'Atajos: Ctrl/Cmd+F buscar · ←/→ página · Ctrl/Cmd+\\ dividir',
  publicOnlyHint: 'Solo se muestran archivos públicos.',
};
type Dict = typeof es;
const en: Dict = {
  appName: "Marcus's Library", tagline: 'Physics papers and personal library', myArticles: 'My articles',
  read: 'Read', download: 'Download', readSideBySide: 'Read EN and ES side by side', version: 'Version', pages: 'pages', references: 'references',
  admin: 'Admin', signIn: 'Sign in with Google', signOut: 'Sign out', notAdmin: 'This account has no admin permissions.', adminRequired: 'Admin requires signing in.',
  theme: 'Toggle light/dark theme', language: 'Cambiar a español',
  library: 'Library', all: 'All files', recents: 'Recent', favorites: 'Favorites', trash: 'Trash',
  collections: 'Collections', newFolder: 'New folder', newSubfolder: 'New subfolder', renameFolder: 'Rename folder', deleteFolder: 'Delete folder',
  folderNotEmpty: 'The folder is not empty. Move or delete its contents first.',
  search: 'Search by title, author, tag or topic…', searchLabel: 'Search the library',
  language_: 'Language', year: 'Year', visibility: 'Visibility', collection: 'Collection', any: 'Any', public: 'Public', private: 'Private',
  sortBy: 'Sort by', sortTitle: 'Title', sortAuthor: 'Author', sortYear: 'Year', sortUploaded: 'Upload date', sortSize: 'Size',
  grid: 'Grid', list: 'List', upload: 'Upload files', uploadFolder: 'Upload folder', dropHere: 'Drop files or folders here',
  uploading: 'Uploading', done: 'Done', failed: 'Failed', retry: 'Retry', duplicate: 'Duplicate', duplicateOf: 'An identical file already exists',
  uploadAnyway: 'Upload anyway', skip: 'Skip', close: 'Close', clearDone: 'Clear finished',
  open: 'Open', openLeft: 'Open on the left', openRight: 'Open on the right', compare: 'Compare',
  edit: 'Edit metadata', rename: 'Rename', move: 'Move', duplicateTo: 'Duplicate to…', replace: 'Replace with new version',
  copyLink: 'Copy link', linkCopied: 'Link copied', delete: 'Move to trash', restore: 'Restore', deleteForever: 'Delete permanently',
  emptyTrash: 'Empty trash', confirmEmptyTrash: 'Permanently delete every file in the trash? This cannot be undone.',
  confirmDeleteForever: 'Permanently delete this file and all its versions?',
  favorite: 'Add to favorites', unfavorite: 'Remove from favorites', actions: 'Actions',
  title: 'Title', authors: 'Authors (comma separated)', publisher: 'Publisher or journal', topic: 'Topic', tags: 'Tags (comma separated)',
  notes: 'Notes', uploadedAt: 'Uploaded', size: 'Size', save: 'Save', cancel: 'Cancel', versions: 'Previous versions',
  selectFolder: 'Choose destination folder', root: '(root)', empty: 'No files here.', selected: 'selected', clearSelection: 'Clear selection',
  noResults: 'No results.', loading: 'Loading…', notFound: 'File unavailable or private.',
  viewer: 'Viewer', leftPanel: 'Left panel', rightPanel: 'Right panel', page: 'Page', of: 'of', goToPage: 'Go to page',
  prevPage: 'Previous page', nextPage: 'Next page', zoomIn: 'Zoom in', zoomOut: 'Zoom out', fitWidth: 'Fit width', fitPage: 'Fit page',
  findInPdf: 'Find in document', findPrev: 'Previous match', findNext: 'Next match', matches: 'matches',
  thumbnails: 'Thumbnails', outline: 'Outline', noOutline: 'This document has no outline.', darkPage: 'Dark page', fullscreen: 'Full screen',
  swap: 'Swap panels', closePanel: 'Close panel', changeFile: 'Change file', splitToggle: 'Toggle split view (Ctrl+\\)',
  reset5050: 'Reset to 50/50', syncScroll: 'Sync scrolling', divider: 'Panel divider', chooseFile: 'Choose a file',
  emptyPanel: 'Empty panel', back: 'Back', downloadOnly: 'This file type cannot be previewed.',
  shortcuts: 'Shortcuts: Ctrl/Cmd+F find · ←/→ page · Ctrl/Cmd+\\ split', publicOnlyHint: 'Only public files are shown.',
};

const dicts = { es, en };
const Ctx = createContext<{ lang: Lang; t: Dict; setLang: (l: Lang) => void }>({ lang: 'es', t: es, setLang: () => {} });

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem('lang') as Lang) || 'es');
  useEffect(() => {
    localStorage.setItem('lang', lang);
    document.documentElement.lang = lang;
  }, [lang]);
  return <Ctx.Provider value={{ lang, t: dicts[lang], setLang }}>{children}</Ctx.Provider>;
}
export const useI18n = () => useContext(Ctx);
