import { CommonModule } from '@angular/common';
import { AfterViewChecked, Component, ElementRef, Input, OnDestroy, inject, signal } from '@angular/core';

export interface ShareLine {
  label: string;
  value: string | number;
}

/** Headline result card with a WhatsApp share button, plus a bar pinned to the bottom on phones. */
@Component({
  selector: 'app-result-share',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './result-share.component.html',
  styleUrls: ['./result-share.component.scss'],
})
export class ResultShareComponent implements AfterViewChecked, OnDestroy {
  /** the pinned bar is only useful once the result card has scrolled out of view */
  readonly cardVisible = signal(true);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private card: Element | null = null;
  private io?: IntersectionObserver;

  ngAfterViewChecked(): void {
    const card = this.host.nativeElement.querySelector('.rs-card');
    if (card === this.card || typeof IntersectionObserver === 'undefined') return;
    this.card = card;
    this.io?.disconnect();
    if (!card) return;
    this.io = new IntersectionObserver(([e]) => this.cardVisible.set(e.isIntersecting));
    this.io.observe(card);
  }

  ngOnDestroy(): void {
    this.io?.disconnect();
  }

  @Input() title = 'Calculation';
  @Input() lines: ShareLine[] = [];
  /** what was entered, so the person receiving it can follow the result */
  @Input() details: ShareLine[] = [];

  get head(): ShareLine | undefined {
    // lead with what the person came for, not the first row
    return this.lines.find((l) => /take[- ]?home|in[- ]?hand|maturity value/i.test(l.label)) ?? this.lines[0];
  }

  get href(): string {
    const rows = (list: ShareLine[]) => list.map((l) => `• ${l.label}: ${l.value}`).join('\n');
    const url = typeof location === 'undefined' ? '' : location.href;
    const text = [
      `*${this.title}*`,
      rows([this.head, ...this.lines.filter((l) => l !== this.head)].filter((l): l is ShareLine => !!l).slice(0, 8)),
      this.details.length ? `\n_Based on_\n${rows(this.details.slice(0, 6))}` : '',
      url,
    ].filter(Boolean).join('\n');
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }
}

/** label/value pairs for the visible calculator fields */
export function fieldLines(
  fields: { key: string; label: string; type: string; options?: { label: string; value: unknown }[] }[] | undefined,
  model: Record<string, unknown> | undefined
): ShareLine[] {
  return (fields ?? [])
    .map((f) => {
      const raw = model?.[f.key];
      const value = f.type === 'select' ? f.options?.find((o) => o.value === raw)?.label ?? raw : raw;
      return { label: f.label, value: String(value ?? '') };
    })
    .filter((l) => l.value !== '' && l.value !== '0');
}
