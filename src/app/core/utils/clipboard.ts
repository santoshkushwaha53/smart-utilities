import { DOCUMENT } from '@angular/common';
import { Inject, Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ClipboardService {
constructor(@Inject(DOCUMENT) private doc: any) {}


  async safeCopy(text: string): Promise<boolean> {
    if (!text) return false;

    // Modern Clipboard API
    try {
      if (typeof navigator !== 'undefined' && navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // ignore and fallback
    }

    // Fallback
    try {
      const ta = this.doc.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      this.doc.body.appendChild(ta);
      ta.select();
      const ok = this.doc.execCommand('copy');
      this.doc.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}
