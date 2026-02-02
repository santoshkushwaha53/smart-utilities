import { DOCUMENT } from '@angular/common';
import { inject } from '@angular/core';

export function downloadTextFile(filename: string, content: string, mime = 'text/plain'): boolean {
  try {
    if (!content) return false;

    const doc: any = inject(DOCUMENT);
    const BlobCtor = (globalThis as any)?.Blob;
    const URLCtor  = (globalThis as any)?.URL;

    if (!BlobCtor || !URLCtor?.createObjectURL) return false;

    const blob = new BlobCtor([content], { type: mime });
    const url = URLCtor.createObjectURL(blob);

    const a = doc.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    a.style.display = 'none';

    doc.body.appendChild(a);
    a.click();
    doc.body.removeChild(a);

    URLCtor.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}
