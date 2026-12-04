import { useEffect } from 'react';
import { Header } from '../components/Header';

// Carpeta de libros que comparte la escuela (cualquiera con el enlace puede verla).
// Esta página no se enlaza desde la portada: solo entra quien tiene el link.
const FOLDER_ID = '1_0pUSs3wAOD8KUblOTfFja_P7JKkZTCf';
const DRIVE_URL = `https://drive.google.com/drive/folders/${FOLDER_ID}`;
const EMBED_URL = `https://drive.google.com/embeddedfolderview?id=${FOLDER_ID}#grid`;

export default function ClassPage() {
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    const prev = document.title;
    document.title = 'Libros de la clase · Biblioteca de Marcus';
    return () => {
      meta.remove();
      document.title = prev;
    };
  }, []);

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-3 px-4 py-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-serif text-2xl font-semibold">Libros de la clase</h1>
          <a href={DRIVE_URL} target="_blank" rel="noopener noreferrer" className="btn-primary ml-auto">
            Abrir en Google Drive
          </a>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Toca una carpeta para entrar y un libro para leerlo. No necesitas cuenta ni contraseña: si Google te pide iniciar
          sesión, toca «Ahora no» o la X.
        </p>
        <iframe
          title="Libros de la clase"
          src={EMBED_URL}
          className="w-full flex-1 rounded-lg border border-slate-200 bg-white dark:border-slate-800"
          style={{ minHeight: '70vh' }}
          loading="lazy"
        />
      </main>
    </div>
  );
}
