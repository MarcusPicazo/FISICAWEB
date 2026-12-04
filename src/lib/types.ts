import type { Timestamp } from 'firebase/firestore';

export type Visibility = 'private' | 'public';
export type Localized = Partial<Record<'en' | 'es' | 'it' | 'ca', string>>;

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  order: number;
}

export interface LibFile {
  id: string;
  title: string;
  fileName: string;
  mime: string;
  authors: string[];
  year: number | null;
  publisher: string;
  language: string;
  topic: string;
  tags: string[];
  version: string;
  notes: string;
  visibility: Visibility;
  folderId: string;
  size: number;
  pages: number | null;
  hash: string;
  storagePath: string;
  thumbPath: string | null;
  trashed: boolean;
  trashedAt: Timestamp | null;
  uploadedAt: Timestamp | null;
  updatedAt: Timestamp | null;
  versionCount: number;
  /** Para artículos: id de la versión en el otro idioma (EN ↔ ES) */
  linkedId?: string | null;
  titles?: Localized;
  abstracts?: Localized;
  references?: number | null;
  publishedAt?: string | null;
  articleKey?: string | null;
}

export interface FileVersion {
  id: string;
  storagePath: string;
  size: number;
  hash: string;
  version: string;
  fileName: string;
  replacedAt: Timestamp | null;
}

export const INITIAL_COLLECTIONS: { id: string; es: string; en: string }[] = [
  { id: 'mis-articulos', es: 'Mis artículos', en: 'My articles' },
  { id: 'mecanica-clasica', es: 'Mecánica clásica', en: 'Classical mechanics' },
  { id: 'electromagnetismo', es: 'Electromagnetismo', en: 'Electromagnetism' },
  { id: 'termodinamica', es: 'Termodinámica y mecánica estadística', en: 'Thermodynamics & statistical mechanics' },
  { id: 'mecanica-cuantica', es: 'Mecánica cuántica', en: 'Quantum mechanics' },
  { id: 'relatividad-cosmologia', es: 'Relatividad y cosmología', en: 'Relativity & cosmology' },
  { id: 'astrofisica', es: 'Astrofísica', en: 'Astrophysics' },
  { id: 'fisica-matematica', es: 'Física matemática', en: 'Mathematical physics' },
  { id: 'otros', es: 'Otros', en: 'Other' },
];
export const ARTICLES_FOLDER = 'mis-articulos';

export type ViewerKind = 'pdf' | 'image' | 'text' | 'markdown' | 'other';
export function kindOf(f: Pick<LibFile, 'mime' | 'fileName'>): ViewerKind {
  const n = f.fileName.toLowerCase();
  if (f.mime === 'application/pdf' || n.endsWith('.pdf')) return 'pdf';
  if (f.mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/.test(n)) return 'image';
  if (n.endsWith('.md') || n.endsWith('.markdown') || f.mime === 'text/markdown') return 'markdown';
  if (n.endsWith('.txt') || f.mime === 'text/plain') return 'text';
  return 'other';
}

export function formatSize(bytes: number): string {
  if (!bytes) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(u.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** i).toFixed(i ? 1 : 0)} ${u[i]}`;
}
