import { CommonModule, DOCUMENT } from '@angular/common';
import { AfterViewInit, Component, ElementRef, EventEmitter, Inject, Input, Output, ViewChild } from '@angular/core';

declare global {
  interface Window { adsbygoogle: any[] }
}

@Component({
  standalone: true,
  selector: 'app-adsense',
  imports: [CommonModule],
  template: `
    <div class="adWrap" [style.display]="filled ? 'block' : 'none'">
      <ins #ins
           class="adsbygoogle"
           style="display:block"
           [attr.data-ad-client]="adClient"
           [attr.data-ad-slot]="adSlot"
           [attr.data-ad-format]="adFormat"
           [attr.data-full-width-responsive]="responsive ? 'true' : 'false'"></ins>
    </div>
  `,
  styles: [`
    .adWrap { width: 100%; }
  `]
})
export class AdsenseComponent implements AfterViewInit {
  @Input() adClient!: string;        // ca-pub-...
  @Input() adSlot!: string;          // slot id
  @Input() adFormat: string = 'auto';
  @Input() responsive = true;

  /** Emits true if iframe rendered; false if not */
  @Output() filledChange = new EventEmitter<boolean>();

  @ViewChild('ins', { static: true }) insRef!: ElementRef<HTMLElement>;

  filled = false;

  constructor(@Inject(DOCUMENT) private doc: Document) {}

  ngAfterViewInit(): void {
    if (!this.adClient || !this.adSlot) {
      this.setFilled(false);
      return;
    }

    // If script missing, hide (prevents blank space)
    const scriptOk = !!this.doc.querySelector('script[src*="adsbygoogle.js"]');
    if (!scriptOk) {
      this.setFilled(false);
      return;
    }

    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      this.setFilled(false);
      return;
    }

    // Check a few times if AdSense injected iframe
    this.checkFilled(6); // ~3 seconds total
  }

  private checkFilled(triesLeft: number) {
    setTimeout(() => {
      const ins = this.insRef?.nativeElement;
      const hasIframe = !!ins?.querySelector('iframe');

      if (hasIframe) {
        this.setFilled(true);
        return;
      }

      if (triesLeft <= 1) {
        this.setFilled(false);
        return;
      }

      this.checkFilled(triesLeft - 1);
    }, 500);
  }

  private setFilled(v: boolean) {
    this.filled = v;
    this.filledChange.emit(v);
  }
}
