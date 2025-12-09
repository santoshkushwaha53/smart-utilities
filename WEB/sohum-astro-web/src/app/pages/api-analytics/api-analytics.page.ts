// src/app/pages/api-analytics/api-analytics.page.ts
import {
  Component,
  AfterViewInit,
  ViewChild,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Chart, ChartConfiguration } from 'chart.js/auto';

import {
  ApiCallLogService,
  ApiCallLog,
  ApiLogQuery,
} from '../../services/api-call-log.service';

interface ApiLogStats {
  total: number;
  okCount: number;
  errorCount: number;
  successRate: number;
  errorRate: number;
  avgDurationMs: number;
  fastestProvider: string | null;
  slowestProvider: string | null;
  slowestProviderDuration: number;
  busiestProvider: string | null;
  busiestProviderCalls: number;
  userCalls: number;
  backendCalls: number;
  lastCallTime: string | null;
}

@Component({
  selector: 'app-api-analytics',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './api-analytics.page.html',
  styleUrls: ['./api-analytics.page.scss'],
})
export class ApiAnalyticsPage implements AfterViewInit {
  private apiLogService = inject(ApiCallLogService);
  private router = inject(Router);

  @ViewChild('providerChartCanvas')
  providerChartCanvas!: ElementRef<HTMLCanvasElement>;

  @ViewChild('statusChartCanvas')
  statusChartCanvas!: ElementRef<HTMLCanvasElement>;

  private providerChart: Chart | null = null;
  private statusChart: Chart | null = null;

  // ---------- state ----------
  loading = signal(false);
  errorMsg = signal<string | null>(null);
  logs = signal<ApiCallLog[]>([]);

  // filters
  selectedProvider = signal<string>('all');
  selectedChannel = signal<'all' | 'user' | 'backend'>('all');
  dateFrom = signal<string | null>(null); // yyyy-MM-dd
  dateTo = signal<string | null>(null);

  // ---------- derived ----------
  providerOptions = computed(() => {
    const set = new Set<string>();
    this.logs().forEach((l) => {
      if (l.provider_id) set.add(l.provider_id);
    });
    return Array.from(set).sort();
  });

  filteredLogs = computed(() => {
    const provider = this.selectedProvider();
    const channel = this.selectedChannel();
    const from = this.dateFrom();
    const to = this.dateTo();

    return this.logs().filter((row) => {
      if (provider !== 'all' && row.provider_id !== provider) return false;
      if (channel !== 'all' && row.call_channel !== channel) return false;

      if (from) {
        const rowDate = new Date(row.started_at);
        const fromDate = new Date(from + 'T00:00:00');
        if (rowDate < fromDate) return false;
      }

      if (to) {
        const rowDate = new Date(row.started_at);
        const toDate = new Date(to + 'T23:59:59');
        if (rowDate > toDate) return false;
      }

      return true;
    });
  });

  stats = computed<ApiLogStats>(() => {
    const rows = this.filteredLogs();
    const total = rows.length;

    let okCount = 0;
    let errorCount = 0;
    let userCalls = 0;
    let backendCalls = 0;

    let durationSum = 0;
    let durationCount = 0;

    let lastCallTime: string | null = null;

    const providerBuckets: Record<
      string,
      { count: number; totalMs: number; avgMs: number }
    > = {};

    rows.forEach((r) => {
      if (r.ok === true) okCount++;
      if (r.ok === false) errorCount++;

      if (r.call_channel === 'user') userCalls++;
      if (r.call_channel === 'backend') backendCalls++;

      if (typeof r.duration_ms === 'number') {
        durationSum += r.duration_ms;
        durationCount++;
      }

      const started = r.started_at ? new Date(r.started_at).getTime() : NaN;
      if (!Number.isNaN(started)) {
        if (!lastCallTime || started > new Date(lastCallTime).getTime()) {
          lastCallTime = new Date(started).toLocaleString();
        }
      }

      const key = r.provider_id || 'unknown';
      if (!providerBuckets[key]) {
        providerBuckets[key] = { count: 0, totalMs: 0, avgMs: 0 };
      }
      providerBuckets[key].count += 1;
      if (typeof r.duration_ms === 'number') {
        providerBuckets[key].totalMs += r.duration_ms;
      }
    });

    Object.values(providerBuckets).forEach((b) => {
      b.avgMs = b.count > 0 ? b.totalMs / b.count : 0;
    });

    let fastestProvider: string | null = null;
    let slowestProvider: string | null = null;
    let slowestProviderDuration = 0;
    let busiestProvider: string | null = null;
    let busiestProviderCalls = 0;

    Object.entries(providerBuckets).forEach(([name, b]) => {
      if (b.count > 0) {
        if (
          fastestProvider === null ||
          b.avgMs < providerBuckets[fastestProvider].avgMs
        ) {
          fastestProvider = name;
        }
        if (
          slowestProvider === null ||
          b.avgMs > providerBuckets[slowestProvider].avgMs
        ) {
          slowestProvider = name;
          slowestProviderDuration = Math.round(b.avgMs);
        }
      }
      if (b.count > busiestProviderCalls) {
        busiestProvider = name;
        busiestProviderCalls = b.count;
      }
    });

    const avgDurationMs =
      durationCount > 0 ? Math.round(durationSum / durationCount) : 0;

    const successRate = total > 0 ? Math.round((okCount / total) * 100) : 0;
    const errorRate = total > 0 ? Math.round((errorCount / total) * 100) : 0;

    return {
      total,
      okCount,
      errorCount,
      successRate,
      errorRate,
      avgDurationMs,
      fastestProvider,
      slowestProvider,
      slowestProviderDuration,
      busiestProvider,
      busiestProviderCalls,
      userCalls,
      backendCalls,
      lastCallTime,
    };
  });

  constructor() {
    // update charts whenever filtered logs change
    effect(() => {
      const rows = this.filteredLogs();
      this.updateProviderChart(rows);
      this.updateStatusChart();
    });

    this.refresh();
  }

  ngAfterViewInit(): void {
    if (this.logs().length > 0) {
      this.updateProviderChart(this.filteredLogs());
      this.updateStatusChart();
    }
  }

  // ---------- API ----------
  refresh() {
    this.loading.set(true);
    this.errorMsg.set(null);

    const provider = this.selectedProvider();
    const channel = this.selectedChannel();
    const from = this.dateFrom();
    const to = this.dateTo();

    const query: ApiLogQuery = {};
    if (provider !== 'all') query.providerId = provider;
    if (channel !== 'all') query.callChannel = channel;
    if (from) query.from = from;
    if (to) query.to = to;

    this.apiLogService.getLogs(query).subscribe({
      next: (rows) => {
        this.logs.set(rows || []);
        this.loading.set(false);

        if (this.providerChartCanvas) {
          this.updateProviderChart(this.filteredLogs());
          this.updateStatusChart();
        }
      },
      error: (err) => {
        console.error('LOGS LOAD ERROR', err);
        this.errorMsg.set(
          err?.error?.error ||
            err?.error?.message ||
            'Failed to load logs'
        );
        this.loading.set(false);
      },
    });
  }

  // ---------- charts ----------
  private updateProviderChart(rows: ApiCallLog[]) {
    if (!this.providerChartCanvas) return;

    const byProvider: Record<string, { count: number; totalMs: number }> = {};

    rows.forEach((r) => {
      const key = r.provider_id || 'unknown';
      if (!byProvider[key]) {
        byProvider[key] = { count: 0, totalMs: 0 };
      }
      byProvider[key].count += 1;
      if (typeof r.duration_ms === 'number') {
        byProvider[key].totalMs += r.duration_ms;
      }
    });

    const labels: string[] = [];
    const counts: number[] = [];
    const avgDurations: number[] = [];

    Object.entries(byProvider).forEach(([prov, stats]) => {
      labels.push(prov);
      counts.push(stats.count);
      const avg =
        stats.count > 0 ? Math.round(stats.totalMs / stats.count) : 0;
      avgDurations.push(avg);
    });

    const config: ChartConfiguration<'bar'> = {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Call count',
            data: counts,
          },
          {
            label: 'Avg duration (ms)',
            data: avgDurations,
          },
        ],
      },
      options: {
        responsive: true,
        plugins: {
          legend: { display: true },
          tooltip: { enabled: true },
        },
      },
    };

    if (this.providerChart) {
      this.providerChart.data = config.data;
      this.providerChart.update();
    } else {
      const ctx = this.providerChartCanvas.nativeElement.getContext('2d');
      if (!ctx) return;
      this.providerChart = new Chart(ctx, config);
    }
  }

  private updateStatusChart() {
    if (!this.statusChartCanvas) return;

    const s = this.stats();

    const data = [s.okCount, s.errorCount];

    const config: ChartConfiguration<'doughnut'> = {
      type: 'doughnut',
      data: {
        labels: ['OK', 'Error'],
        datasets: [
          {
            data,
          },
        ],
      },
      options: {
        responsive: true,
        plugins: {
          legend: { display: true },
          tooltip: { enabled: true },
        },
      },
    };

    if (this.statusChart) {
      this.statusChart.data = config.data;
      this.statusChart.update();
    } else {
      const ctx = this.statusChartCanvas.nativeElement.getContext('2d');
      if (!ctx) return;
      this.statusChart = new Chart(ctx, config);
    }
  }

  // ---------- filter handlers (used in HTML) ----------
  onProviderChange(ev: Event) {
    const val = (ev.target as HTMLSelectElement).value;
    this.selectedProvider.set(val);
    this.refresh();
  }

  onChannelChange(ev: Event) {
    const val = (ev.target as HTMLSelectElement)
      .value as 'all' | 'user' | 'backend';
    this.selectedChannel.set(val);
    this.refresh();
  }

  onDateFromChange(ev: Event) {
    const val = (ev.target as HTMLInputElement).value || null;
    this.dateFrom.set(val);
    this.refresh();
  }

  onDateToChange(ev: Event) {
    const val = (ev.target as HTMLInputElement).value || null;
    this.dateTo.set(val);
    this.refresh();
  }

  clearFilters() {
    this.selectedProvider.set('all');
    this.selectedChannel.set('all');
    this.dateFrom.set(null);
    this.dateTo.set(null);
    this.refresh();
  }

  formatDateTime(iso: string | null): string {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleString();
  }

  // ---------- navigation / auth ----------
  goBack() {
    // adjust route if your dashboard path is different
    this.router.navigate(['/dashboard']);
  }

  logout() {
    // plug into your real auth logout if you have one
    // e.g. this.auth.logout();
    this.router.navigate(['/signin']);
  }
}
