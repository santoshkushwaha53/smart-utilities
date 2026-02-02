import { Component, OnInit, Inject } from '@angular/core';
import { CommonModule, DOCUMENT } from '@angular/common';
import { Router, NavigationEnd } from '@angular/router';

@Component({
  standalone: true,
  selector: 'app-social-float',
  imports: [CommonModule],
  templateUrl: './social-float.html',
  styleUrl: './social-float.scss',
})
export class SocialFloatComponent implements OnInit {

  shareUrl = '';
  shareText = '';

  constructor(
    private router: Router,
    @Inject(DOCUMENT) private doc: any
  ) {}

  ngOnInit(): void {
    this.buildShareMessage();

    this.router.events.subscribe(e => {
      if (e instanceof NavigationEnd) {
        this.buildShareMessage();
      }
    });
  }

  /** Build a high-quality share message from top content */
  private buildShareMessage(): void {
    const url = this.doc?.location?.href || '';
    this.shareUrl = encodeURIComponent(url);

    // 1️⃣ Meta description (best)
    const metaDesc =
      this.doc.querySelector('meta[name="description"]')?.getAttribute('content');

    // 2️⃣ Page H1
    const h1 =
      this.doc.querySelector('h1')?.innerText?.trim();

    // 3️⃣ Fallback brand message
    const message =
      metaDesc ||
      (h1 ? `${h1} — SmartUtilities` : 'SmartUtilities — Free online developer & productivity tools');

    this.shareText = encodeURIComponent(`✨ ${message}`);
  }

  copyLink(): void {
    const text = `${decodeURIComponent(this.shareText)}\n${decodeURIComponent(this.shareUrl)}`;

    const win = this.doc?.defaultView;
    const clipboard = win?.navigator?.clipboard;

    if (clipboard?.writeText) {
      clipboard.writeText(text);
      return;
    }

    // Fallback
    const ta = this.doc.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    this.doc.body.appendChild(ta);
    ta.select();
    this.doc.execCommand('copy');
    this.doc.body.removeChild(ta);
  }
}
