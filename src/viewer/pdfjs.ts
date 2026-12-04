// Carga diferida de PDF.js y de su worker (Vite emite el worker como asset con ?url).
type PdfJs = typeof import('pdfjs-dist');
let promise: Promise<PdfJs> | null = null;

export function loadPdfjs(): Promise<PdfJs> {
  if (!promise) {
    promise = Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
    ]).then(([pdfjs, worker]) => {
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      return pdfjs;
    });
  }
  return promise;
}
export type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
