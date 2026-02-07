import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';

export type SharePayload = {
  title?: string;
  text?: string;
  url?: string;
  file?: File | null;
};

@Component({
  standalone: true,
  selector: 'app-share-widget',
  imports: [CommonModule],
  template: `
    <div class="suShare" [class.suShare--compact]="compact" [class.suShare--disabled]="!enabled">

      <!-- Primary Share -->
      <button
        class="suBtn suBtn--primary"
        type="button"
        (click)="shareNative()"
        [disabled]="!enabled || !canWebShare"
        [title]="!enabled ? 'Generate output to enable share' : (canWebShare ? 'Share converted output' : 'Share not supported here')"
      >
        <span class="suIco" aria-hidden="true">⤴</span>
        <span class="suLbl">Share</span>
      </button>

      <!-- WhatsApp (Option 2: MUST open Share Sheet with file) -->
      <button
        class="suBtn"
        type="button"
        (click)="shareWhatsApp()"
        [disabled]="!enabled"
        title="Share QR image to WhatsApp (share sheet will open)"
      >
        <span class="suIco" aria-hidden="true">🟢</span>
        <span class="suLbl">WhatsApp</span>
      </button>

      <!-- Email -->
      <button
        class="suBtn"
        type="button"
        (click)="shareEmail()"
        [disabled]="!enabled"
        title="Share via Email"
      >
        <span class="suIco" aria-hidden="true">✉️</span>
        <span class="suLbl">Email</span>
      </button>

      <!-- Copy -->
      <button
        class="suBtn"
        [class.suBtn--ok]="copiedOk"
        [class.suBtn--bad]="copiedBad"
        type="button"
        (click)="copyBest()"
        [disabled]="!enabled"
        title="Copy image (if supported) or copy share text"
      >
        <span class="suIco" aria-hidden="true">📋</span>
        <span class="suLbl">{{ copiedOk ? 'Copied' : 'Copy' }}</span>
      </button>

    </div>
  `,
  styles: [`
    :host { display:inline-block; }
    .suShare{
      --su-bg: rgba(10, 12, 30, .56);
      --su-border: rgba(124, 58, 237, .22);
      --su-border2: rgba(148, 163, 184, .18);
      --su-text: #e5e7eb;

      --su-radius: 14px;
      --su-radius-sm: 12px;
      --su-shadow: 0 14px 34px rgba(0,0,0,.30);
      --su-glow: 0 0 0 1px rgba(124,58,237,.10), 0 18px 40px rgba(124,58,237,.08);

      display:flex; align-items:center; gap:10px;
      padding:8px; border-radius: var(--su-radius);
      background: var(--su-bg);
      border: 1px solid var(--su-border);
      backdrop-filter: blur(10px);
      box-shadow: var(--su-shadow), var(--su-glow);
    }
    .suShare--compact{ padding:6px; gap:8px; border-radius: var(--su-radius-sm); }
    .suShare--disabled{ opacity:.62; filter:saturate(.92); }

    .suBtn{
      display:flex; align-items:center; gap:8px;
      padding:10px 12px;
      border-radius: 12px;
      border: 1px solid var(--su-border2);
      background: linear-gradient(180deg, rgba(15,23,42,.72), rgba(15,23,42,.52));
      color: var(--su-text);
      font-weight: 700; line-height: 1;
      cursor: pointer; user-select:none; white-space: nowrap;
      transition: transform .12s ease, border-color .12s ease, box-shadow .12s ease, background .12s ease, opacity .12s ease;
    }
    .suShare--compact .suBtn{ padding:8px 10px; border-radius: 10px; }
    .suBtn:hover{
      transform: translateY(-1px);
      border-color: rgba(124,58,237,.35);
      box-shadow: 0 10px 26px rgba(0,0,0,.18);
      background: linear-gradient(180deg, rgba(15,23,42,.84), rgba(15,23,42,.58));
    }
    .suBtn:disabled{ opacity:.45; cursor:not-allowed; transform:none; box-shadow:none; }

    .suBtn--primary{
      border-color: rgba(124,58,237,.50);
      background: linear-gradient(135deg, rgba(124,58,237,.92), rgba(45,212,191,.52));
      box-shadow: 0 14px 36px rgba(0,0,0,.22), 0 0 0 1px rgba(124,58,237,.18);
    }
    .suBtn--primary:hover{ box-shadow: 0 18px 46px rgba(0,0,0,.26), 0 0 0 1px rgba(45,212,191,.20); }

    .suBtn--ok{
      border-color: rgba(34,197,94,.55) !important;
      background: linear-gradient(180deg, rgba(34,197,94,.28), rgba(15,23,42,.55)) !important;
    }
    .suBtn--bad{
      border-color: rgba(248,113,113,.55) !important;
      background: linear-gradient(180deg, rgba(248,113,113,.24), rgba(15,23,42,.55)) !important;
    }

    .suIco{ width:18px; height:18px; display:inline-grid; place-items:center; }
    .suLbl{ font-size: 13px; }

    @media (max-width: 520px){
      .suLbl{ display:none; }
      .suBtn{ padding:10px; }
      .suShare--compact .suBtn{ padding:9px; }
    }

    .suShareToast{
      position: fixed; right: 16px; bottom: 16px; z-index: 9999;
      padding: 10px 12px; border-radius: 12px;
      background: rgba(10,12,30,.88);
      border: 1px solid rgba(124,58,237,.30);
      color: #e5e7eb;
      transform: translateY(10px);
      opacity: 0;
      transition: all .2s ease;
      backdrop-filter: blur(10px);
      pointer-events: none;
      box-shadow: 0 16px 42px rgba(0,0,0,.35);
      font-weight: 700; font-size: 13px;
    }
    .suShareToast.show{ opacity:1; transform: translateY(0); }
  `]
})
export class ShareWidgetComponent {
  @Input() payload: SharePayload = {};
  @Input() compact = true;
  @Input() enabled = false;

  copiedOk = false;
  copiedBad = false;
  private _flashT: any;

  get canWebShare(): boolean {
    return typeof navigator !== 'undefined' && !!(navigator as any).share;
  }

  private canShareFiles(): boolean {
    const nav: any = navigator;
    const f = this.payload?.file;
    if (!nav?.canShare || !f) return false;
    try { return nav.canShare({ files: [f] }); } catch { return false; }
  }

  async shareNative(): Promise<void> {
    if (!this.enabled) return;

    if (!this.canWebShare) {
      this.toast('Share not supported here');
      return;
    }

    const p = this.payload || {};
    const data: any = {
      title: p.title || 'SmartUtilitiesAI',
      text: this.buildMessage(p),
      url: p.url || location.href,
    };

    if (p.file && this.canShareFiles()) {
      data.files = [p.file];
      // WhatsApp usually uses the file + caption; keep caption short & friendly
      data.text = this.buildWhatsAppCaption(p);
    }

    try {
      await (navigator as any).share(data);
    } catch {
      // cancelled
    }
  }

  // ✅ Option 2 behavior: Always use native share with file if possible
  async shareWhatsApp(): Promise<void> {
    if (!this.enabled) return;

    const hasFile = !!this.payload?.file;
    if (this.canWebShare && hasFile && this.canShareFiles()) {
      this.toast('Select WhatsApp to send ✅');
      await this.shareNative(); // share sheet opens (expected)
      return;
    }

    // fallback: no file-share support -> text link only
    const msg = this.buildMessage(this.payload || {});
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
    this.toast('WhatsApp opened (text only). Use Chrome/Android for image sharing.');
  }

  async shareEmail(): Promise<void> {
    if (!this.enabled) return;

    // Email attachments are not reliable via mailto; best via native share if possible
    if (this.canWebShare && this.payload?.file && this.canShareFiles()) {
      this.toast('Select Mail to send ✅');
      await this.shareNative();
      return;
    }

    const p = this.payload || {};
    const subject = encodeURIComponent(p.title || 'Shared from SmartUtilitiesAI');
    const body = encodeURIComponent(this.buildMessage(p));
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  }

  async copyBest(): Promise<void> {
    if (!this.enabled) return;

    const okImg = await this.tryCopyImage();
    if (okImg) {
      this.flashCopy(true);
      this.toast('Copied image ✅');
      return;
    }

    const okTxt = await this.copyShareText();
    this.flashCopy(okTxt);
    this.toast(okTxt ? 'Copied text ✅' : 'Copy failed ❌ (Use HTTPS/Chrome)');
  }

  private async tryCopyImage(): Promise<boolean> {
    const f = this.payload?.file;
    if (!f || !f.type?.startsWith('image/')) return false;

    try {
      const anyWin: any = window;
      if (!isSecureContext) return false;
      if (!navigator.clipboard || !anyWin.ClipboardItem) return false;

      const item = new anyWin.ClipboardItem({ [f.type]: Promise.resolve(f) });
      await (navigator.clipboard as any).write([item]);
      return true;
    } catch {
      return false;
    }
  }

  private async copyShareText(): Promise<boolean> {
    const msg = this.buildMessage(this.payload || {});
    try {
      await navigator.clipboard.writeText(msg);
      return true;
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = msg;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        return true;
      } catch {
        return false;
      }
    }
  }

  private flashCopy(ok: boolean) {
    clearTimeout(this._flashT);
    this.copiedOk = false;
    this.copiedBad = false;

    if (ok) this.copiedOk = true;
    else this.copiedBad = true;

    this._flashT = setTimeout(() => {
      this.copiedOk = false;
      this.copiedBad = false;
    }, 1400);
  }

  // ✅ Friendly share message (with brand)
  private buildMessage(p: SharePayload): string {
    const title = p.title?.trim() ? `✅ ${p.title.trim()}\n` : '✅ QR Code\n';
    const text = p.text?.trim() ? `${p.text.trim()}\n` : '';
    const url = p.url?.trim() ? `\n🔗 ${p.url.trim()}` : `\n🔗 ${location.href}`;
    const brand = `\n\n— Made with SmartUtilitiesAI`;
    return `${title}${text}${url}${brand}`.trim();
  }

  // ✅ Caption tuned for WhatsApp (shorter)
  private buildWhatsAppCaption(p: SharePayload): string {
    const type = p.title?.trim() ? p.title.trim() : 'QR Code';
    const brand = `SmartUtilitiesAI`;
    return `✅ ${type}\n— Made with ${brand}`;
  }

  private toast(msg: string): void {
    const el = document.createElement('div');
    el.className = 'suShareToast';
    el.textContent = msg;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => {
      el.classList.remove('show');
      setTimeout(() => el.parentNode && el.parentNode.removeChild(el), 250);
    }, 1400);
  }
}
