import type { Entry, FolderNode } from './types';

/** Origen de una biblioteca navegable (Google Drive o una carpeta local). Solo lectura. */
export interface Provider {
  origin: 'drive' | 'local';
  rootId: string;
  rootName: string;
  rootLink?: string;
  /** Todas las subcarpetas bajo la raíz (para el árbol y la búsqueda global). */
  loadTree(): Promise<FolderNode[]>;
  list(folderId: string, pageToken?: string): Promise<{ items: Entry[]; next?: string }>;
  search(q: string, folderIds: string[]): Promise<Entry[]>;
}
