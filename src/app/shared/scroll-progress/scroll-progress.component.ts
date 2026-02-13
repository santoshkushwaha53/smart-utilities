import { CommonModule } from "@angular/common";
import { Component, HostListener, Input, OnDestroy, OnInit } from "@angular/core";

@Component({
  selector: "app-scroll-progress",
  standalone: true,
  imports: [CommonModule], // ✅ REQUIRED for *ngIf, *ngFor etc
  templateUrl: "./scroll-progress.component.html",
  styleUrls: ["./scroll-progress.component.scss"],
})
export class ScrollProgressComponent implements OnInit, OnDestroy {
  @Input() contentSelector: string | null = null;
  @Input() wordsPerMinute = 220;
  @Input() hideUntilPx = 120;

  progress = 0;
  remainingPct = 100;
  remainingMins = 0;
  visible = false;

  private raf = 0;

  ngOnInit(): void {
    this.recalc();
  }

  ngOnDestroy(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
  }

  @HostListener("window:scroll")
  onScroll(): void {
    this.schedule();
  }

  @HostListener("window:resize")
  onResize(): void {
    this.schedule();
  }

  private schedule(): void {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.recalc();
    });
  }

  private recalc(): void {
    const docEl = document.documentElement;
    const scrollTop = window.scrollY || docEl.scrollTop || 0;
    const viewportH = window.innerHeight || docEl.clientHeight || 0;

    // Prefer content container if provided
    if (this.contentSelector) {
      const el = document.querySelector(this.contentSelector) as HTMLElement | null;
      if (el) {
        const rect = el.getBoundingClientRect();
        const elTop = rect.top + scrollTop;
        const elBottom = elTop + el.offsetHeight;
        const elScrollable = Math.max(0, (elBottom - elTop) - viewportH);

        const relScroll = Math.min(Math.max(scrollTop - elTop, 0), elScrollable);
        const pct = elScrollable > 0 ? (relScroll / elScrollable) * 100 : 100;

        this.setProgress(pct);

        const words = this.countWords(el.innerText || "");
        const totalMins = words > 0 ? words / this.wordsPerMinute : 0;
        const remaining = totalMins * (1 - pct / 100);

        this.remainingMins = Math.max(0, Math.round(remaining));
        this.visible = relScroll > this.hideUntilPx;
        return;
      }
    }

    // Fallback: whole document
    const totalScrollable = docEl.scrollHeight - viewportH;
    const pct = totalScrollable > 0 ? (scrollTop / totalScrollable) * 100 : 100;

    this.setProgress(pct);

    const words = this.countWords(document.body?.innerText || "");
    const totalMins = words > 0 ? words / this.wordsPerMinute : 0;
    const remaining = totalMins * (1 - pct / 100);

    this.remainingMins = Math.max(0, Math.round(remaining));
    this.visible = scrollTop > this.hideUntilPx;
  }

  private setProgress(pct: number): void {
    const clamped = Math.max(0, Math.min(100, pct));
    this.progress = Math.round(clamped);
    this.remainingPct = Math.max(0, 100 - this.progress);
  }

  private countWords(text: string): number {
    return text.trim().split(/\s+/).filter(Boolean).length;
  }

  scrollToTop(): void {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}
