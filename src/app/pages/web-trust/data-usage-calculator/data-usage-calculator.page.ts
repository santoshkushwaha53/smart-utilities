import { ResultShareComponent } from "../../../shared/result-share/result-share.component";
import { CommonModule } from "@angular/common";
import { Component, OnDestroy, OnInit } from "@angular/core";
import { RouterLink } from "@angular/router";

type Tone = "ok" | "warn" | "accent" | "muted";

interface FactRow {
  label: string;
  value: string;
  helper?: string;
  tone?: Tone;
}

interface SessionSample {
  at: number;
  totalBytes: number;
  deltaBytes: number;
  encodedBytes: number;
  decodedBytes: number;
}

interface HostBreakdownRow {
  host: string;
  requestCount: number;
  transferBytes: number;
  encodedBytes: number;
  decodedBytes: number;
  maxDurationMs: number;
  thirdParty: boolean;
}

interface ResourceRow {
  name: string;
  host: string;
  initiatorType: string;
  transferBytes: number;
  encodedBytes: number;
  decodedBytes: number;
  durationMs: number;
  thirdParty: boolean;
}

interface InsightRow {
  title: string;
  value: string;
  detail: string;
  tone: Tone;
}

@Component({
  selector: "app-data-usage-calculator-page",
  standalone: true,
  imports: [CommonModule, RouterLink, ResultShareComponent],
  templateUrl: "./data-usage-calculator.page.html",
  styleUrls: ["./data-usage-calculator.page.scss"],
})
export class DataUsageCalculatorPage implements OnInit, OnDestroy {
  loading = true;
  lastUpdated = "—";

  networkSupported = false;
  storageSupported = false;
  uaHintsSupported = false;
  resourceTimingSupported = false;

  online = navigator.onLine;
  connectionType = "Not available";
  effectiveType = "Not available";
  downlinkMbps: number | null = null;
  downlinkMaxMbps: number | null = null;
  rttMs: number | null = null;
  saveData: boolean | null = null;

  browserName = "Unknown";
  browserVersion = "";
  platformName = "Unknown";
  userAgentLabel = "Unavailable";
  language = navigator.language || "Unavailable";
  languages = navigator.languages?.join(", ") || navigator.language || "Unavailable";
  hardwareConcurrency: number | null = null;
  deviceMemoryGb: number | null = null;
  maxTouchPoints: number | null = null;
  cookieEnabled = navigator.cookieEnabled;
  timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Unavailable";
  screenLabel = "Unavailable";
  viewportLabel = "Unavailable";

  storageUsageBytes: number | null = null;
  storageQuotaBytes: number | null = null;
  storageUsagePercent: number | null = null;
  storageDetails: Array<{ key: string; value: number }> = [];

  routeSessionStartedAt = Date.now();
  routeSessionPerfStart = 0;

  totalTransferBytes = 0;
  totalEncodedBytes = 0;
  totalDecodedBytes = 0;
  measuredResourceCount = 0;
  distinctHostCount = 0;
  thirdPartyHostCount = 0;
  zeroByteResourceCount = 0;
  crossOriginLimited = false;

  sessionSamples: SessionSample[] = [];
  topHosts: HostBreakdownRow[] = [];
  topResources: ResourceRow[] = [];

  private readonly maxSamples = 36;
  private sampleTimer: number | null = null;

  private readonly onlineHandler = () => this.refreshAll();
  private readonly resizeHandler = () => this.readViewport();
  private connectionChangeHandler?: () => void;

  ngOnInit(): void {
    // count everything since the site was opened, including this page's own files
    this.routeSessionStartedAt = Date.now() - (typeof performance !== "undefined" ? performance.now() : 0);
    this.routeSessionPerfStart = 0;

    this.refreshAll();

    window.addEventListener("online", this.onlineHandler);
    window.addEventListener("offline", this.onlineHandler);
    window.addEventListener("resize", this.resizeHandler);

    const nav = navigator as Navigator & {
      connection?: EventTarget;
      mozConnection?: EventTarget;
      webkitConnection?: EventTarget;
    };

    const connection = nav.connection || nav.mozConnection || nav.webkitConnection;
    if (connection && "addEventListener" in connection) {
      this.connectionChangeHandler = () => this.readNetworkInfo();
      connection.addEventListener("change", this.connectionChangeHandler as EventListener);
    }

    this.sampleTimer = window.setInterval(() => {
      this.readSessionData();
      this.lastUpdated = this.formatClock(new Date());
    }, 2500);
  }

  ngOnDestroy(): void {
    window.removeEventListener("online", this.onlineHandler);
    window.removeEventListener("offline", this.onlineHandler);
    window.removeEventListener("resize", this.resizeHandler);

    const nav = navigator as Navigator & {
      connection?: EventTarget;
      mozConnection?: EventTarget;
      webkitConnection?: EventTarget;
    };

    const connection = nav.connection || nav.mozConnection || nav.webkitConnection;
    if (connection && this.connectionChangeHandler) {
      connection.removeEventListener("change", this.connectionChangeHandler as EventListener);
    }

    if (this.sampleTimer) {
      window.clearInterval(this.sampleTimer);
      this.sampleTimer = null;
    }
  }

  async refreshAll(): Promise<void> {
    this.loading = true;

    this.readNetworkInfo();
    this.readDeviceInfo();
    this.readViewport();
    await this.readStorageInfo();
    this.readSessionData();

    this.lastUpdated = this.formatClock(new Date());
    this.loading = false;
  }

  private readNetworkInfo(): void {
    this.online = navigator.onLine;

    const nav = navigator as Navigator & {
      connection?: {
        type?: string;
        effectiveType?: string;
        downlink?: number;
        downlinkMax?: number;
        rtt?: number;
        saveData?: boolean;
      };
      mozConnection?: {
        type?: string;
        effectiveType?: string;
        downlink?: number;
        downlinkMax?: number;
        rtt?: number;
        saveData?: boolean;
      };
      webkitConnection?: {
        type?: string;
        effectiveType?: string;
        downlink?: number;
        downlinkMax?: number;
        rtt?: number;
        saveData?: boolean;
      };
    };

    const connection = nav.connection || nav.mozConnection || nav.webkitConnection;

    this.networkSupported = !!connection;
    this.connectionType = connection?.type || "Not available";
    this.effectiveType = connection?.effectiveType || "Not available";
    this.downlinkMbps = typeof connection?.downlink === "number" ? connection.downlink : null;
    this.downlinkMaxMbps =
      typeof connection?.downlinkMax === "number" ? connection.downlinkMax : null;
    this.rttMs = typeof connection?.rtt === "number" ? connection.rtt : null;
    this.saveData = typeof connection?.saveData === "boolean" ? connection.saveData : null;
  }

  private readDeviceInfo(): void {
    const nav = navigator as Navigator & {
      userAgentData?: {
        brands?: Array<{ brand: string; version: string }>;
        platform?: string;
      };
      deviceMemory?: number;
    };

    this.uaHintsSupported = !!nav.userAgentData;
    this.userAgentLabel = navigator.userAgent || "Unavailable";
    this.hardwareConcurrency =
      typeof navigator.hardwareConcurrency === "number"
        ? navigator.hardwareConcurrency
        : null;
    this.deviceMemoryGb = typeof nav.deviceMemory === "number" ? nav.deviceMemory : null;
    this.maxTouchPoints =
      typeof navigator.maxTouchPoints === "number" ? navigator.maxTouchPoints : null;

    const browser = this.detectBrowser(navigator.userAgent);
    this.browserName = browser.browserName;
    this.browserVersion = browser.browserVersion;

    this.platformName = nav.userAgentData?.platform || navigator.platform || "Unknown";

    const brandText =
      nav.userAgentData?.brands?.map((b) => `${b.brand} ${b.version}`).join(", ") || "";
    if (brandText) {
      this.userAgentLabel = brandText;
    }

    this.screenLabel = `${window.screen.width} × ${window.screen.height}`;
  }

  private readViewport(): void {
    this.viewportLabel = `${window.innerWidth} × ${window.innerHeight}`;
  }

  private async readStorageInfo(): Promise<void> {
    this.storageSupported =
      !!navigator.storage && typeof navigator.storage.estimate === "function";

    if (!this.storageSupported) {
      this.storageUsageBytes = null;
      this.storageQuotaBytes = null;
      this.storageUsagePercent = null;
      this.storageDetails = [];
      return;
    }

    try {
      const estimate = await navigator.storage.estimate();
      const usage = typeof estimate.usage === "number" ? estimate.usage : null;
      const quota = typeof estimate.quota === "number" ? estimate.quota : null;

      this.storageUsageBytes = usage;
      this.storageQuotaBytes = quota;
      this.storageUsagePercent =
        usage != null && quota != null && quota > 0
          ? +((usage / quota) * 100).toFixed(1)
          : null;

      const details = (estimate as { usageDetails?: Record<string, number> }).usageDetails;
      this.storageDetails = details
        ? Object.entries(details)
            .filter(([, value]) => typeof value === "number")
            .map(([key, value]) => ({ key, value }))
            .sort((a, b) => b.value - a.value)
        : [];
    } catch {
      this.storageUsageBytes = null;
      this.storageQuotaBytes = null;
      this.storageUsagePercent = null;
      this.storageDetails = [];
    }
  }

  private readSessionData(): void {
    this.resourceTimingSupported =
      typeof performance !== "undefined" &&
      typeof performance.getEntriesByType === "function";

    if (!this.resourceTimingSupported) {
      this.totalTransferBytes = 0;
      this.totalEncodedBytes = 0;
      this.totalDecodedBytes = 0;
      this.measuredResourceCount = 0;
      this.distinctHostCount = 0;
      this.thirdPartyHostCount = 0;
      this.zeroByteResourceCount = 0;
      this.crossOriginLimited = false;
      this.topHosts = [];
      this.topResources = [];
      return;
    }

    const entries = performance
      .getEntriesByType("resource")
      .filter((entry): entry is PerformanceResourceTiming => {
        return "transferSize" in entry && entry.startTime >= this.routeSessionPerfStart;
      });

    const hostMap = new Map<string, HostBreakdownRow>();

    let totalTransfer = 0;
    let totalEncoded = 0;
    let totalDecoded = 0;
    let zeroBytes = 0;
    let crossOriginLimited = false;

    const resources: ResourceRow[] = entries.map((entry) => {
      const host = this.extractHost(entry.name);
      const transfer = entry.transferSize || 0;
      const encoded = entry.encodedBodySize || 0;
      const decoded = entry.decodedBodySize || 0;
      const duration = Math.round(entry.duration);
      const thirdParty = this.isThirdParty(entry.name);

      totalTransfer += transfer;
      totalEncoded += encoded;
      totalDecoded += decoded;

      if (transfer === 0) {
        zeroBytes += 1;
        if (thirdParty) {
          crossOriginLimited = true;
        }
      }

      const existing = hostMap.get(host) || {
        host,
        requestCount: 0,
        transferBytes: 0,
        encodedBytes: 0,
        decodedBytes: 0,
        maxDurationMs: 0,
        thirdParty,
      };

      existing.requestCount += 1;
      existing.transferBytes += transfer;
      existing.encodedBytes += encoded;
      existing.decodedBytes += decoded;
      existing.maxDurationMs = Math.max(existing.maxDurationMs, duration);
      existing.thirdParty = existing.thirdParty || thirdParty;
      hostMap.set(host, existing);

      return {
        name: this.trimUrl(entry.name),
        host,
        initiatorType: entry.initiatorType || "resource",
        transferBytes: transfer,
        encodedBytes: encoded,
        decodedBytes: decoded,
        durationMs: duration,
        thirdParty,
      };
    });

    this.totalTransferBytes = totalTransfer;
    this.totalEncodedBytes = totalEncoded;
    this.totalDecodedBytes = totalDecoded;
    this.measuredResourceCount = entries.length;
    this.distinctHostCount = hostMap.size;
    this.thirdPartyHostCount = Array.from(hostMap.values()).filter((x) => x.thirdParty).length;
    this.zeroByteResourceCount = zeroBytes;
    this.crossOriginLimited = crossOriginLimited;

    this.topHosts = Array.from(hostMap.values())
      .sort((a, b) => {
        const scoreA = Math.max(a.transferBytes, a.encodedBytes, a.decodedBytes);
        const scoreB = Math.max(b.transferBytes, b.encodedBytes, b.decodedBytes);
        return scoreB - scoreA;
      })
      .slice(0, 8);

    this.topResources = resources
      .sort((a, b) => {
        const scoreA = Math.max(a.transferBytes, a.encodedBytes, a.decodedBytes);
        const scoreB = Math.max(b.transferBytes, b.encodedBytes, b.decodedBytes);
        return scoreB - scoreA;
      })
      .slice(0, 10);

    const previous = this.sessionSamples.length
      ? this.sessionSamples[this.sessionSamples.length - 1].totalBytes
      : 0;

    const delta = Math.max(0, totalTransfer - previous);

    this.sessionSamples = [
      ...this.sessionSamples,
      {
        at: Date.now(),
        totalBytes: totalTransfer,
        deltaBytes: delta,
        encodedBytes: totalEncoded,
        decodedBytes: totalDecoded,
      },
    ].slice(-this.maxSamples);
  }

  get shareLines() {
    return [
      { label: "Data used since you opened the site", value: this.formatBytes(this.totalTransferBytes) },
      { label: "Requests", value: this.measuredResourceCount },
      { label: "Sources", value: this.distinctHostCount },
      ...(this.downlinkMbps != null ? [{ label: "Speed estimate", value: `${this.downlinkMbps} Mbps` }] : []),
    ];
  }

  get heroRows(): FactRow[] {
    return [
      {
        label: "Connection",
        value: this.online ? "Online" : "Offline",
        helper: this.networkSupported ? this.effectiveType : "Basic online status only",
        tone: this.online ? "ok" : "warn",
      },
      {
        label: "Downlink estimate",
        value: this.downlinkMbps != null ? `${this.downlinkMbps} Mbps` : "Not available",
        helper: "Browser-reported estimate",
        tone: "accent",
      },
      {
        label: "Route session transfer",
        value: this.formatBytes(this.totalTransferBytes),
        helper: `${this.measuredResourceCount} measured requests`,
        tone: "accent",
      },
      {
        label: "Distinct hosts",
        value: `${this.distinctHostCount}`,
        helper: `${this.thirdPartyHostCount} third-party`,
      },
    ];
  }

  get networkRows(): FactRow[] {
    return [
      {
        label: "Online status",
        value: this.online ? "Online" : "Offline",
        tone: this.online ? "ok" : "warn",
      },
      {
        label: "Connection type",
        value: this.connectionType,
      },
      {
        label: "Effective network",
        value: this.effectiveType,
      },
      {
        label: "Downlink estimate",
        value: this.downlinkMbps != null ? `${this.downlinkMbps} Mbps` : "Not available",
      },
      {
        label: "Downlink max",
        value: this.downlinkMaxMbps != null ? `${this.downlinkMaxMbps} Mbps` : "Not available",
      },
      {
        label: "Round-trip time",
        value: this.rttMs != null ? `${this.rttMs} ms` : "Not available",
      },
      {
        label: "Data saver",
        value:
          this.saveData == null ? "Not available" : this.saveData ? "Enabled" : "Disabled",
      },
      {
        label: "Last refreshed",
        value: this.lastUpdated,
      },
    ];
  }

  get deviceRows(): FactRow[] {
    return [
      {
        label: "Browser",
        value: [this.browserName, this.browserVersion].filter(Boolean).join(" "),
      },
      {
        label: "Platform",
        value: this.platformName,
      },
      {
        label: "CPU logical cores",
        value:
          this.hardwareConcurrency != null ? `${this.hardwareConcurrency}` : "Not available",
      },
      {
        label: "Approx. device memory",
        value: this.deviceMemoryGb != null ? `${this.deviceMemoryGb} GB` : "Not available",
      },
      {
        label: "Touch points",
        value: this.maxTouchPoints != null ? `${this.maxTouchPoints}` : "Not available",
      },
      {
        label: "Cookies",
        value: this.cookieEnabled ? "Enabled" : "Disabled",
      },
      {
        label: "Screen",
        value: this.screenLabel,
      },
      {
        label: "Viewport",
        value: this.viewportLabel,
      },
      {
        label: "Language",
        value: this.language,
      },
      {
        label: "Languages",
        value: this.languages,
      },
      {
        label: "Time zone",
        value: this.timeZone,
      },
    ];
  }

  get storageRows(): FactRow[] {
    return [
      {
        label: "Storage estimate API",
        value: this.storageSupported ? "Available" : "Not available",
        tone: this.storageSupported ? "ok" : "warn",
      },
      {
        label: "Used by this site origin",
        value: this.formatBytes(this.storageUsageBytes),
      },
      {
        label: "Quota",
        value: this.formatBytes(this.storageQuotaBytes),
      },
      {
        label: "Usage percent",
        value:
          this.storageUsagePercent != null ? `${this.storageUsagePercent}%` : "Not available",
      },
    ];
  }

  get supportRows(): FactRow[] {
    return [
      {
        label: "Network Information API",
        value: this.networkSupported ? "Supported" : "Not supported",
        tone: this.networkSupported ? "ok" : "warn",
      },
      {
        label: "Storage Estimate API",
        value: this.storageSupported ? "Supported" : "Not supported",
        tone: this.storageSupported ? "ok" : "warn",
      },
      {
        label: "Resource Timing API",
        value: this.resourceTimingSupported ? "Supported" : "Not supported",
        tone: this.resourceTimingSupported ? "ok" : "warn",
      },
      {
        label: "User-Agent Client Hints",
        value: this.uaHintsSupported ? "Supported" : "Not supported",
        tone: this.uaHintsSupported ? "ok" : "warn",
      },
    ];
  }

  get sessionRows(): FactRow[] {
    return [
      {
        label: "Route session age",
        value: this.sessionAgeLabel,
      },
      {
        label: "Measured transfer",
        value: this.formatBytes(this.totalTransferBytes),
        tone: "accent",
      },
      {
        label: "Encoded payload",
        value: this.formatBytes(this.totalEncodedBytes),
      },
      {
        label: "Decoded payload",
        value: this.formatBytes(this.totalDecodedBytes),
      },
      {
        label: "Measured requests",
        value: `${this.measuredResourceCount}`,
      },
      {
        label: "Distinct hosts",
        value: `${this.distinctHostCount}`,
      },
      {
        label: "Zero-byte entries",
        value: `${this.zeroByteResourceCount}`,
        helper: "Often cached or cross-origin limited",
      },
      {
        label: "Cross-origin byte limits",
        value: this.crossOriginLimited ? "Present" : "Not detected",
        tone: this.crossOriginLimited ? "warn" : "ok",
      },
    ];
  }

  get insights(): InsightRow[] {
    const rows: InsightRow[] = [];

    const topHost = this.topHosts[0];
    const hostShare =
      topHost && this.totalTransferBytes > 0
        ? +((topHost.transferBytes / this.totalTransferBytes) * 100).toFixed(1)
        : 0;

    if (topHost) {
      rows.push({
        title: "Top transfer source",
        value: topHost.host,
        detail: `${hostShare}% of measured transfer in this route session came from this host.`,
        tone: hostShare >= 50 ? "warn" : "accent",
      });
    }

    if (this.saveData === true) {
      rows.push({
        title: "Data saver detected",
        value: "Enabled",
        detail:
          "The browser reports a reduced-data preference, which may lower media quality or defer heavier transfers.",
        tone: "ok",
      });
    }

    if (this.effectiveType === "2g" || this.effectiveType === "slow-2g" || this.effectiveType === "3g") {
      rows.push({
        title: "Connection quality",
        value: this.effectiveType.toUpperCase(),
        detail:
          "Heavier third-party assets and large decoded payloads may feel slower on this connection.",
        tone: "warn",
      });
    }

    if (
      this.totalTransferBytes > 0 &&
      this.totalDecodedBytes > this.totalTransferBytes * 2.5
    ) {
      rows.push({
        title: "Decoded payload expansion",
        value: "High",
        detail:
          "The browser is expanding compressed resources into a much larger decoded footprint, which can increase memory pressure.",
        tone: "warn",
      });
    }

    if (this.distinctHostCount >= 6) {
      rows.push({
        title: "Host spread",
        value: `${this.distinctHostCount} hosts`,
        detail:
          "More hosts usually mean more DNS/TLS/network setup overhead during a session.",
        tone: "warn",
      });
    }

    if (!rows.length) {
      rows.push({
        title: "Session insight",
        value: "Collecting data",
        detail:
          "Open the page, refresh data, or trigger more site activity to see stronger real-session patterns.",
        tone: "muted",
      });
    }

    return rows.slice(0, 4);
  }

  get hostRowsForView(): Array<
    HostBreakdownRow & { sharePercent: number; width: number; label: string }
  > {
    const max = Math.max(
      1,
      ...this.topHosts.map((x) => Math.max(x.transferBytes, x.encodedBytes, x.decodedBytes))
    );

    return this.topHosts.map((row) => {
      const score = Math.max(row.transferBytes, row.encodedBytes, row.decodedBytes);
      const sharePercent =
        this.totalTransferBytes > 0
          ? +((row.transferBytes / this.totalTransferBytes) * 100).toFixed(1)
          : 0;

      return {
        ...row,
        sharePercent,
        width: Math.max(6, Math.round((score / max) * 100)),
        label: row.thirdParty ? "Third-party" : "Same origin",
      };
    });
  }

  get chartPoints(): string {
    const values = this.sessionSamples.map((x) => x.deltaBytes);
    if (!values.length) return "";

    const max = Math.max(...values, 1);
    return values
      .map((value, index) => {
        const x = values.length === 1 ? 0 : (index / (values.length - 1)) * 100;
        const y = 44 - (value / max) * 40;
        return `${x.toFixed(2)},${y.toFixed(2)}`;
      })
      .join(" ");
  }

  get chartAreaPoints(): string {
    if (!this.chartPoints) return "";
    return `0,44 ${this.chartPoints} 100,44`;
  }

  get latestBurstLabel(): string {
    if (!this.sessionSamples.length) return "0 B";
    return this.formatBytes(this.sessionSamples[this.sessionSamples.length - 1].deltaBytes);
  }

  get peakBurstLabel(): string {
    if (!this.sessionSamples.length) return "0 B";
    const max = Math.max(...this.sessionSamples.map((x) => x.deltaBytes), 0);
    return this.formatBytes(max);
  }

  get avgBurstLabel(): string {
    if (!this.sessionSamples.length) return "0 B";
    const total = this.sessionSamples.reduce((sum, x) => sum + x.deltaBytes, 0);
    return this.formatBytes(total / this.sessionSamples.length);
  }

  get sessionAgeLabel(): string {
    const seconds = Math.max(1, Math.floor((Date.now() - this.routeSessionStartedAt) / 1000));
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    const remSeconds = seconds % 60;
    if (minutes < 60) return `${minutes}m ${remSeconds}s`;
    const hours = Math.floor(minutes / 60);
    const remMinutes = minutes % 60;
    return `${hours}h ${remMinutes}m`;
  }

  toneClass(tone?: Tone): string {
    switch (tone) {
      case "ok":
        return "tone-ok";
      case "warn":
        return "tone-warn";
      case "accent":
        return "tone-accent";
      default:
        return "tone-muted";
    }
  }

  trackByLabel(_: number, row: FactRow): string {
    return row.label;
  }

  trackByHost(_: number, row: HostBreakdownRow): string {
    return row.host;
  }

  trackByResource(_: number, row: ResourceRow): string {
    return `${row.host}-${row.name}-${row.initiatorType}`;
  }

  trackByInsight(_: number, row: InsightRow): string {
    return `${row.title}-${row.value}`;
  }

  formatBytes(value: number | null | undefined): string {
    if (value == null || Number.isNaN(value)) return "Not available";
    if (value === 0) return "0 B";

    const units = ["B", "KB", "MB", "GB", "TB"];
    let size = value;
    let unitIndex = 0;

    while (size >= 1024 && unitIndex < units.length - 1) {
      size /= 1024;
      unitIndex += 1;
    }

    const digits = size >= 100 ? 0 : size >= 10 ? 1 : 2;
    return `${size.toFixed(digits)} ${units[unitIndex]}`;
  }

  formatDuration(ms: number): string {
    if (!ms) return "0 ms";
    if (ms < 1000) return `${ms} ms`;
    return `${(ms / 1000).toFixed(2)} s`;
  }

  private detectBrowser(ua: string): { browserName: string; browserVersion: string } {
    const rules = [
      { key: "Edg/", name: "Edge" },
      { key: "OPR/", name: "Opera" },
      { key: "Chrome/", name: "Chrome" },
      { key: "Firefox/", name: "Firefox" },
      { key: "Version/", name: "Safari" },
    ];

    for (const rule of rules) {
      const idx = ua.indexOf(rule.key);
      if (idx >= 0) {
        const version = ua.slice(idx + rule.key.length).split(/[ ;)/]/)[0];
        return { browserName: rule.name, browserVersion: version };
      }
    }

    return { browserName: "Unknown", browserVersion: "" };
  }

  private trimUrl(url: string): string {
    try {
      const parsed = new URL(url);
      const path = `${parsed.pathname}${parsed.search}`;
      return path.length > 90 ? `${path.slice(0, 87)}...` : path || "/";
    } catch {
      return url.length > 90 ? `${url.slice(0, 87)}...` : url;
    }
  }

  private extractHost(url: string): string {
    try {
      return new URL(url).hostname;
    } catch {
      return "unknown";
    }
  }

  private isThirdParty(url: string): boolean {
    try {
      const parsed = new URL(url, window.location.href);
      return parsed.origin !== window.location.origin;
    } catch {
      return false;
    }
  }

  private formatClock(date: Date): string {
    return new Intl.DateTimeFormat(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).format(date);
  }
}