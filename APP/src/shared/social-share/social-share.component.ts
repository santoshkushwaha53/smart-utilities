import { Component, Input } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  logoWhatsapp,
  logoFacebook,
  logoInstagram,
  shareSocialOutline,
} from 'ionicons/icons';
import html2canvas from 'html2canvas'; // 👈 NEW

@Component({
  selector: 'app-social-share',
  standalone: true,
  imports: [IonicModule],
  template: `
    <!-- 🌍 floating social bar – centered on viewport side -->
    <div class="share-floating" [class.share-floating--inline]="inline">
      <!-- optional main share (native share sheet / snapshot) -->
      <button
        *ngIf="showGeneric"
        type="button"
        class="share-icon-btn generic"
        (click)="shareGenericWithSnapshot()"
        aria-label="Share"
      >
        <ion-icon name="share-social-outline"></ion-icon>
      </button>

      <button
        type="button"
        class="share-icon-btn wa"
        (click)="shareToWhatsApp()"
        aria-label="Share on WhatsApp"
      >
        <ion-icon name="logo-whatsapp"></ion-icon>
      </button>

      <button
        type="button"
        class="share-icon-btn fb"
        (click)="shareToFacebook()"
        aria-label="Share on Facebook"
      >
        <ion-icon name="logo-facebook"></ion-icon>
      </button>

      <button
        type="button"
        class="share-icon-btn ig"
        (click)="shareToInstagram()"
        aria-label="Share on Instagram"
      >
        <ion-icon name="logo-instagram"></ion-icon>
      </button>
    </div>
  `,
  styles: [`
    /* 🌍 floating social bar – centered on viewport side */
    .share-floating {
      position: fixed;
      right: 10px;
      top: 50%;
      transform: translateY(-50%);
      z-index: 1000;

      display: flex;
      flex-direction: column;
      gap: 10px;

      padding: 8px 6px;
      border-radius: 999px;
      background:
        radial-gradient(circle at 10% 0%, rgba(56, 189, 248, 0.16), transparent 55%),
        radial-gradient(circle at 90% 100%, rgba(244, 114, 182, 0.14), transparent 55%),
        rgba(15, 23, 42, 0.88);
      border: 1px solid rgba(148, 163, 184, 0.35);
      animation: shareFloat 4.5s ease-in-out infinite;
    }

    /* inline variant (e.g. inside card footer) */
    .share-floating.share-floating--inline {
      position: static;
      transform: none;
      flex-direction: row;
      justify-content: flex-end;
      padding: 4px 0;
      background: transparent;
      border: none;
      animation: none;
    }

    /* circular icon buttons */
    .share-icon-btn {
      width: 32px;
      height: 32px;
      border-radius: 999px;
      border: none;
      background: transparent;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0;
      cursor: pointer;
    }

    .share-icon-btn ion-icon {
      font-size: 18px;
      color: #e5e7eb;
      filter: drop-shadow(0 0 4px rgba(15, 23, 42, 0.9));
    }

    /* brand tint per app */
    .share-icon-btn.wa ion-icon { color: #22c55e; }
    .share-icon-btn.fb ion-icon { color: #3b82f6; }
    .share-icon-btn.ig ion-icon { color: #f97316; }
    .share-icon-btn.generic ion-icon { color: #e5e7eb; }

    /* optional small bob animation to feel "alive" */
    @keyframes shareFloat {
      0%, 100% { transform: translateY(-50%); }
      50%      { transform: translateY(calc(-50% - 8px)); }
    }

    /* keep above dock on very short screens */
    @media (max-height: 640px) {
      .share-floating {
        top: auto;
        bottom: 96px;
        transform: none;
        animation: none;
      }
    }
  `],
})
export class SocialShareComponent {
  /** title for the share sheet / Facebook quote */
  @Input() shareTitle = 'My Horoscope';

  /** main text that will be shared (WhatsApp / Facebook / clipboard / etc.) */
  @Input() shareText = '✨ Shared via SohumAstroAI ✨';

  /** optional explicit URL; defaults to window.location.href (if available) */
  @Input() shareUrl?: string;

  /** optional: CSS selector of area to snapshot (e.g. "#horoscope-share-card") */
  @Input() captureSelector?: string;

  /** if true, renders inline (row) instead of fixed right-center bubble */
  @Input() inline = false;

  /** show the generic "system share" button on top */
  @Input() showGeneric = false;

  constructor() {
    addIcons({
      logoWhatsapp,
      logoFacebook,
      logoInstagram,
      shareSocialOutline,
    });
  }

  // --------- helpers to resolve text/url safely ---------

  private get resolvedText(): string {
    const t = this.shareText ?? '';
    return t.trim().length > 0 ? t : '✨ Shared via SohumAstroAI ✨';
  }

  private get resolvedTitle(): string {
    const t = this.shareTitle ?? '';
    return t.trim().length > 0 ? t : 'My Horoscope';
  }

  private get resolvedUrl(): string {
    if (this.shareUrl) return this.shareUrl;
    if (typeof window !== 'undefined' && window.location?.href) {
      return window.location.href;
    }
    return 'https://sohumastro.ai';
  }

  // --------- generic text-only share (kept as fallback) ---------

  async shareGeneric() {
    const text = this.resolvedText;
    const title = this.resolvedTitle;
    const url = this.resolvedUrl;

    try {
      const navAny = typeof navigator !== 'undefined' ? (navigator as any) : null;

      if (navAny?.share) {
        await navAny.share({ title, text, url });
        return;
      }

      if (navAny?.clipboard?.writeText) {
        await navAny.clipboard.writeText(`${title}\n\n${text}\n\n${url}`);
        alert('Text copied! Paste it into any app to share.');
      } else {
        alert('Sharing not supported here. You can copy & paste the text manually.');
      }
    } catch (err) {
      console.warn('[SocialShareComponent] generic share cancelled or failed', err);
    }
  }

  /** 
   * Main button behaviour:
   *  - if captureSelector is provided and supported → share image + text
   *  - else → fall back to text-only shareGeneric()
   */
  async shareGenericWithSnapshot() {
    // if no selector provided, keep old behaviour
    if (!this.captureSelector || typeof document === 'undefined') {
      return this.shareGeneric();
    }

    const target = document.querySelector(this.captureSelector) as HTMLElement | null;
    if (!target) {
      console.warn('[SocialShareComponent] capture target not found:', this.captureSelector);
      return this.shareGeneric();
    }

    try {
      // 1) capture DOM to canvas
      const canvas = await html2canvas(target, {
        backgroundColor: '#0b1020', // match your cosmic bg
        useCORS: true,
        scale: 2,                   // sharper on retina
      });

      // 2) canvas -> Blob
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png', 0.95)
      );

      if (!blob) {
        console.warn('[SocialShareComponent] failed to create blob from canvas');
        return this.shareGeneric();
      }

      // 3) Blob -> File
      const file = new File([blob], 'horoscope.png', { type: 'image/png' });

      const navAny = typeof navigator !== 'undefined' ? (navigator as any) : null;

      // 4) Check Web Share + files support
      if (!navAny?.canShare || !navAny.canShare({ files: [file] })) {
        // fallback: open the image so user can manually save/share
        const url = URL.createObjectURL(blob);
        if (typeof window !== 'undefined') {
          window.open(url, '_blank');
        }
        return;
      }

      // 5) Share image + text (most apps show image on top, text as caption)
      await navAny.share({
        title: this.resolvedTitle,
        text: this.resolvedText,
        files: [file],
      });
    } catch (err) {
      console.warn('[SocialShareComponent] shareGenericWithSnapshot failed, falling back', err);
      return this.shareGeneric();
    }
  }

  // --------- WhatsApp ---------
  shareToWhatsApp() {
    const text = encodeURIComponent(`${this.resolvedTitle}\n\n${this.resolvedText}\n\n${this.resolvedUrl}`);
    const url = `https://wa.me/?text=${text}`;
    if (typeof window !== 'undefined') {
      window.open(url, '_blank');
    }
  }

  // --------- Facebook ---------
  shareToFacebook() {
    const quote = encodeURIComponent(this.resolvedText);
    const pageUrl = encodeURIComponent(this.resolvedUrl);
    const shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${pageUrl}&quote=${quote}`;
    if (typeof window !== 'undefined') {
      window.open(shareUrl, '_blank');
    }
  }

  // --------- Instagram (best-effort text only) ---------
  async shareToInstagram() {
    const text = `${this.resolvedTitle}\n\n${this.resolvedText}`;

    try {
      const navAny = typeof navigator !== 'undefined' ? (navigator as any) : null;

      if (navAny?.share) {
        await navAny.share({ title: this.resolvedTitle, text });
        return;
      }

      if (navAny?.clipboard?.writeText) {
        await navAny.clipboard.writeText(text);
        alert('Horoscope copied! Open Instagram and paste it into your story or post.');
      } else {
        alert('Sharing not supported here. You can copy this text manually into Instagram.');
      }
    } catch (err) {
      console.warn('[SocialShareComponent] Instagram share cancelled or failed', err);
    }
  }
}
