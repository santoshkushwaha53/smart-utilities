export const PDFJS_WORKER_SRC =
  typeof document !== 'undefined'
    ? new URL('assets/pdfjs/pdf.worker.min.mjs', document.baseURI).toString()
    : '/assets/pdfjs/pdf.worker.min.mjs';

export const PDFJS_LEGACY_WORKER_SRC =
  typeof document !== 'undefined'
    ? new URL('assets/pdfjs/pdf.worker.legacy.min.mjs', document.baseURI).toString()
    : '/assets/pdfjs/pdf.worker.legacy.min.mjs';
