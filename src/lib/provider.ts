import type { Entry, FolderNode } from './types';

/** Biblioteca navegable de una carpeta local. Solo lectura. */
export interface Provider {
  origin: 'local';
  rootId: string;
  rootName: string;
  /** Todas las subcarpetas bajo la raíz (para el árbol y la búsqueda global). */
  loadTree(): Promise<FolderNode[]>;
  list(folderId: string, pageToken?: string): Promise<{ items: Entry[]; next?: string }>;
  search(q: string, folderIds: string[]): Promise<Entry[]>;
}
