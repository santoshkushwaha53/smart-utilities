import { CommonModule } from "@angular/common";
import { Component, Input } from "@angular/core";

export type SharePayload = {
  title?: string;
  text?: string;
  url?: string;
  file?: File | null;
};

@Component({
  standalone: true,
  selector: "app-share-widget",
  imports: [CommonModule],
  template: `
    <div
      class="suShare"
      [class.suShare--compact]="compact"
      [class.suShare--disabled]="!enabled"
      role="group"
      aria-label="Share options"
    >
      <!-- Primary Share -->
      <button
        class="suBtn suBtn--primary"
        type="button"
        (click)="shareNative()"
        [disabled]="!enabled || !canWebShare"
        [title]="
          !enabled
            ? 'Generate output to enable share'
            : canWebShare
              ? 'Share converted output'
              : 'Share not supported here'
        "
      >
        <span class="suIco" aria-hidden="true">
          <!-- Share icon -->
          <svg viewBox="0 0 24 24">
            <path
              fill="currentColor"
              d="M18 8a3 3 0 0 0-2.82 2H9.76A3.01 3.01 0 0 0 7 8a3 3 0 1 0 2.82 4h5.36A3 3 0 1 0 18 8Zm0 10a3 3 0 0 0-2.82 2H9.76A3 3 0 1 0 7 22a3.01 3.01 0 0 0 2.82-2h5.36A3 3 0 1 0 18 18Zm0-12a1 1 0 1 1 0 2 1 1 0 0 1 0-2ZM7 10a1 1 0 1 1 0 2 1 1 0 0 1 0-2Zm0 10a1 1 0 1 1 0 2 1 1 0 0 1 0-2Zm11 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z"
            />
          </svg>
        </span>
        <span class="suLbl">Share</span>
      </button>

      <!-- WhatsApp -->
      <button
        class="suBtn suBtn--wa"
        type="button"
        (click)="shareWhatsApp()"
        [disabled]="!enabled"
        title="Share to WhatsApp"
      >
        <span class="suIco" aria-hidden="true">
          <!-- WhatsApp (real logo style) -->
          <svg viewBox="0 0 32 32">
            <path
              fill="currentColor"
              d="M16 2.667C8.64 2.667 2.667 8.64 2.667 16c0 2.346.61 4.639 1.772 6.664L3 29l6.48-1.394A13.26 13.26 0 0 0 16 29.333c7.36 0 13.333-5.973 13.333-13.333C29.333 8.64 23.36 2.667 16 2.667Zm0 24.266c-2.167 0-4.287-.57-6.13-1.647l-.44-.257-3.844.827.82-3.745-.287-.46A11.24 11.24 0 0 1 4.8 16C4.8 9.81 9.81 4.8 16 4.8S27.2 9.81 27.2 16 22.19 26.933 16 26.933Z"
            />
            <path
              fill="currentColor"
              d="M12.2 9.4c-.28-.62-.58-.64-.85-.65h-.72c-.2 0-.53.08-.8.39-.27.3-1.04 1.02-1.04 2.5 0 1.48 1.07 2.9 1.22 3.1.15.2 2.06 3.28 5.06 4.46 2.49.98 3 .78 3.55.73.54-.05 1.76-.72 2.01-1.42.25-.7.25-1.3.18-1.42-.08-.12-.27-.2-.58-.35-.3-.15-1.76-.87-2.04-.97-.28-.1-.49-.15-.7.15-.2.3-.8.97-.98 1.17-.18.2-.36.23-.66.08-.3-.15-1.27-.47-2.41-1.5-.89-.79-1.49-1.77-1.67-2.07-.18-.3-.02-.46.13-.61.13-.13.3-.36.45-.54.15-.18.2-.3.3-.5.1-.2.05-.38-.02-.53-.08-.15-.68-1.7-.96-2.32Z"
            />
          </svg>
        </span>
        <span class="suLbl">WhatsApp</span>
      </button>

      <!-- Email -->
      <button
        class="suBtn suBtn--mail"
        type="button"
        (click)="shareEmail()"
        [disabled]="!enabled"
        title="Share via Email"
      >
        <span class="suIco" aria-hidden="true">
          <!-- Mail icon -->
          <svg viewBox="0 0 24 24">
            <path
              fill="currentColor"
              d="M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Zm0 4.236-7.4 4.625a1.8 1.8 0 0 1-1.2.28c-.23-.03-.46-.12-.66-.25L4 8.236V6.6l6.7 4.19a.8.8 0 0 0 .9 0L20 6.6v1.636Z"
            />
          </svg>
        </span>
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
        <span class="suIco" aria-hidden="true">
          <!-- Copy icon -->
          <svg viewBox="0 0 24 24">
            <path
              fill="currentColor"
              d="M8 8h11v11H8V8Zm-3 3H4V4h7v1H5v6Z"
            />
          </svg>
        </span>
        <span class="suLbl">{{ copiedOk ? "Copied" : "Copy" }}</span>
      </button>
    </div>
  `,
  styles: [
    `
      :host { display: inline-block; }

      .suShare {
        --su-bg: color-mix(in srgb, var(--bg, #0b1020) 72%, transparent);
        --su-surface: color-mix(in srgb, var(--surface, rgba(15, 23, 42, 0.62)) 76%, transparent);
        --su-surface2: color-mix(in srgb, var(--surface2, rgba(15, 23, 42, 0.48)) 82%, transparent);

        --su-border: color-mix(in srgb, var(--borderSoft, rgba(148, 163, 184, 0.16)) 80%, transparent);
        --su-border2: color-mix(in srgb, var(--borderSoft, rgba(148, 163, 184, 0.16)) 92%, transparent);

        --su-text: var(--text, rgba(226, 232, 240, 0.96));
        --su-muted: var(--muted, rgba(148, 163, 184, 0.82));

        --su-a: var(--primaryA, rgba(139, 92, 246, 1));
        --su-b: var(--primaryB, rgba(59, 130, 246, 1));

        --su-radius: 16px;
        --su-radius-sm: 13px;

        --su-shadow: 0 14px 34px rgba(0, 0, 0, 0.22);
        --su-glow: 0 0 0 1px color-mix(in srgb, var(--su-a) 12%, transparent),
          0 18px 45px color-mix(in srgb, var(--su-a) 10%, transparent);

        display: flex;
        align-items: center;
        gap: 10px;

        padding: 8px;
        border-radius: var(--su-radius);

        background: var(--su-surface);
        border: 1px solid var(--su-border);

        backdrop-filter: blur(10px);
        box-shadow: var(--su-shadow), var(--su-glow);
      }

      .suShare--compact { padding: 6px; gap: 8px; border-radius: var(--su-radius-sm); }
      .suShare--disabled { opacity: 0.62; filter: saturate(0.92); }

      .suBtn {
        display: inline-flex;
        align-items: center;
        gap: 8px;

        padding: 10px 12px;
        border-radius: 14px;

        border: 1px solid var(--su-border2);
        background: color-mix(in srgb, var(--su-surface2) 88%, transparent);
        color: var(--su-text);

        font-weight: 800;
        line-height: 1;
        cursor: pointer;
        user-select: none;
        white-space: nowrap;

        transition: transform 0.12s ease, border-color 0.12s ease, box-shadow 0.12s ease,
          background 0.12s ease, opacity 0.12s ease;
      }

      .suShare--compact .suBtn { padding: 8px 10px; border-radius: 12px; }

      .suBtn:hover {
        transform: translateY(-1px);
        border-color: color-mix(in srgb, var(--su-a) 38%, var(--su-border2));
        box-shadow: 0 10px 26px rgba(0, 0, 0, 0.14);
        background: color-mix(in srgb, var(--su-surface2) 96%, transparent);
      }
      .suBtn:active { transform: translateY(0px); }
      .suBtn:disabled { opacity: 0.45; cursor: not-allowed; transform: none; box-shadow: none; }

      .suBtn--primary {
        border-color: color-mix(in srgb, var(--su-a) 55%, transparent);
        background: linear-gradient(
          135deg,
          color-mix(in srgb, var(--su-a) 92%, white 8%),
          color-mix(in srgb, var(--su-b) 55%, transparent)
        );
        box-shadow: 0 14px 34px rgba(0, 0, 0, 0.18),
          0 0 0 1px color-mix(in srgb, var(--su-a) 18%, transparent);
      }

      .suBtn--primary:hover {
        box-shadow: 0 18px 46px rgba(0, 0, 0, 0.2),
          0 0 0 1px color-mix(in srgb, var(--su-b) 18%, transparent);
      }

      /* Accent buttons (keep theme, but hint brand colors) */
      .suBtn--wa:hover { border-color: rgba(34, 197, 94, 0.55); }
      .suBtn--mail:hover { border-color: rgba(96, 165, 250, 0.55); }

      .suBtn--ok {
        border-color: rgba(34, 197, 94, 0.55) !important;
        background: linear-gradient(
          180deg,
          rgba(34, 197, 94, 0.16),
          color-mix(in srgb, var(--su-surface2) 92%, transparent)
        ) !important;
      }

      .suBtn--bad {
        border-color: rgba(248, 113, 113, 0.55) !important;
        background: linear-gradient(
          180deg,
          rgba(248, 113, 113, 0.16),
          color-mix(in srgb, var(--su-surface2) 92%, transparent)
        ) !important;
      }

      .suIco {
        width: 18px;
        height: 18px;
        display: inline-grid;
        place-items: center;
      }

      .suIco svg {
        width: 18px;
        height: 18px;
        display: block;
      }

      .suLbl { font-size: 13px; letter-spacing: 0.1px; }

      @media (max-width: 520px) {
        .suLbl { display: none; }
        .suBtn { padding: 10px; }
        .suShare--compact .suBtn { padding: 9px; }
      }

      .suShareToast {
        position: fixed;
        right: 16px;
        bottom: 16px;
        z-index: 9999;

        padding: 10px 12px;
        border-radius: 14px;

        background: color-mix(in srgb, var(--bg, #0b1020) 88%, transparent);
        border: 1px solid color-mix(in srgb, var(--su-a) 22%, var(--su-border));
        color: var(--su-text);

        transform: translateY(10px);
        opacity: 0;
        transition: all 0.2s ease;

        backdrop-filter: blur(10px);
        pointer-events: none;

        box-shadow: 0 16px 42px rgba(0, 0, 0, 0.28);
        font-weight: 800;
        font-size: 13px;
      }

      .suShareToast.show { opacity: 1; transform: translateY(0); }
    `,
  ],
})
export class ShareWidgetComponent {
  @Input() payload: SharePayload = {};
  @Input() compact = true;
  @Input() enabled = false;

  copiedOk = false;
  copiedBad = false;
  private _flashT: any;

  get canWebShare(): boolean {
    return typeof navigator !== "undefined" && !!(navigator as any).share;
  }

  private canShareFiles(): boolean {
    const nav: any = navigator;
    const f = this.payload?.file;
    if (!nav?.canShare || !f) return false;
    try {
      return nav.canShare({ files: [f] });
    } catch {
      return false;
    }
  }
  // ✅ Only attach/share file if it's an IMAGE (QR use case)
// ✅ Attach file if browser supports file sharing for this file
private shouldAttachFile(): boolean {
  const f = this.payload?.file;
  if (!f) return false;

  // allow any file type, not only image/*
  return this.canShareFiles();
}


  async shareNative(): Promise<void> {
  if (!this.enabled) return;

  if (!this.canWebShare) {
    this.toast("Share not supported here");
    return;
  }

  const p = this.payload || {};

  // ✅ Build base share data
  const data: any = {
    title: p.title || "SmartUtilitiesAI",
    text: (p.text || "").trim() || "Shared from SmartUtilitiesAI",
    url: p.url || location.href,
  };

  // ✅ Attach file if supported
  if (this.shouldAttachFile() && p.file) {
    data.files = [p.file];

    // keep text SHORT when sending a file (WhatsApp shows caption)
    data.text = this.buildWhatsAppCaption(p);

    // some apps don’t like url with files; keep it only if you want
    // delete data.url;
  } else {
    // ✅ fallback: share text + link
    data.text = this.buildMessage(p);
    data.url = p.url || location.href;
  }

  try {
    await (navigator as any).share(data);
  } catch {
    // cancelled
  }
}


  async shareWhatsApp(): Promise<void> {
    if (!this.enabled) return;

    const hasFile = !!this.payload?.file;
    if (this.canWebShare && hasFile && this.canShareFiles()) {
      this.toast("Select WhatsApp to send ✅");
      await this.shareNative();
      return;
    }

    const msg = this.buildMessage(this.payload || {});
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
    this.toast("WhatsApp opened (text only). Use Chrome/Android for image sharing.");
  }
async shareEmail(): Promise<void> {
  if (!this.enabled) return;

  const p = this.payload || {};
  const subject = encodeURIComponent(p.title || "Shared from SmartUtilitiesAI");

  // ✅ BODY: only payload.text + url + brand (no title/subject line inside body)
  const text = (p.text || "").trim();
  const url = (p.url || location.href).trim();
  const bodyRaw =
    `${text}${text ? "\n\n" : ""}🔗 ${url}\n\n— Made with SmartUtilitiesAI`.trim();

  window.location.href = `mailto:?subject=${subject}&body=${encodeURIComponent(bodyRaw)}`;
}



    async copyBest(): Promise<void> {
    if (!this.enabled) return;

    // ✅ Always copy TEXT (your output) first
    const okTxt = await this.copyShareText();
    if (okTxt) {
      this.flashCopy(true);
      this.toast("Copied text ✅");
      return;
    }

    // Optional: if text copy fails AND we have an image file, try copying image
    const okImg = await this.tryCopyImage();
    this.flashCopy(okImg);
    this.toast(okImg ? "Copied image ✅" : "Copy failed ❌ (Use HTTPS/Chrome)");
  }


  private async tryCopyImage(): Promise<boolean> {
    const f = this.payload?.file;
    if (!f || !f.type?.startsWith("image/")) return false;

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
        const ta = document.createElement("textarea");
        ta.value = msg;
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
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

private buildMessage(p: SharePayload): string {
  const title = p.title?.trim() ? `✅ ${p.title.trim()}\n` : "✅ QR Code\n";  // 👈 this becomes first line in BODY
  const text = p.text?.trim() ? `${p.text.trim()}\n` : "";
  const url = p.url?.trim() ? `\n🔗 ${p.url.trim()}` : `\n🔗 ${location.href}`;
  const brand = `\n\n— Made with SmartUtilitiesAI`;
  return `${title}${text}${url}${brand}`.trim();
}


  private buildWhatsAppCaption(p: SharePayload): string {
    const type = p.title?.trim() ? p.title.trim() : "QR Code";
    const brand = `SmartUtilitiesAI`;
    return `✅ ${type}\n— Made with ${brand}`;
  }

  private toast(msg: string): void {
    const el = document.createElement("div");
    el.className = "suShareToast";
    el.textContent = msg;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add("show"));
    setTimeout(() => {
      el.classList.remove("show");
      setTimeout(() => el.parentNode && el.parentNode.removeChild(el), 250);
    }, 1400);
  }
}
