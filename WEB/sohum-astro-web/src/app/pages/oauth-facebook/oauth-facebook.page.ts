import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  standalone: true,
  selector: 'app-oauth-facebook',
  imports: [CommonModule],
  template: `
    <div class="wrap">
      <h3>Signing you in…</h3>
      <p>This window will close automatically.</p>
      <p *ngIf="showCloseHint" class="hint">
        If it doesn’t close, please close this window and return to the login page.
      </p>
    </div>
  `,
  styles: [`
    .wrap{padding:16px;font-family:system-ui}
    .hint{opacity:.7}
  `]
})
export class OauthFacebookPage implements OnInit {
  showCloseHint = false;

  ngOnInit(): void {
    try {
      // payload is in URL hash: #payload=...
      const hash = window.location.hash || '';
      const m = hash.match(/payload=([^&]+)/);
      const raw = m?.[1] ? decodeURIComponent(m[1]) : null;
      const data = raw ? JSON.parse(raw) : null;

      // ✅ postMessage to opener (same-origin target)
      const targetOrigin = window.location.origin;

      if (data && window.opener && !window.opener.closed) {
        try { window.opener.postMessage(data, targetOrigin); } catch {}
      }

      // ✅ also BroadcastChannel fallback
      const channel = data?.channel || 'sohum_fb_oauth';
      try {
        const bc = new BroadcastChannel(channel);
        bc.postMessage(data);
        bc.close();
      } catch {}

      // ✅ close popup (stronger close sequence)
      setTimeout(() => {
        try { window.close(); } catch {}
        try { (window as any).open('', '_self'); window.close(); } catch {}
      }, 50);

      // show hint if still open
      setTimeout(() => { this.showCloseHint = true; }, 800);

    } catch (e) {
      console.error('[oauth-facebook] failed:', e);
      this.showCloseHint = true;
    }
  }
}
