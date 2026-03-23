import { CommonModule } from "@angular/common";
import { Component, OnDestroy, OnInit } from "@angular/core";
import { RouterLink } from "@angular/router";

type Tone = "ok" | "warn" | "muted" | "accent";

interface FactRow {
  label: string;
  value: string;
  helper?: string;
  tone?: Tone;
}

interface TopResourceRow {
  name: string;
  host: string;
  transferBytes: number;
  encodedBytes: number;
  decodedBytes: number;
  durationMs: number;
  initiatorType: string;
}

@Component({
  selector: "app-data-usage-calculator-page",
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: "./data-usage-calculator.page.html",
  styleUrls: ["./data-usage-calculator.page.scss"],
})
export class DataUsageCalculatorPage implements OnInit, OnDestroy {
  lastUpdated = "";
  loading = true;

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

  navigationTransferBytes = 0;
  resourceTransferBytes = 0;
  totalTransferBytes = 0;
  totalEncodedBytes = 0;
  totalDecodedBytes = 0;
  measuredResourceCount = 0;
  zeroByteResourceCount = 0;
  crossOriginLimited = false;

  topResources: TopResourceRow[] = [];

  private refreshTimer: number | null = null;
  private readonly onlineHandler = () => this.refreshAll();
  private readonly resizeHandler = () => this.readViewport();
  private connectionChangeHandler?: () => void;

  ngOnInit(): void {
    this.refreshAll();

    window.addEventListener("online", this.onlineHandler);
    window.addEventListener("offline", this.onlineHandler);
    window.addEventListener("resize", this.resizeHandler);

    const nav = navigator as Navigator & {
      connection?: EventTarget;
      mozConnection?: EventTarget;
      webkitConnection?: EventTarget;
    };

    const connection =
      nav.connection || nav.mozConnection || nav.webkitConnection;

    if (connection && "addEventListener" in connection) {
      this.connectionChangeHandler = () => this.readNetworkInfo();
      connection.addEventListener("change", this.connectionChangeHandler as EventListener);
    }

    this.refreshTimer = window.setInterval(() => {
      this.readSessionTransfer();
      this.lastUpdated = this.formatTime(new Date());
    }, 5000);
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

    const connection =
      nav.connection || nav.mozConnection || nav.webkitConnection;

    if (connection && this.connectionChangeHandler) {
      connection.removeEventListener("change", this.connectionChangeHandler as EventListener);
    }

    if (this.refreshTimer) {
      window.clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  async refreshAll(): Promise<void> {
    this.loading = true;

    this.readNetworkInfo();
    this.readDeviceInfo();
    this.readViewport();
    await this.readStorageInfo();
    this.readSessionTransfer();

    this.lastUpdated = this.formatTime(new Date());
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

    const connection =
      nav.connection || nav.mozConnection || nav.webkitConnection;

    this.networkSupported = !!connection;

    this.connectionType = connection?.type || "Not available";
    this.effectiveType = connection?.effectiveType || "Not available";
    this.downlinkMbps =
      typeof connection?.downlink === "number" ? connection.downlink : null;
    this.downlinkMaxMbps =
      typeof connection?.downlinkMax === "number" ? connection.downlinkMax : null;
    this.rttMs = typeof connection?.rtt === "number" ? connection.rtt : null;
    this.saveData =
      typeof connection?.saveData === "boolean" ? connection.saveData : null;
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
    this.deviceMemoryGb =
      typeof nav.deviceMemory === "number" ? nav.deviceMemory : null;
    this.maxTouchPoints =
      typeof navigator.maxTouchPoints === "number"
        ? navigator.maxTouchPoints
        : null;

    const { browserName, browserVersion } = this.detectBrowser(navigator.userAgent);
    this.browserName = browserName;
    this.browserVersion = browserVersion;

    this.platformName =
      nav.userAgentData?.platform ||
      navigator.platform ||
      "Unknown";

    const brandText =
      nav.userAgentData?.brands
        ?.map((b) => `${b.brand} ${b.version}`)
        .join(", ") || "";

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
          ? +(usage / quota * 100).toFixed(1)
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

  private readSessionTransfer(): void {
    this.resourceTimingSupported =
      !!window.performance &&
      typeof window.performance.getEntriesByType === "function";

    if (!this.resourceTimingSupported) {
      this.navigationTransferBytes = 0;
      this.resourceTransferBytes = 0;
      this.totalTransferBytes = 0;
      this.totalEncodedBytes = 0;
      this.totalDecodedBytes = 0;
      this.measuredResourceCount = 0;
      this.zeroByteResourceCount = 0;
      this.crossOriginLimited = false;
      this.topResources = [];
      return;
    }

    const resourceEntries = performance
      .getEntriesByType("resource")
      .filter((entry): entry is PerformanceResourceTiming => {
        return "transferSize" in entry;
      });

    const navigationEntry =
      performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;

    this.navigationTransferBytes = navigationEntry?.transferSize || 0;

    let resourceTransfer = 0;
    let encoded = navigationEntry?.encodedBodySize || 0;
    let decoded = navigationEntry?.decodedBodySize || 0;
    let zeroByteCount = 0;
    let crossOriginHidden = false;

    const rows: TopResourceRow[] = resourceEntries
      .map((entry) => {
        const transfer = entry.transferSize || 0;
        const enc = entry.encodedBodySize || 0;
        const dec = entry.decodedBodySize || 0;

        resourceTransfer += transfer;
        encoded += enc;
        decoded += dec;

        if (transfer === 0) {
          zeroByteCount += 1;
          if (this.isCrossOrigin(entry.name)) {
            crossOriginHidden = true;
          }
        }

        return {
          name: this.trimUrl(entry.name),
          host: this.extractHost(entry.name),
          transferBytes: transfer,
          encodedBytes: enc,
          decodedBytes: dec,
          durationMs: Math.round(entry.duration),
          initiatorType: entry.initiatorType || "resource",
        };
      })
      .sort((a, b) => {
        const aScore = Math.max(a.transferBytes, a.encodedBytes, a.decodedBytes);
        const bScore = Math.max(b.transferBytes, b.encodedBytes, b.decodedBytes);
        return bScore - aScore;
      })
      .slice(0, 8);

    this.resourceTransferBytes = resourceTransfer;
    this.totalTransferBytes = this.navigationTransferBytes + this.resourceTransferBytes;
    this.totalEncodedBytes = encoded;
    this.totalDecodedBytes = decoded;
    this.measuredResourceCount = resourceEntries.length;
    this.zeroByteResourceCount = zeroByteCount;
    this.crossOriginLimited = crossOriginHidden;
    this.topResources = rows;
  }

  get heroMetrics(): FactRow[] {
    return [
      {
        label: "Connection",
        value: this.online ? "Online" : "Offline",
        helper: this.networkSupported ? this.effectiveType : "Basic status only",
        tone: this.online ? "ok" : "warn",
      },
      {
        label: "Estimated downlink",
        value: this.downlinkMbps != null ? `${this.downlinkMbps} Mbps` : "Not available",
        helper: "Browser-reported connection estimate",
        tone: "accent",
      },
      {
        label: "Measured session transfer",
        value: this.formatBytes(this.totalTransferBytes),
        helper: `${this.measuredResourceCount} resource entries`,
        tone: "accent",
      },
      {
        label: "Site storage used",
        value: this.formatBytes(this.storageUsageBytes),
        helper:
          this.storageUsagePercent != null
            ? `${this.storageUsagePercent}% of origin quota`
            : "Storage estimate unavailable",
        tone: "muted",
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
        helper: "wifi / cellular / ethernet where supported",
      },
      {
        label: "Effective network",
        value: this.effectiveType,
        helper: "slow-2g / 2g / 3g / 4g where supported",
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
        value: this.lastUpdated || "—",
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
        label: "User agent hints",
        value: this.uaHintsSupported ? "Available" : "Not available",
      },
      {
        label: "CPU logical cores",
        value:
          this.hardwareConcurrency != null
            ? `${this.hardwareConcurrency}`
            : "Not available",
      },
      {
        label: "Approx. device memory",
        value:
          this.deviceMemoryGb != null ? `${this.deviceMemoryGb} GB` : "Not available",
      },
      {
        label: "Touch points",
        value:
          this.maxTouchPoints != null ? `${this.maxTouchPoints}` : "Not available",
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
        label: "Available quota",
        value: this.formatBytes(this.storageQuotaBytes),
      },
      {
        label: "Usage percent",
        value:
          this.storageUsagePercent != null ? `${this.storageUsagePercent}%` : "Not available",
      },
    ];
  }

  get sessionRows(): FactRow[] {
    return [
      {
        label: "Navigation transfer",
        value: this.formatBytes(this.navigationTransferBytes),
      },
      {
        label: "Resource transfer",
        value: this.formatBytes(this.resourceTransferBytes),
      },
      {
        label: "Total measured transfer",
        value: this.formatBytes(this.totalTransferBytes),
        tone: "accent",
      },
      {
        label: "Encoded body total",
        value: this.formatBytes(this.totalEncodedBytes),
      },
      {
        label: "Decoded body total",
        value: this.formatBytes(this.totalDecodedBytes),
      },
      {
        label: "Measured resources",
        value: `${this.measuredResourceCount}`,
      },
      {
        label: "Zero-byte entries",
        value: `${this.zeroByteResourceCount}`,
        helper: "Common for cached or restricted cross-origin resources",
      },
      {
        label: "Cross-origin detail limits",
        value: this.crossOriginLimited ? "Present" : "Not detected",
        tone: this.crossOriginLimited ? "warn" : "ok",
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

  get sessionBars(): Array<{ label: string; value: number; width: number }> {
    const items = [
      { label: "Navigation", value: this.navigationTransferBytes },
      { label: "Resources", value: this.resourceTransferBytes },
      { label: "Encoded", value: this.totalEncodedBytes },
      { label: "Decoded", value: this.totalDecodedBytes },
    ];

    const max = Math.max(...items.map((x) => x.value), 1);

    return items.map((item) => ({
      ...item,
      width: Math.max(6, Math.round((item.value / max) * 100)),
    }));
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

  trackByResource(_: number, row: TopResourceRow): string {
    return `${row.host}-${row.name}-${row.initiatorType}`;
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
      return path.length > 76 ? `${path.slice(0, 73)}...` : path || "/";
    } catch {
      return url.length > 76 ? `${url.slice(0, 73)}...` : url;
    }
  }

  private extractHost(url: string): string {
    try {
      return new URL(url).hostname;
    } catch {
      return "unknown";
    }
  }

  private isCrossOrigin(url: string): boolean {
    try {
      return new URL(url, window.location.href).origin !== window.location.origin;
    } catch {
      return false;
    }
  }

  private formatTime(date: Date): string {
    return new Intl.DateTimeFormat(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).format(date);
  }
}