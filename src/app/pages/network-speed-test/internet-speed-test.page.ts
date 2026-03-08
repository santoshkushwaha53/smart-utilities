import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  computed,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Location } from '@angular/common';
import { Router } from '@angular/router';

type TestPhase = 'idle' | 'ping' | 'download' | 'upload' | 'complete' | 'error';
type QualityTone = 'good' | 'warn' | 'risk';

type TimelinePoint = {
  t: number;
  downloadMbps: number | null;
  uploadMbps: number | null;
  pingMs: number | null;
};

type TestHistoryItem = {
  testedAt: string;
  testedAtEpoch: number;
  pingMs: number;
  jitterMs: number;
  downloadMbps: number;
  uploadMbps: number | null;
  rating: string;
  browser: string;
  deviceType: string;
  networkType: string;
  publicIp?: string;
  ispName?: string;
  locationLabel?: string;
};

type ExperienceBadge = {
  label: string;
  value: string;
  tone: QualityTone;
  hint: string;
};

@Component({
  selector: 'app-internet-speed-test-page',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './internet-speed-test.page.html',
  styleUrls: ['./internet-speed-test.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InternetSpeedTestPage implements AfterViewInit, OnDestroy {
  constructor(
    private readonly location: Location,
    private readonly router: Router
  ) {}

  @ViewChild('chartCanvas') chartCanvas?: ElementRef<HTMLCanvasElement>;

  // IMPORTANT:
  // ping should use a tiny file, not the 100 MB file
  private readonly pingTestUrl = '/assets/network/ping.txt';
  private readonly downloadTestUrl = '/assets/network/speed-test-100mb.bin';
  private readonly uploadTestUrl = '/api/network/upload-test';
  private readonly storageKey = 'smartutilities_speed_test_history_v2';

  private chartAnimationId: number | null = null;

  protected readonly phase = signal<TestPhase>('idle');
  protected readonly progress = signal(0);
  protected readonly statusText = signal('Ready to test your connection.');
  protected readonly errorMessage = signal('');

  protected readonly pingMs = signal<number | null>(null);
  protected readonly jitterMs = signal<number | null>(null);
  protected readonly downloadMbps = signal<number | null>(null);
  protected readonly uploadMbps = signal<number | null>(null);

  protected readonly liveDownloadRate = signal<number | null>(null);
  protected readonly liveUploadRate = signal<number | null>(null);

  protected readonly responseTimeMs = signal<number | null>(null);
  protected readonly testedBytesDownload = signal<number>(0);
  protected readonly testedBytesUpload = signal<number>(0);

  protected readonly selectedFileSizeMb = signal(100);
  protected readonly history = signal<TestHistoryItem[]>([]);
  protected readonly timeline = signal<TimelinePoint[]>([]);

  protected readonly browserName = signal('');
  protected readonly deviceType = signal('');
  protected readonly networkType = signal('Unknown');
  protected readonly lastTestTimestamp = signal<string>('');

  protected readonly publicIp = signal('—');
  protected readonly ispName = signal('—');
  protected readonly asnLabel = signal('—');
  protected readonly locationLabel = signal('—');
  protected readonly timezoneLabel = signal('—');

  protected readonly isRunning = computed(() =>
    this.phase() === 'ping' || this.phase() === 'download' || this.phase() === 'upload'
  );

  protected readonly currentGaugeSpeed = computed(() => {
    if (this.phase() === 'upload') return this.liveUploadRate() ?? this.uploadMbps() ?? 0;
    return this.liveDownloadRate() ?? this.downloadMbps() ?? 0;
  });

  protected readonly maxGaugeSpeed = computed(() => {
    const current = this.currentGaugeSpeed();
    if (current <= 25) return 25;
    if (current <= 50) return 50;
    if (current <= 100) return 100;
    if (current <= 200) return 200;
    if (current <= 500) return 500;
    if (current <= 1000) return 1000;
    return 2000;
  });

  protected readonly gaugePercent = computed(() => {
    const current = this.currentGaugeSpeed();
    const max = this.maxGaugeSpeed();
    return Math.max(0, Math.min(100, (current / max) * 100));
  });

  protected readonly downloadQuality = computed(() => this.getDownloadQuality(this.downloadMbps()));
  protected readonly streamingQuality = computed(() =>
    this.getStreamingQuality(this.downloadMbps())
  );
  protected readonly callQuality = computed(() =>
    this.getCallQuality(this.pingMs(), this.jitterMs(), this.downloadMbps())
  );
  protected readonly gamingQuality = computed(() =>
    this.getGamingQuality(this.pingMs(), this.jitterMs())
  );
  protected readonly verdictTone = computed<QualityTone>(() => this.getVerdictTone());

  protected readonly overallScore = computed(() => {
    const d = this.downloadMbps();
    const u = this.uploadMbps();
    const p = this.pingMs();
    const j = this.jitterMs();

    if (d == null || p == null || j == null) return null;

    let score = 45;

    if (d >= 150) score += 25;
    else if (d >= 75) score += 20;
    else if (d >= 25) score += 15;
    else if (d >= 10) score += 10;
    else if (d >= 3) score += 5;

    if (u != null) {
      if (u >= 50) score += 12;
      else if (u >= 20) score += 9;
      else if (u >= 10) score += 6;
      else if (u >= 3) score += 3;
    }

    if (p < 20) score += 10;
    else if (p < 40) score += 7;
    else if (p < 70) score += 4;
    else if (p < 100) score += 1;
    else score -= 6;

    if (j < 5) score += 8;
    else if (j < 10) score += 5;
    else if (j < 20) score += 2;
    else if (j < 30) score -= 2;
    else score -= 8;

    return Math.max(0, Math.min(100, Math.round(score)));
  });

  protected readonly overallLabel = computed(() => {
    const score = this.overallScore();
    if (score == null) return '—';
    if (score >= 85) return 'Excellent';
    if (score >= 70) return 'Good';
    if (score >= 50) return 'Average';
    return 'Poor';
  });

  protected readonly overallTone = computed<QualityTone>(() => {
    const score = this.overallScore();
    if (score == null) return 'warn';
    if (score >= 70) return 'good';
    if (score >= 50) return 'warn';
    return 'risk';
  });

  protected readonly metricExplanations = computed(() => [
    { label: 'Download', text: 'Main speed for browsing, streaming, and downloading files.' },
    { label: 'Upload', text: 'Useful for calls, cloud backups, file sending, and posting content.' },
    { label: 'Ping', text: 'Lower is better for responsiveness in gaming, browsing, and calls.' },
    { label: 'Jitter', text: 'Lower means your connection is more stable and consistent.' },
  ]);

  protected readonly connectionNarrative = computed(() => {
    const d = this.downloadMbps();
    const p = this.pingMs();
    const j = this.jitterMs();

    if (d == null || p == null || j == null) {
      return 'Run the speed test to see a realistic browser-based connection estimate, network profile, and practical quality analysis.';
    }

    return `This connection delivered ${d.toFixed(2)} Mbps download, ${
      this.uploadMbps() != null ? this.uploadMbps()!.toFixed(2) + ' Mbps upload, ' : ''
    }${p.toFixed(1)} ms ping, and ${j.toFixed(1)} ms jitter. These measurements suggest ${
      this.getOverallNarrative(d, p, j)
    }`;
  });

  protected readonly estimatedDownloadTime = computed(() => {
    const speed = this.downloadMbps();
    const sizeMb = this.selectedFileSizeMb();
    if (!speed || speed <= 0) return '—';

    const seconds = sizeMb / speed;
    return this.formatDuration(seconds);
  });

  protected readonly peakDownloadSpeed = computed(() => {
    const points = this.timeline().map((p) => p.downloadMbps ?? 0).filter((v) => v > 0);
    return points.length ? Math.max(...points) : null;
  });

  protected readonly avgDownloadSpeed = computed(() => {
    const points = this.timeline().map((p) => p.downloadMbps ?? 0).filter((v) => v > 0);
    return points.length ? points.reduce((a, b) => a + b, 0) / points.length : null;
  });

  protected readonly stabilityScore = computed(() => {
    const jitter = this.jitterMs();
    if (jitter == null) return null;
    if (jitter <= 5) return 'Excellent stability';
    if (jitter <= 15) return 'Good stability';
    if (jitter <= 30) return 'Moderate stability';
    return 'Unstable connection';
  });

  protected readonly experienceBadges = computed<ExperienceBadge[]>(() => [
    this.makeBadge('Browsing', this.getBrowsingBadge(), 'General page loading and everyday use'),
    this.makeBadge('Video calls', this.callQuality(), 'Zoom, Meet, Teams, and other calls'),
    this.makeBadge('4K streaming', this.get4kBadge(), 'High-bitrate streaming performance'),
    this.makeBadge('Gaming', this.gamingQuality(), 'Fast-response real-time play'),
    this.makeBadge('Remote work', this.getRemoteWorkBadge(), 'Calls, uploads, and cloud workflows'),
    this.makeBadge('Large uploads', this.getUploadBadge(), 'Useful for sending big files smoothly'),
  ]);

  protected readonly previousComparison = computed(() => {
    const currentDownload = this.downloadMbps();
    const currentUpload = this.uploadMbps();
    const currentPing = this.pingMs();
    const items = this.history();

    if (items.length < 2 || currentDownload == null || currentPing == null) {
      return null;
    }

    const previous = items[1];
    const downloadDiff = currentDownload - previous.downloadMbps;
    const pingDiff = currentPing - previous.pingMs;
    const uploadDiff =
      currentUpload != null && previous.uploadMbps != null ? currentUpload - previous.uploadMbps : null;

    return {
      previous,
      downloadDiff,
      pingDiff,
      uploadDiff,
      downloadText:
        downloadDiff === 0
          ? 'Download is unchanged from your previous test.'
          : `Download is ${Math.abs(downloadDiff).toFixed(2)} Mbps ${
              downloadDiff > 0 ? 'faster' : 'slower'
            } than your previous test.`,
      pingText:
        pingDiff === 0
          ? 'Ping is unchanged from your previous test.'
          : `Ping ${pingDiff < 0 ? 'improved' : 'increased'} by ${Math.abs(pingDiff).toFixed(2)} ms.`,
      uploadText:
        uploadDiff == null
          ? 'No upload comparison is available yet.'
          : uploadDiff === 0
          ? 'Upload is unchanged from your previous test.'
          : `Upload is ${Math.abs(uploadDiff).toFixed(2)} Mbps ${
              uploadDiff > 0 ? 'faster' : 'slower'
            } than your previous test.`,
    };
  });

  protected readonly bestResult = computed(() => {
    const items = this.history();
    if (!items.length) return null;
    return [...items].sort((a, b) => b.downloadMbps - a.downloadMbps)[0];
  });

  protected readonly worstResult = computed(() => {
    const items = this.history();
    if (!items.length) return null;
    return [...items].sort((a, b) => a.downloadMbps - b.downloadMbps)[0];
  });

  protected readonly todayAverage = computed(() => {
    const items = this.history();
    if (!items.length) return null;

    const today = new Date().toDateString();
    const todaysItems = items.filter((x) => new Date(x.testedAtEpoch).toDateString() === today);
    if (!todaysItems.length) return null;

    const avg = todaysItems.reduce((sum, x) => sum + x.downloadMbps, 0) / todaysItems.length;
    return Number(avg.toFixed(2));
  });

  protected readonly smartTips = computed(() => {
    const d = this.downloadMbps();
    const u = this.uploadMbps();
    const p = this.pingMs();
    const j = this.jitterMs();

    const tips: string[] = [];
    if (d == null || p == null || j == null) {
      tips.push('Run the speed test to get personalized connection tips.');
      return tips;
    }

    if (d >= 25) {
      tips.push('Your connection looks good for HD streaming and everyday work.');
    } else if (d < 10) {
      tips.push('Download speed is on the lower side, so large downloads and high-quality streaming may feel slow.');
    }

    if (u != null && u < 5) {
      tips.push('Upload speed may feel limited for cloud sync, live streaming, or sending large files.');
    }

    if (p > 80) {
      tips.push('Higher ping can make browsing and gaming feel less responsive.');
    }

    if (j > 20) {
      tips.push('Higher jitter may affect call quality and real-time stability.');
    }

    tips.push('Try moving closer to the router or using a wired connection for more stable results.');
    tips.push('Pause large background downloads or sync apps before re-testing for a cleaner reading.');

    return tips;
  });

  protected readonly trustNote = computed(() => {
    return 'This is a browser-based speed estimate measured from your current device and browser to this test host. ISP/provider and location are based on public IP lookup and are approximate.';
  });

  ngAfterViewInit(): void {
    this.browserName.set(this.detectBrowser());
    this.deviceType.set(this.detectDeviceType());
    this.networkType.set(this.detectNetworkType());
    this.loadHistory();
    this.startChartLoop();
  }

  ngOnDestroy(): void {
    if (this.chartAnimationId != null) cancelAnimationFrame(this.chartAnimationId);
  }

  protected async runTest(): Promise<void> {
    this.resetForNewRun();

    try {
      await this.fetchNetworkProfile();
      await this.verifyTestAssets();

      this.phase.set('ping');
      this.statusText.set('Checking ping and jitter...');
      this.progress.set(8);

      const pingSamples = await this.measurePingAndJitter();
      const avgPing = this.average(pingSamples);
      const jitter = this.calculateJitter(pingSamples);

      this.pingMs.set(avgPing);
      this.jitterMs.set(jitter);
      this.responseTimeMs.set(avgPing);

      this.phase.set('download');
      this.statusText.set('Testing download speed...');
      this.progress.set(24);

      const download = await this.measureDownloadSpeed();
      this.downloadMbps.set(download.mbps);
      this.liveDownloadRate.set(download.mbps);
      this.testedBytesDownload.set(download.bytes);

      this.phase.set('upload');
      this.statusText.set('Testing upload speed...');
      this.progress.set(74);

      const upload = await this.measureUploadSpeedSafe();
      this.uploadMbps.set(upload);
      this.liveUploadRate.set(upload);

      this.phase.set('complete');
      this.progress.set(100);
      this.statusText.set('Speed test completed.');
      this.lastTestTimestamp.set(new Date().toLocaleString());

      this.pushHistory();
    } catch (err: any) {
      console.error('Speed test failed:', err);
      this.phase.set('error');
      this.progress.set(100);
      this.statusText.set('Speed test failed.');
      this.errorMessage.set(err?.message || 'The speed test could not finish.');
    }
  }

  protected resetAll(): void {
    this.phase.set('idle');
    this.progress.set(0);
    this.statusText.set('Ready to test your connection.');
    this.errorMessage.set('');
    this.pingMs.set(null);
    this.jitterMs.set(null);
    this.downloadMbps.set(null);
    this.uploadMbps.set(null);
    this.liveDownloadRate.set(null);
    this.liveUploadRate.set(null);
    this.responseTimeMs.set(null);
    this.testedBytesDownload.set(0);
    this.testedBytesUpload.set(0);
    this.timeline.set([]);
    this.lastTestTimestamp.set('');

    this.publicIp.set('—');
    this.ispName.set('—');
    this.asnLabel.set('—');
    this.locationLabel.set('—');
    this.timezoneLabel.set('—');
  }

  protected clearHistory(): void {
    this.history.set([]);
    localStorage.removeItem(this.storageKey);
  }

  protected downloadJsonReport(): void {
    const report = {
      testedAt: new Date().toISOString(),
      displayTime: this.lastTestTimestamp() || new Date().toLocaleString(),
      browser: this.browserName(),
      deviceType: this.deviceType(),
      networkType: this.networkType(),
      phase: this.phase(),
      publicIp: this.publicIp(),
      ispName: this.ispName(),
      asn: this.asnLabel(),
      location: this.locationLabel(),
      timezone: this.timezoneLabel(),
      pingMs: this.pingMs(),
      jitterMs: this.jitterMs(),
      downloadMbps: this.downloadMbps(),
      uploadMbps: this.uploadMbps(),
      peakDownloadMbps: this.peakDownloadSpeed(),
      averageDownloadMbps: this.avgDownloadSpeed(),
      overallScore: this.overallScore(),
      overallLabel: this.overallLabel(),
      downloadQuality: this.downloadQuality(),
      streamingQuality: this.streamingQuality(),
      callQuality: this.callQuality(),
      gamingQuality: this.gamingQuality(),
      stabilityScore: this.stabilityScore(),
      narrative: this.connectionNarrative(),
      trustNote: this.trustNote(),
      tips: this.smartTips(),
      timeline: this.timeline(),
    };

    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    this.downloadBlob(blob, `speed-test-report-${Date.now()}.json`);
  }

  protected downloadCsvReport(): void {
    const rows: string[] = [];
    rows.push('time_seconds,download_mbps,upload_mbps,ping_ms');

    for (const p of this.timeline()) {
      rows.push([p.t, p.downloadMbps ?? '', p.uploadMbps ?? '', p.pingMs ?? ''].join(','));
    }

    const csv = rows.join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    this.downloadBlob(blob, `speed-test-timeline-${Date.now()}.csv`);
  }

  protected goBack(): void {
    if (window.history.length > 1) {
      this.location.back();
    } else {
      this.router.navigateByUrl('/tools/web-trust');
    }
  }

  private downloadBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  private loadHistory(): void {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as TestHistoryItem[];
      if (Array.isArray(parsed)) this.history.set(parsed.slice(0, 12));
    } catch {
      // ignore corrupt storage
    }
  }

  private saveHistory(): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.history()));
    } catch {
      // ignore storage errors
    }
  }

  private resetForNewRun(): void {
    this.phase.set('idle');
    this.progress.set(0);
    this.statusText.set('Preparing test...');
    this.errorMessage.set('');
    this.pingMs.set(null);
    this.jitterMs.set(null);
    this.downloadMbps.set(null);
    this.uploadMbps.set(null);
    this.liveDownloadRate.set(null);
    this.liveUploadRate.set(null);
    this.responseTimeMs.set(null);
    this.testedBytesDownload.set(0);
    this.testedBytesUpload.set(0);
    this.timeline.set([]);
    this.lastTestTimestamp.set('');
    this.networkType.set(this.detectNetworkType());

    this.publicIp.set('—');
    this.ispName.set('—');
    this.asnLabel.set('—');
    this.locationLabel.set('—');
    this.timezoneLabel.set('—');
  }

  private async fetchNetworkProfile(): Promise<void> {
    try {
      const res = await fetch('https://ipapi.co/json/', {
        method: 'GET',
        cache: 'no-store',
      });

      if (!res.ok) {
        throw new Error(`IP profile lookup failed (${res.status})`);
      }

      const data = await res.json();

      const ip = data?.ip || '—';
      const city = data?.city || '';
      const region = data?.region || '';
      const country = data?.country_name || data?.country || '';
      const org = data?.org || data?.asn_org || '—';
      const asn = data?.asn || '—';
      const timezone = data?.timezone || '—';

      const locationParts = [city, region, country].filter(Boolean);
      const location = locationParts.length
        ? locationParts.join(', ')
        : 'Approximate location unavailable';

      this.publicIp.set(ip);
      this.ispName.set(org);
      this.asnLabel.set(asn);
      this.locationLabel.set(location);
      this.timezoneLabel.set(timezone);
    } catch (err) {
      console.warn('Network profile lookup failed:', err);
      this.publicIp.set('Unavailable');
      this.ispName.set('Unavailable');
      this.asnLabel.set('—');
      this.locationLabel.set('Unavailable');
      this.timezoneLabel.set('—');
    }
  }

  private async verifyTestAssets(): Promise<void> {
    const pingRes = await fetch(`${this.pingTestUrl}?verify=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
    });

    if (!pingRes.ok) {
      throw new Error(`Ping file not reachable (${pingRes.status})`);
    }

    const downloadRes = await fetch(`${this.downloadTestUrl}?verify=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
    });

    if (!downloadRes.ok) {
      throw new Error(`Download test file not reachable (${downloadRes.status})`);
    }
  }

  private async measurePingAndJitter(): Promise<number[]> {
    const samples: number[] = [];
    const attempts = 6;

    for (let i = 0; i < attempts; i++) {
      const url = `${this.pingTestUrl}?ping=${Date.now()}-${i}`;
      const start = performance.now();

      const res = await fetch(url, {
        method: 'GET',
        cache: 'no-store',
      });

      if (!res.ok) {
        throw new Error(`Ping check failed (${res.status})`);
      }

      await res.text();

      const end = performance.now();
      const sample = end - start;

      samples.push(sample);
      this.pushTimelinePoint(null, null, sample);
      this.progress.set(8 + Math.round(((i + 1) / attempts) * 12));
    }

    return samples;
  }

  private async measureDownloadSpeed(): Promise<{ mbps: number; bytes: number }> {
    const minTestDurationMs = 8000;
    const startedAt = performance.now();

    let totalBytes = 0;
    let round = 0;

    while (performance.now() - startedAt < minTestDurationMs) {
      round++;

      const res = await fetch(`${this.downloadTestUrl}?download=${Date.now()}&r=${round}`, {
        method: 'GET',
        cache: 'no-store',
      });

      if (!res.ok || !res.body) {
        throw new Error('Download test file could not be fetched.');
      }

      const reader = res.body.getReader();
      let done = false;

      while (!done) {
        const chunk = await reader.read();
        done = chunk.done;

        if (chunk.value) {
          totalBytes += chunk.value.byteLength;

          const elapsedSeconds = (performance.now() - startedAt) / 1000;
          if (elapsedSeconds > 0) {
            const mbps = (totalBytes * 8) / elapsedSeconds / 1_000_000;
            const rounded = Number(mbps.toFixed(2));
            this.liveDownloadRate.set(rounded);
            this.pushTimelinePoint(rounded, null, this.pingMs());

            const elapsedMs = performance.now() - startedAt;
            const timePct = Math.min(1, elapsedMs / minTestDurationMs);
            this.progress.set(24 + Math.round(timePct * 46));
          }
        }
      }
    }

    const elapsedSeconds = (performance.now() - startedAt) / 1000;
    const finalMbps = (totalBytes * 8) / elapsedSeconds / 1_000_000;

    this.progress.set(70);

    return {
      mbps: Number(finalMbps.toFixed(2)),
      bytes: totalBytes,
    };
  }

  private async measureUploadSpeedSafe(): Promise<number | null> {
    try {
      return await this.measureUploadSpeed();
    } catch (err) {
      console.warn('Upload test skipped or failed:', err);
      this.progress.set(95);
      this.statusText.set(
        'Download, ping, and jitter completed. Upload test is unavailable on this setup.'
      );
      return null;
    }
  }

  private async measureUploadSpeed(): Promise<number> {
    const minUploadDurationMs = 5000;
    const chunkSizeBytes = 2 * 1024 * 1024;
    const startedAt = performance.now();

    let totalUploadedBytes = 0;
    let round = 0;

    while (performance.now() - startedAt < minUploadDurationMs) {
      round++;

      const payload = new Uint8Array(chunkSizeBytes);
      crypto.getRandomValues(payload);

      const res = await fetch(`${this.uploadTestUrl}?upload=${Date.now()}&r=${round}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'Cache-Control': 'no-store',
        },
        body: payload,
      });

      if (!res.ok) {
        throw new Error('Upload endpoint unavailable.');
      }

      totalUploadedBytes += chunkSizeBytes;
      this.testedBytesUpload.set(totalUploadedBytes);

      const elapsedSeconds = (performance.now() - startedAt) / 1000;
      if (elapsedSeconds > 0) {
        const mbps = (totalUploadedBytes * 8) / elapsedSeconds / 1_000_000;
        const rounded = Number(mbps.toFixed(2));
        this.liveUploadRate.set(rounded);
        this.pushTimelinePoint(this.liveDownloadRate(), rounded, this.pingMs());

        const elapsedMs = performance.now() - startedAt;
        const timePct = Math.min(1, elapsedMs / minUploadDurationMs);
        this.progress.set(74 + Math.round(timePct * 20));
      }
    }

    const elapsedSeconds = (performance.now() - startedAt) / 1000;
    const finalMbps = (totalUploadedBytes * 8) / elapsedSeconds / 1_000_000;

    return Number(finalMbps.toFixed(2));
  }

  private pushHistory(): void {
    const item: TestHistoryItem = {
      testedAt: new Date().toLocaleString(),
      testedAtEpoch: Date.now(),
      pingMs: this.round(this.pingMs()),
      jitterMs: this.round(this.jitterMs()),
      downloadMbps: this.round(this.downloadMbps()),
      uploadMbps: this.uploadMbps() == null ? null : this.round(this.uploadMbps()),
      rating: this.downloadQuality(),
      browser: this.browserName(),
      deviceType: this.deviceType(),
      networkType: this.networkType(),
      publicIp: this.publicIp(),
      ispName: this.ispName(),
      locationLabel: this.locationLabel(),
    };

    this.history.update((items) => [item, ...items].slice(0, 12));
    this.saveHistory();
  }

  private pushTimelinePoint(
    downloadMbps: number | null,
    uploadMbps: number | null,
    pingMs: number | null
  ): void {
    this.timeline.update((points) => {
      const next: TimelinePoint[] = [
        ...points,
        {
          t: points.length,
          downloadMbps: downloadMbps == null ? null : Number(downloadMbps.toFixed(2)),
          uploadMbps: uploadMbps == null ? null : Number(uploadMbps.toFixed(2)),
          pingMs: pingMs == null ? null : Number(pingMs.toFixed(2)),
        },
      ];
      return next.slice(-120);
    });
  }

  private startChartLoop(): void {
    const draw = () => {
      this.drawChart();
      this.chartAnimationId = requestAnimationFrame(draw);
    };
    draw();
  }

  private drawChart(): void {
    const canvas = this.chartCanvas?.nativeElement;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(window.devicePixelRatio || 1, 1);

    const width = Math.max(300, Math.floor(rect.width));
    const height = 220;

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.height = `${height}px`;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    const padL = 42;
    const padR = 16;
    const padT = 18;
    const padB = 28;

    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    ctx.strokeStyle = 'rgba(124, 92, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padT + (plotH / 4) * i;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(width - padR, y);
      ctx.stroke();
    }

    const points = this.timeline();
    const maxY = Math.max(
      10,
      ...points.map((p) => p.downloadMbps ?? 0),
      ...points.map((p) => p.uploadMbps ?? 0)
    );

    ctx.fillStyle = '#6b7280';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= 4; i++) {
      const val = ((maxY / 4) * (4 - i)).toFixed(0);
      const y = padT + (plotH / 4) * i;
      ctx.fillText(`${val}`, padL - 8, y);
    }

    if (points.length < 2) {
      ctx.fillStyle = '#8b93a7';
      ctx.textAlign = 'center';
      ctx.fillText('Run the test to see the live speed chart', width / 2, height / 2);
      return;
    }

    const xFor = (index: number) =>
      padL + (index / Math.max(points.length - 1, 1)) * plotW;
    const yFor = (value: number) =>
      padT + plotH - (value / maxY) * plotH;

    ctx.beginPath();
    points.forEach((p, i) => {
      const x = xFor(i);
      const y = yFor(p.downloadMbps ?? 0);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = '#7c5cff';
    ctx.lineWidth = 3;
    ctx.stroke();

    const hasUpload = points.some((p) => (p.uploadMbps ?? 0) > 0);
    if (hasUpload) {
      ctx.beginPath();
      points.forEach((p, i) => {
        const x = xFor(i);
        const y = yFor(p.uploadMbps ?? 0);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = '#22c7d6';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    ctx.fillStyle = '#7c5cff';
    ctx.fillRect(width - 170, 16, 12, 12);
    ctx.fillStyle = '#4b5563';
    ctx.textAlign = 'left';
    ctx.fillText('Download', width - 152, 22);

    if (hasUpload) {
      ctx.fillStyle = '#22c7d6';
      ctx.fillRect(width - 84, 16, 12, 12);
      ctx.fillStyle = '#4b5563';
      ctx.fillText('Upload', width - 66, 22);
    }
  }

  private average(values: number[]): number {
    if (!values.length) return 0;
    return values.reduce((sum, v) => sum + v, 0) / values.length;
  }

  private calculateJitter(values: number[]): number {
    if (values.length < 2) return 0;
    const diffs: number[] = [];
    for (let i = 1; i < values.length; i++) {
      diffs.push(Math.abs(values[i] - values[i - 1]));
    }
    return this.average(diffs);
  }

  private round(v: number | null): number {
    return Number((v ?? 0).toFixed(2));
  }

  private formatDuration(seconds: number): string {
    if (!isFinite(seconds) || seconds <= 0) return '—';
    if (seconds < 60) return `${seconds.toFixed(1)} sec`;
    const mins = Math.floor(seconds / 60);
    const secs = Math.round(seconds % 60);
    return `${mins}m ${secs}s`;
  }

  private getDownloadQuality(speed: number | null): string {
    if (speed == null) return '—';
    if (speed >= 150) return 'Excellent';
    if (speed >= 75) return 'Very good';
    if (speed >= 25) return 'Good';
    if (speed >= 10) return 'Fair';
    if (speed >= 3) return 'Basic';
    return 'Slow';
  }

  private getStreamingQuality(speed: number | null): string {
    if (speed == null) return '—';
    if (speed >= 25) return '4K streaming ready';
    if (speed >= 10) return 'HD streaming ready';
    if (speed >= 5) return 'Standard streaming okay';
    if (speed >= 2.5) return 'Low-quality streaming only';
    return 'Streaming may buffer';
  }

  private getCallQuality(
    ping: number | null,
    jitter: number | null,
    speed: number | null
  ): string {
    if (ping == null || jitter == null || speed == null) return '—';
    if (ping < 40 && jitter < 10 && speed >= 10) return 'Excellent for calls';
    if (ping < 70 && jitter < 20 && speed >= 5) return 'Good for calls';
    if (ping < 120 && jitter < 30 && speed >= 2) return 'Usable for calls';
    return 'Call quality may be unstable';
  }

  private getGamingQuality(ping: number | null, jitter: number | null): string {
    if (ping == null || jitter == null) return '—';
    if (ping < 30 && jitter < 8) return 'Strong for gaming';
    if (ping < 60 && jitter < 15) return 'Playable';
    if (ping < 100 && jitter < 25) return 'Casual play only';
    return 'May lag heavily';
  }

  private getVerdictTone(): QualityTone {
    const d = this.downloadMbps();
    const p = this.pingMs();
    const j = this.jitterMs();

    if (d == null || p == null || j == null) return 'warn';
    if (d >= 50 && p < 50 && j < 15) return 'good';
    if (d >= 10 && p < 100 && j < 30) return 'warn';
    return 'risk';
  }

  private getOverallNarrative(download: number, ping: number, jitter: number): string {
    if (download >= 50 && ping < 50 && jitter < 15) {
      return 'a strong connection for work, streaming, downloads, and most real-time tasks.';
    }
    if (download >= 10 && ping < 100 && jitter < 30) {
      return 'a generally usable connection for browsing, standard streaming, and most normal daily use.';
    }
    return 'a weaker or less stable connection that may struggle with large downloads, higher-quality streaming, or sensitive real-time activities.';
  }

  private makeBadge(label: string, value: string, hint: string): ExperienceBadge {
    const tone: QualityTone =
      /excellent|strong|ready|good/i.test(value)
        ? 'good'
        : /fair|average|usable|casual|borderline/i.test(value)
        ? 'warn'
        : 'risk';

    return { label, value, tone, hint };
  }

  private getBrowsingBadge(): string {
    const d = this.downloadMbps();
    if (d == null) return '—';
    if (d >= 25) return 'Excellent';
    if (d >= 10) return 'Good';
    if (d >= 3) return 'Fair';
    return 'Poor';
  }

  private get4kBadge(): string {
    const d = this.downloadMbps();
    if (d == null) return '—';
    if (d >= 25) return 'Good';
    if (d >= 15) return 'Borderline';
    return 'Not ideal';
  }

  private getRemoteWorkBadge(): string {
    const d = this.downloadMbps();
    const u = this.uploadMbps();
    const p = this.pingMs();
    if (d == null || p == null) return '—';
    if (d >= 25 && (u ?? 0) >= 10 && p < 50) return 'Excellent';
    if (d >= 10 && (u ?? 0) >= 3 && p < 90) return 'Good';
    return 'Fair';
  }

  private getUploadBadge(): string {
    const u = this.uploadMbps();
    if (u == null) return 'Upload not tested';
    if (u >= 20) return 'Good';
    if (u >= 8) return 'Usable';
    return 'Slow';
  }

  private detectBrowser(): string {
    const ua = navigator.userAgent;
    if (ua.includes('Edg/')) return 'Edge';
    if (ua.includes('Chrome/') && !ua.includes('Edg/')) return 'Chrome';
    if (ua.includes('Safari/') && !ua.includes('Chrome/')) return 'Safari';
    if (ua.includes('Firefox/')) return 'Firefox';
    return 'Unknown browser';
  }

  private detectDeviceType(): string {
    const ua = navigator.userAgent.toLowerCase();
    if (/mobile|android|iphone/.test(ua)) return 'Mobile';
    if (/ipad|tablet/.test(ua)) return 'Tablet';
    return 'Desktop';
  }

  private detectNetworkType(): string {
    const nav = navigator as any;
    const connection = nav.connection || nav.mozConnection || nav.webkitConnection;
    if (!connection) return 'Unknown';
    return connection.effectiveType || connection.type || 'Unknown';
  }
}