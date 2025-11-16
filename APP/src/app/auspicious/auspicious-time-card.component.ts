import { Component, Input, OnInit, OnDestroy, AfterViewInit, signal, computed, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { AuspiciousTimeService, AuspiciousDayResult, Coords, AuspiciousWindow } from '../services/auspicious-time.service';

// Chart.js types only
import type { Chart as ChartType, TooltipItem, ChartDataset, Plugin } from 'chart.js';
let ChartModule: typeof import('chart.js/auto') | null = null;

@Component({
  selector: 'app-auspicious-time-card',
  standalone: true,
  imports: [CommonModule, IonicModule],
  templateUrl: './auspicious-time-card.component.html',
  styleUrls: ['./auspicious-time-card.component.scss']
})
export class AuspiciousTimeCardComponent implements OnInit, AfterViewInit, OnDestroy {
  // Inputs (bind your real data later)
  @Input() zodiacSign!: string;
  @Input() birthDateTimeISO?: string;
  @Input() coords?: Coords;
  @Input() userId?: string;
  @Input() title = 'Cosmic Auspicious Times';

  // State
  dayTab = signal<'today' | 'tomorrow'>('today');
  loading = signal<boolean>(true);
  error = signal<string | null>(null);
  resultToday = signal<AuspiciousDayResult | null>(null);
  resultTomorrow = signal<AuspiciousDayResult | null>(null);

  // Modal state
  showModal = signal<boolean>(false);
  selectedWindow = signal<AuspiciousWindow | null>(null);
  // NEW (already in your snippet)
  selectedTag = signal<string | null>(null);

  // Chart
  private chart?: ChartType;
  private destroyed = false;

  // Derived
  current = computed(() => this.dayTab() === 'today' ? this.resultToday() : this.resultTomorrow());
  windows = computed(() => this.current()?.windows ?? []);
  tags = computed(() => this.current()?.tags ?? []);
  peakText = computed(() => {
    const p = this.current()?.peak;
    return p ? `${this.formatHm(p.start)}–${this.formatHm(p.end)}` : '—';
  });

  constructor(private svc: AuspiciousTimeService) {
    // EFFECT 1: update chart whenever current dataset changes
   effect(() => {
    const isReady = !this.loading() && !!this.current();
    if (!isReady) return;

    // canvas now exists in DOM (because *ngIf is false)
    if (!this.chart) {
      this.initChart();   // creates the Chart instance
    }
    this.updateChart();   // pushes data (safe if it already exists)
  });

    // EFFECT 2: refresh data whenever user flips the tab
    effect(async () => {
      const tab = this.dayTab(); // track dependency
      this.loading.set(true);
      try {
        await this.fetchDay(tab);
      } finally {
        this.loading.set(false);
      }
    });
  }

  async ngOnInit() {
    try {
      this.loading.set(true);
      if (!ChartModule) ChartModule = await import('chart.js/auto');

      // Preload both days so switching is instant
      await Promise.all([this.fetchDay('today'), this.fetchDay('tomorrow')]);
    } catch (e: any) {
      this.error.set(e?.message ?? 'Failed to initialize.');
    } finally {
      this.loading.set(false);
    }
  }

  ngAfterViewInit() {
    // Init chart after first render (canvas exists)
    this.initChart();
    this.updateChart();
  }

  ngOnDestroy() {
    this.destroyed = true;
    this.chart?.destroy();
  }

  async fetchDay(which: 'today' | 'tomorrow') {
    const res = await this.svc.getAuspiciousDay({
      zodiacSign: this.zodiacSign,
      birthDateTimeISO: this.birthDateTimeISO,
      coords: this.coords,
      userId: this.userId,
      dayOffset: which === 'today' ? 0 : 1
    });
    if (this.destroyed) return;
    if (which === 'today') this.resultToday.set(res);
    else this.resultTomorrow.set(res);
  }

  setTab(which: 'today' | 'tomorrow') {
    if (this.dayTab() !== which) this.dayTab.set(which);
  }

  openWindow(w: AuspiciousWindow) {
    this.selectedTag.set(null);      // clear tag
    this.selectedWindow.set(w);
    this.showModal.set(true);
  }

  closeModal() {
    this.showModal.set(false);
    this.selectedTag.set(null);
    this.selectedWindow.set(null);
  }

  /** Chart: glowing line with gradient fill and hour labels */
  private initChart() {
    const el = document.getElementById('auspiciousLine') as HTMLCanvasElement | null;
    if (!el || !ChartModule) return;

    // subtle glow plugin
    const glowPlugin: Plugin<'line'> = {
      id: 'glow-line',
      afterDatasetsDraw: (chart) => {
        const { ctx } = chart;
        const meta = chart.getDatasetMeta(0);
        if (!meta?.dataset) return;
        ctx.save();
        ctx.shadowColor = 'rgba(120,220,255,.85)';
        ctx.shadowBlur = 18;
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = 'rgba(160,240,255,.95)';
        (meta.dataset as any).draw(ctx);
        ctx.restore();
      }
    };

    const ctx = el.getContext('2d')!;
    const gradient = ctx.createLinearGradient(0, 0, 0, 140);
    gradient.addColorStop(0, 'rgba(120,220,255,.35)');
    gradient.addColorStop(1, 'rgba(120,220,255,0)');

    const labels = Array.from({ length: 24 }, (_, h) => `${h.toString().padStart(2,'0')}:00`);
    const dataset: ChartDataset<'line'> = {
      label: 'Auspicious Score',
      data: new Array(24).fill(0),
      tension: 0.35,
      fill: true,
      backgroundColor: gradient,
      borderWidth: 2,
      pointRadius: 0
    };

    this.chart = new ChartModule!.default(ctx, {
      type: 'line',
      data: { labels, datasets: [dataset] },
      options: {
        responsive: true,
        animation: { duration: 700 },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: (items: TooltipItem<'line'>[]) =>
                items.length ? `Hour ${items[0].label}` : '',
              label: (t: TooltipItem<'line'>) => `Score: ${t.parsed.y}`
            }
          }
        },
        scales: {
          x: { ticks: { maxTicksLimit: 8 }, grid: { display: false } },
          y: { min: 0, max: 100, ticks: { stepSize: 20 }, grid: { color: 'rgba(255,255,255,.08)' } }
        }
      },
      plugins: [glowPlugin]
    });
  }

  private updateChart() {
    if (!this.chart) return;
    const hours = this.current()?.hourlyScores ?? new Array(24).fill(0);
    this.chart.data.datasets[0].data = hours;
    this.chart.update();
  }

  // Helpers
  formatHm(iso: string) {
    const d = new Date(iso);
    const hh = d.getHours().toString().padStart(2,'0');
    const mm = d.getMinutes().toString().padStart(2,'0');
    return `${hh}:${mm}`;
  }

  tagEmoji(tag: string) {
    const t = tag.toLowerCase();
    if (t.includes('romance') || t.includes('love')) return '💕';
    if (t.includes('launch') || t.includes('start')) return '🚀';
    if (t.includes('contract') || t.includes('deal')) return '📝';
    if (t.includes('wealth') || t.includes('money')) return '💰';
    if (t.includes('travel')) return '✈️';
    if (t.includes('learning') || t.includes('study')) return '📚';
    if (t.includes('health')) return '🩺';
    return '✨';
  }

  openTag(tag: string) {
    this.selectedWindow.set(null);   // clear window
    this.selectedTag.set(tag);
    this.showModal.set(true);
  }

  tagIcon(tag: string): { emoji: string; title: string; desc: string } {
    const t = tag.toLowerCase();
    if (t.includes('romance') || t.includes('love'))
      return { emoji: '💕', title: 'Romance', desc: 'Warm, harmonious vibes. Great for heartfelt talks, dates and emotional bonding.' };
    if (t.includes('launch') || t.includes('start'))
      return { emoji: '🚀', title: 'Launch', desc: 'Momentum and clarity favor initiations, proposals and first steps.' };
    if (t.includes('contract') || t.includes('deal'))
      return { emoji: '📝', title: 'Contracts', desc: 'Clear thinking and steady support for paperwork, agreements and signatures.' };
    if (t.includes('wealth') || t.includes('money'))
      return { emoji: '💰', title: 'Wealth', desc: 'Prosperous windows for finance, pricing, and value-aligned decisions.' };
    if (t.includes('travel'))
      return { emoji: '✈️', title: 'Travel', desc: 'Smooth routing and favorable timing for trips and movement.' };
    if (t.includes('learning') || t.includes('study'))
      return { emoji: '📚', title: 'Learning', desc: 'Mental clarity supports study, courses and skill building.' };
    if (t.includes('health'))
      return { emoji: '🩺', title: 'Health', desc: 'Gentle, supportive hours for wellness and routines.' };
    return { emoji: '✨', title: tag, desc: 'Positive flow aligned with this intention.' };
  }

  scoreBadge(score?: number) {
    if (score == null) return '—';
    if (score >= 80) return 'Excellent';
    if (score >= 60) return 'Good';
    if (score >= 40) return 'Fair';
    return 'Low';
  }

  planetEmoji(p: string) {
    const map: Record<string, string> = {
      Sun: '☉', Moon: '☽', Mars: '♂', Mercury: '☿', Jupiter: '♃',
      Venus: '♀', Saturn: '♄', Rahu: '☊', Ketu: '☋'
    };
    return map[p] ?? '★';
  }
}
