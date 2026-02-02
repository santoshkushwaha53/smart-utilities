import { CommonModule } from '@angular/common';
import { Component, Input, OnInit } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Inject, PLATFORM_ID } from '@angular/core';

@Component({
  selector: 'app-tool-shell',
  standalone: true,
  imports: [CommonModule],
  template: `
  <section class="page">
    <!-- background glow -->
    <div class="bg-glow" aria-hidden="true"></div>

    <header class="head">
      <div class="kicker">SmartUtilities</div>
      <h1 class="title">{{ title }}</h1>
      <p class="sub">{{ subtitle }}</p>
    </header>

    <div class="content">
      <ng-content></ng-content>
    </div>
  </section>
  `,
  styles: [`
    :host{display:block}
    .page{
      position:relative;
      max-width:1100px;
      margin:0 auto;
      padding:32px 16px 56px;
    }
    .bg-glow{
      position:absolute; inset:-40px -20px auto;
      height:340px;
      background:
        radial-gradient(ellipse at 20% 30%, rgba(124,58,237,.28), transparent 55%),
        radial-gradient(ellipse at 80% 30%, rgba(56,189,248,.22), transparent 55%),
        radial-gradient(ellipse at 50% 70%, rgba(99,102,241,.16), transparent 60%);
      filter: blur(6px);
      pointer-events:none;
      z-index:0;
    }
    .head{position:relative; z-index:1; text-align:center; padding:20px 0 10px;}
    .kicker{
      display:inline-flex; align-items:center; gap:8px;
      font-size:12px; letter-spacing:.18em; text-transform:uppercase;
      color:rgba(226,232,240,.75);
      border:1px solid rgba(255,255,255,.10);
      background:rgba(255,255,255,.04);
      padding:8px 12px;
      border-radius:999px;
    }
    .title{
      margin:14px 0 0;
      font-size:34px;
      line-height:1.1;
      font-weight:800;
      color: #e5e7eb;
      text-shadow: 0 0 28px rgba(124,58,237,.18);
    }
    .sub{
      margin:10px auto 0;
      max-width:720px;
      font-size:15px;
      line-height:1.6;
      color: rgba(226,232,240,.78);
    }
    .content{position:relative; z-index:1; margin-top:22px;}
    @media (min-width: 768px){
      .page{padding:44px 22px 70px;}
      .title{font-size:42px;}
      .sub{font-size:16px;}
    }
  `]
})
export class ToolShellComponent implements OnInit {
  @Input() title = '';
  @Input() subtitle = '';

  // SEO
  @Input() seoTitle = '';
  @Input() seoDesc = '';
  @Input() canonicalPath = ''; // ex: /dev-tools

  constructor(
  private titleSvc: Title,
  private meta: Meta,
  @Inject(DOCUMENT) private doc: any,
  @Inject(PLATFORM_ID) private platformId: object
) {}


  ngOnInit(): void {
    const t = (this.seoTitle || this.title).trim();
    if (t) this.titleSvc.setTitle(`${t} | SmartUtilities`);

    if (this.seoDesc) {
      this.meta.updateTag({ name: 'description', content: this.seoDesc });
      this.meta.updateTag({ property: 'og:description', content: this.seoDesc });
    }
    if (t) this.meta.updateTag({ property: 'og:title', content: t });

    // Canonical
    // Canonical (SSR-safe)
if (this.canonicalPath && isPlatformBrowser(this.platformId)) {
  const href = `https://smartutilities.yourdomain.com${this.canonicalPath}`;

  let link = this.doc?.querySelector?.("link[rel='canonical']");
  if (!link) {
    link = this.doc?.createElement?.('link');
    if (!link) return;

    link.rel = 'canonical';
    this.doc.head?.appendChild?.(link);
  }

  link.href = href;
}

  }
}
