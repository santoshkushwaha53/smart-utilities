import { CommonModule } from "@angular/common";
import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from "@angular/core";
import { RouterModule } from "@angular/router";

type Tone = "good" | "warn" | "danger" | "neutral";
type PermissionViewState = "granted" | "prompt" | "denied" | "unsupported" | "error";
type RiskLevel = "low" | "medium" | "high";

interface MetricRow {
  label: string;
  value: string;
  hint?: string;
  tone?: Tone;
}

interface PermissionRow {
  key: string;
  label: string;
  state: PermissionViewState;
  notes?: string;
}

interface SecurityIssue {
  level: RiskLevel;
  title: string;
  detail: string;
}

interface SuspiciousFileHit {
  name: string;
  path: string;
  extension: string;
  sizeText: string;
  risk: RiskLevel;
  reasons: string[];
}

interface FileScanEntry {
  file: File;
  path: string;
}

interface FaqItem {
  q: string;
  a: string;
}

interface ExposureBar {
  label: string;
  value: number;
  tone: Tone;
  detail: string;
}

@Component({
  standalone: true,
  selector: "app-device-security-check-page",
  imports: [CommonModule, RouterModule],
  templateUrl: "./device-security-check.page.html",
  styleUrls: ["./device-security-check.page.scss"],
})
export class DeviceSecurityCheckPage implements OnInit, OnDestroy {
  @ViewChild("fileInput") fileInput?: ElementRef<HTMLInputElement>;
  @ViewChild("folderInput") folderInput?: ElementRef<HTMLInputElement>;

  loading = false;
  scannedAt = "";

  securityScore = 100;
  scoreLabel = "Low risk";
  scoreTone: Tone = "good";
  summaryText =
    "This page checks real browser-visible security signals and suspicious files you choose locally.";

  browserInfo: MetricRow[] = [];
  systemInfo: MetricRow[] = [];
  storageInfo: MetricRow[] = [];
  supportRows: MetricRow[] = [];
  permissionRows: PermissionRow[] = [];
  issues: SecurityIssue[] = [];
  suspiciousFiles: SuspiciousFileHit[] = [];

  storageUsagePct: number | null = null;

  fileSummary = {
    totalFiles: 0,
    riskyFiles: 0,
    highRiskFiles: 0,
    totalBytes: 0,
    source: "No files selected",
  };

  readonly faqItems: FaqItem[] = [
    {
      q: "Can this page scan my full device for malware?",
      a: "No. A normal website cannot silently inspect all installed apps, processes, extensions, or system files. It checks browser-visible security signals and files or folders you explicitly choose.",
    },
    {
      q: "Is the data real or simulated?",
      a: "The values shown here come from live browser APIs and your selected files only. Unsupported browser features are shown as unavailable instead of using fake values.",
    },
    {
      q: "Why are some checks unavailable on iPhone or some browsers?",
      a: "Browser support differs by platform. Some APIs such as storage details, memory hints, connection info, or permission states are limited or hidden by certain browsers.",
    },
    {
      q: "What should I do if suspicious files are found?",
      a: "Do not open them. Delete, quarantine, or verify them using your operating system antivirus or trusted endpoint protection tool.",
    },
  ];

  readonly permissionSpecs = [
    { key: "camera", label: "Camera" },
    { key: "microphone", label: "Microphone" },
    { key: "geolocation", label: "Location" },
    { key: "notifications", label: "Notifications" },
    { key: "clipboard-read", label: "Clipboard Read" },
    { key: "clipboard-write", label: "Clipboard Write" },
  ] as const;

  ngOnInit(): void {
    this.injectFaqSchema();
    void this.runFullScan();
  }

  ngOnDestroy(): void {
    const old = document.getElementById("suai-device-security-faq-schema");
    old?.remove();
  }

  get scoreAngle(): string {
    return `${Math.round((this.securityScore / 100) * 360)}deg`;
  }

  get scoreInverse(): number {
    return Math.max(0, 100 - this.securityScore);
  }

  get grantedCount(): number {
    return this.permissionRows.filter((p) => p.state === "granted").length;
  }

  get deniedCount(): number {
    return this.permissionRows.filter((p) => p.state === "denied").length;
  }

  get promptCount(): number {
    return this.permissionRows.filter((p) => p.state === "prompt").length;
  }

  get unsupportedCount(): number {
    return this.permissionRows.filter((p) => p.state === "unsupported").length;
  }

  get issueHighCount(): number {
    return this.issues.filter((i) => i.level === "high").length;
  }

  get issueMediumCount(): number {
    return this.issues.filter((i) => i.level === "medium").length;
  }

  get issueLowCount(): number {
    return this.issues.filter((i) => i.level === "low").length;
  }

  get issueDonutBackground(): string {
    const h = this.issueHighCount;
    const m = this.issueMediumCount;
    const l = this.issueLowCount || 1;
    const total = Math.max(1, h + m + l);

    const highEnd = (h / total) * 360;
    const mediumEnd = highEnd + (m / total) * 360;

    return `conic-gradient(
      #dc2626 0deg ${highEnd}deg,
      #f59e0b ${highEnd}deg ${mediumEnd}deg,
      #0f9f61 ${mediumEnd}deg 360deg
    )`;
  }

  get exposureBars(): ExposureBar[] {
    const secureExposure = window.isSecureContext ? 0 : 100;

    const permissionExposure = Math.min(
      100,
      this.permissionRows.reduce((sum, p) => {
        if (p.state !== "granted") return sum;
        if (["camera", "microphone", "geolocation", "clipboard-read"].includes(p.key)) return sum + 22;
        if (p.key === "notifications") return sum + 8;
        return sum + 5;
      }, 0)
    );

    const storageExposure =
      this.storageUsagePct === null
        ? 0
        : Math.min(100, Math.max(0, Math.round((this.storageUsagePct - 45) * 1.8)));

    const fileExposure =
      this.fileSummary.totalFiles === 0
        ? 0
        : Math.min(
            100,
            this.fileSummary.highRiskFiles * 25 +
              (this.fileSummary.riskyFiles - this.fileSummary.highRiskFiles) * 10
          );

    return [
      {
        label: "Browser security context",
        value: secureExposure,
        tone: secureExposure >= 70 ? "danger" : secureExposure >= 30 ? "warn" : "good",
        detail: window.isSecureContext ? "Running in secure context" : "Not running in secure context",
      },
      {
        label: "Permission exposure",
        value: permissionExposure,
        tone: permissionExposure >= 70 ? "danger" : permissionExposure >= 30 ? "warn" : "good",
        detail:
          this.grantedCount > 0
            ? `${this.grantedCount} permission(s) granted in this browser context`
            : "No granted permissions detected",
      },
      {
        label: "Selected file risk",
        value: fileExposure,
        tone: fileExposure >= 70 ? "danger" : fileExposure >= 30 ? "warn" : "good",
        detail:
          this.fileSummary.totalFiles > 0
            ? `${this.fileSummary.riskyFiles} suspicious item(s) from selected scan`
            : "No files or folders scanned yet",
      },
      {
        label: "Local storage pressure",
        value: storageExposure,
        tone: storageExposure >= 70 ? "danger" : storageExposure >= 30 ? "warn" : "good",
        detail:
          this.storageUsagePct !== null
            ? `${this.storageUsagePct.toFixed(1)}% of origin quota used`
            : "Storage estimate unavailable in this browser",
      },
    ];
  }

  get recommendations(): string[] {
    const items: string[] = [];

    if (!window.isSecureContext) {
      items.push("Use HTTPS in production so safer browser APIs and permission handling work correctly.");
    }

    if (this.permissionRows.some((p) => p.state === "granted")) {
      items.push("Review granted permissions and revoke anything you no longer need.");
    }

    if (this.suspiciousFiles.length) {
      items.push("Do not open flagged files until they are checked with your OS antivirus or endpoint protection tool.");
    }

    if (this.fileSummary.highRiskFiles > 0) {
      items.push("Delete or quarantine high-risk scripts, executables, or double-extension files from your Downloads folder.");
    }

    if (this.storageUsagePct !== null && this.storageUsagePct >= 85) {
      items.push("Clear unnecessary browser data and local downloads if your device or browser storage is under pressure.");
    }

    if ((navigator as Navigator & { webdriver?: boolean }).webdriver) {
      items.push("Unexpected browser automation was detected. Verify no testing or remote-control software is attached.");
    }

    if (!items.length) {
      items.push("Keep your browser and OS updated, avoid unknown downloads, and rerun this check regularly.");
    }

    return Array.from(new Set(items)).slice(0, 6);
  }

  async runFullScan(): Promise<void> {
    this.loading = true;
    this.scannedAt = new Date().toLocaleString();

    this.browserInfo = [];
    this.systemInfo = [];
    this.storageInfo = [];
    this.supportRows = [];
    this.permissionRows = [];
    this.issues = [];

    this.collectBrowserInfo();
    this.collectSystemInfo();
    this.collectSupportRows();

    await Promise.all([this.collectPermissions(), this.collectStorageInfo()]);

    this.rebuildRiskModel();
    this.loading = false;
  }

  triggerFileScan(): void {
    this.fileInput?.nativeElement.click();
  }

  triggerFolderScan(): void {
    this.folderInput?.nativeElement.click();
  }

  onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    const entries: FileScanEntry[] = files.map((file) => ({
      file,
      path: file.name,
    }));
    this.scanEntries(entries, "Selected files");
    input.value = "";
  }

  onFolderSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    const entries: FileScanEntry[] = files.map((file) => {
      const wf = file as File & { webkitRelativePath?: string };
      return {
        file,
        path: wf.webkitRelativePath || file.name,
      };
    });
    this.scanEntries(entries, "Selected folder");
    input.value = "";
  }

  downloadJsonReport(): void {
    const payload = {
      scannedAt: this.scannedAt,
      securityScore: this.securityScore,
      scoreLabel: this.scoreLabel,
      summaryText: this.summaryText,
      browserInfo: this.browserInfo,
      systemInfo: this.systemInfo,
      storageInfo: this.storageInfo,
      supportRows: this.supportRows,
      permissionRows: this.permissionRows,
      issues: this.issues,
      fileSummary: this.fileSummary,
      suspiciousFiles: this.suspiciousFiles,
      recommendations: this.recommendations,
      generatedBy: "smartutilitiesai.com",
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });

    this.saveBlob(blob, `smartutilitiesai-device-security-report-${this.fileStamp()}.json`);
  }

  exportPdf(): void {
    window.print();
  }

  toneClass(tone?: Tone): string {
    switch (tone) {
      case "good":
        return "tone-good";
      case "warn":
        return "tone-warn";
      case "danger":
        return "tone-danger";
      default:
        return "tone-neutral";
    }
  }

  permissionClass(state: PermissionViewState): string {
    switch (state) {
      case "granted":
        return "perm-granted";
      case "prompt":
        return "perm-prompt";
      case "denied":
        return "perm-denied";
      default:
        return "perm-unsupported";
    }
  }

  riskClass(level: RiskLevel): string {
    switch (level) {
      case "high":
        return "risk-high";
      case "medium":
        return "risk-medium";
      default:
        return "risk-low";
    }
  }

  private collectBrowserInfo(): void {
    const nav = navigator as Navigator & {
      userAgentData?: { brands?: Array<{ brand: string; version: string }>; platform?: string };
      doNotTrack?: string;
    };

    const brands =
      nav.userAgentData?.brands?.map((b) => `${b.brand} ${b.version}`).join(", ") || "Unavailable";

    this.browserInfo = [
      {
        label: "Secure context",
        value: window.isSecureContext ? "Yes" : "No",
        hint: window.isSecureContext ? "HTTPS or localhost" : "Use HTTPS in production",
        tone: window.isSecureContext ? "good" : "danger",
      },
      {
        label: "Browser",
        value: this.detectBrowserName(navigator.userAgent),
      },
      {
        label: "Platform",
        value: nav.userAgentData?.platform || navigator.platform || "Unknown",
      },
      {
        label: "Browser brands",
        value: brands,
        hint: brands === "Unavailable" ? "Not exposed by this browser" : undefined,
      },
      {
        label: "Language",
        value: navigator.language || "Unknown",
      },
      {
        label: "Timezone",
        value: Intl.DateTimeFormat().resolvedOptions().timeZone || "Unknown",
      },
      {
        label: "Cookies enabled",
        value: navigator.cookieEnabled ? "Yes" : "No",
        tone: navigator.cookieEnabled ? "good" : "warn",
      },
      {
        label: "Do Not Track",
        value: nav.doNotTrack || "Not exposed",
      },
    ];
  }

  private collectSystemInfo(): void {
    const nav = navigator as Navigator & {
      deviceMemory?: number;
      connection?: {
        effectiveType?: string;
        downlink?: number;
        rtt?: number;
        saveData?: boolean;
      };
      webdriver?: boolean;
    };

    const perf = performance as Performance & {
      memory?: {
        jsHeapSizeLimit: number;
        totalJSHeapSize: number;
        usedJSHeapSize: number;
      };
    };

    this.systemInfo = [
      {
        label: "Online",
        value: navigator.onLine ? "Yes" : "No",
        tone: navigator.onLine ? "good" : "warn",
      },
      {
        label: "Logical CPU cores",
        value:
          typeof navigator.hardwareConcurrency === "number"
            ? String(navigator.hardwareConcurrency)
            : "Unavailable",
      },
      {
        label: "Approx device memory",
        value: typeof nav.deviceMemory === "number" ? `${nav.deviceMemory} GB` : "Unavailable",
        hint: typeof nav.deviceMemory === "number" ? undefined : "Limited browser support",
      },
      {
        label: "Max touch points",
        value: String(navigator.maxTouchPoints ?? 0),
      },
      {
        label: "Automation / WebDriver",
        value: nav.webdriver ? "Detected" : "Not detected",
        tone: nav.webdriver ? "warn" : "good",
      },
    ];

    if (nav.connection) {
      this.systemInfo.push(
        {
          label: "Connection type",
          value: nav.connection.effectiveType || "Unknown",
        },
        {
          label: "Downlink",
          value:
            typeof nav.connection.downlink === "number"
              ? `${nav.connection.downlink} Mbps`
              : "Unavailable",
        },
        {
          label: "RTT",
          value:
            typeof nav.connection.rtt === "number" ? `${nav.connection.rtt} ms` : "Unavailable",
        },
        {
          label: "Data saver",
          value: nav.connection.saveData ? "Enabled" : "Disabled",
          tone: nav.connection.saveData ? "warn" : "good",
        }
      );
    } else {
      this.systemInfo.push({
        label: "Connection info",
        value: "Unavailable",
        hint: "Not exposed by this browser",
      });
    }

    if (perf.memory) {
      this.systemInfo.push(
        {
          label: "JS heap used",
          value: this.formatBytes(perf.memory.usedJSHeapSize),
        },
        {
          label: "JS heap total",
          value: this.formatBytes(perf.memory.totalJSHeapSize),
        }
      );
    }
  }

  private collectSupportRows(): void {
    const nav = navigator as Navigator & {
      permissions?: { query?: (descriptor: unknown) => Promise<{ state: string }> };
      storage?: { estimate?: () => Promise<StorageEstimate> };
      clipboard?: { readText?: () => Promise<string> };
      share?: (data: ShareData) => Promise<void>;
      credentials?: unknown;
    };

    const win = window as Window & {
      showOpenFilePicker?: () => Promise<unknown>;
      showDirectoryPicker?: () => Promise<unknown>;
    };

    const hasPermissionsApi =
      "permissions" in navigator && typeof nav.permissions?.query === "function";

    const hasStorageEstimate =
      "storage" in navigator && typeof nav.storage?.estimate === "function";

    const hasClipboardRead =
      "clipboard" in navigator && typeof nav.clipboard?.readText === "function";

    const hasFilePicker = typeof win.showOpenFilePicker === "function";
    const hasDirectoryPicker = typeof win.showDirectoryPicker === "function";
    const hasWebShare = typeof nav.share === "function";
    const hasCredentials = "credentials" in navigator;

    this.supportRows = [
      {
        label: "Permissions API",
        value: hasPermissionsApi ? "Supported" : "Unsupported",
        tone: hasPermissionsApi ? "good" : "warn",
      },
      {
        label: "Storage estimate",
        value: hasStorageEstimate ? "Supported" : "Unsupported",
        tone: hasStorageEstimate ? "good" : "warn",
      },
      {
        label: "Clipboard API",
        value: hasClipboardRead ? "Supported" : "Unsupported",
        tone: hasClipboardRead ? "good" : "warn",
      },
      {
        label: "File picker API",
        value: hasFilePicker ? "Supported" : "Unsupported",
        tone: hasFilePicker ? "good" : "warn",
      },
      {
        label: "Directory picker API",
        value: hasDirectoryPicker ? "Supported" : "Unsupported",
        tone: hasDirectoryPicker ? "good" : "warn",
      },
      {
        label: "Web Share API",
        value: hasWebShare ? "Supported" : "Unsupported",
        tone: hasWebShare ? "good" : "warn",
      },
      {
        label: "Credential Management",
        value: hasCredentials ? "Supported" : "Unsupported",
        tone: hasCredentials ? "good" : "warn",
      },
    ];
  }

  private async collectPermissions(): Promise<void> {
    const nav = navigator as Navigator & {
      permissions?: {
        query?: (descriptor: unknown) => Promise<{ state: string }>;
      };
    };

    this.permissionRows = [];

    if (!nav.permissions || typeof nav.permissions.query !== "function") {
      this.permissionRows = this.permissionSpecs.map((p) => ({
        key: p.key,
        label: p.label,
        state: "unsupported",
        notes: "Permissions API not exposed by this browser",
      }));
      return;
    }

    for (const spec of this.permissionSpecs) {
      try {
        if (spec.key === "notifications" && "Notification" in window) {
          const notif = Notification as typeof Notification & { permission?: NotificationPermission };
          const state = (notif.permission || "default") as NotificationPermission;
          this.permissionRows.push({
            key: spec.key,
            label: spec.label,
            state: this.mapNotificationState(state),
            notes: "Read from Notification.permission",
          });
          continue;
        }

        const result = await nav.permissions.query({ name: spec.key } as never);
        this.permissionRows.push({
          key: spec.key,
          label: spec.label,
          state: this.normalizePermissionState(result.state),
        });
      } catch {
        this.permissionRows.push({
          key: spec.key,
          label: spec.label,
          state: "unsupported",
          notes: "Not supported or blocked in this browser/context",
        });
      }
    }
  }

  private async collectStorageInfo(): Promise<void> {
    const storage = (navigator as Navigator & {
      storage?: {
        estimate?: () => Promise<StorageEstimate>;
        persisted?: () => Promise<boolean>;
      };
    }).storage;

    if (!storage || typeof storage.estimate !== "function") {
      this.storageInfo = [
        {
          label: "Storage estimate",
          value: "Unavailable",
          hint: "This browser does not expose storage estimate",
          tone: "warn",
        },
      ];
      this.storageUsagePct = null;
      return;
    }

    try {
      const estimate = await storage.estimate();
      const estimateEx = estimate as StorageEstimate & {
        usageDetails?: Record<string, number>;
      };

      const persisted =
        typeof storage.persisted === "function" ? await storage.persisted() : undefined;

      const usage = estimate.usage ?? 0;
      const quota = estimate.quota ?? 0;
      const ratio = quota > 0 ? (usage / quota) * 100 : 0;

      this.storageUsagePct = Number.isFinite(ratio) ? ratio : null;

      this.storageInfo = [
        {
          label: "Origin storage used",
          value: this.formatBytes(usage),
        },
        {
          label: "Origin storage quota",
          value: this.formatBytes(quota),
        },
        {
          label: "Usage ratio",
          value: `${ratio.toFixed(1)}%`,
          tone: ratio >= 85 ? "danger" : ratio >= 60 ? "warn" : "good",
        },
        {
          label: "Persistent storage",
          value:
            typeof persisted === "boolean"
              ? persisted
                ? "Granted"
                : "Not granted"
              : "Unknown",
          tone: persisted ? "good" : "neutral",
        },
      ];

      if (estimateEx.usageDetails) {
        Object.entries(estimateEx.usageDetails).forEach(([key, value]) => {
          this.storageInfo.push({
            label: `Usage: ${this.toTitleCase(key)}`,
            value: this.formatBytes(Number(value)),
          });
        });
      }
    } catch {
      this.storageInfo = [
        {
          label: "Storage estimate",
          value: "Error",
          hint: "Unable to read storage details in this browser",
          tone: "warn",
        },
      ];
      this.storageUsagePct = null;
    }
  }

  private scanEntries(entries: FileScanEntry[], source: string): void {
    const suspicious: SuspiciousFileHit[] = [];
    let totalBytes = 0;

    for (const entry of entries) {
      totalBytes += entry.file.size;
      const hit = this.assessFileRisk(entry);
      if (hit) suspicious.push(hit);
    }

    this.suspiciousFiles = suspicious.sort((a, b) => {
      const rank = { high: 3, medium: 2, low: 1 };
      return rank[b.risk] - rank[a.risk];
    });

    this.fileSummary = {
      totalFiles: entries.length,
      riskyFiles: suspicious.length,
      highRiskFiles: suspicious.filter((s) => s.risk === "high").length,
      totalBytes,
      source,
    };

    this.rebuildRiskModel();
  }

  private assessFileRisk(entry: FileScanEntry): SuspiciousFileHit | null {
    const name = entry.file.name;
    const lower = name.toLowerCase();
    const pathLower = entry.path.toLowerCase();
    const extension = this.getExtension(name);

    const riskyExecutables = new Set([
      "exe",
      "msi",
      "bat",
      "cmd",
      "ps1",
      "vbs",
      "jse",
      "js",
      "scr",
      "hta",
      "com",
      "jar",
      "apk",
      "crx",
      "xpi",
      "dmg",
      "pkg",
      "app",
      "lnk",
    ]);

    const riskyArchives = new Set(["zip", "rar", "7z", "iso"]);
    const reasons: string[] = [];
    let risk: RiskLevel = "low";

    const isDoubleExtension =
      /\.(pdf|doc|docx|xls|xlsx|jpg|jpeg|png|txt|mp3|mp4)\.(exe|scr|js|bat|cmd|vbs|ps1|lnk)$/i.test(
        lower
      );

    const suspiciousNameRegexes = [
      /keygen/i,
      /activator/i,
      /crack/i,
      /patcher/i,
      /stealer/i,
      /passwords?/i,
      /cookies?/i,
      /wallet/i,
      /token/i,
      /rat/i,
      /remote[-_ ]?control/i,
      /loader/i,
    ];

    if (riskyExecutables.has(extension)) {
      reasons.push(`Potentially risky executable or script extension: .${extension}`);
      risk = "high";
    }

    if (isDoubleExtension) {
      reasons.push("Double extension pattern may disguise the real file type");
      risk = "high";
    }

    if (suspiciousNameRegexes.some((r) => r.test(lower))) {
      reasons.push("Filename contains commonly abused social-engineering or malware keywords");
      risk = risk === "high" ? "high" : "medium";
    }

    if (lower === "autorun.inf" || pathLower.includes("/startup/") || pathLower.includes("\\startup\\")) {
      reasons.push("File path or name resembles auto-start behavior");
      risk = "high";
    }

    if (riskyArchives.has(extension) && suspiciousNameRegexes.some((r) => r.test(lower))) {
      reasons.push("Archive name looks suspicious");
      risk = risk === "high" ? "high" : "medium";
    }

    if (extension === "html" && /login|verify|secure|bank|account/i.test(lower)) {
      reasons.push("HTML file name resembles a phishing-style page");
      risk = risk === "high" ? "high" : "medium";
    }

    if (!reasons.length) {
      return null;
    }

    return {
      name,
      path: entry.path,
      extension: extension || "unknown",
      sizeText: this.formatBytes(entry.file.size),
      risk,
      reasons,
    };
  }

  private rebuildRiskModel(): void {
    const issues: SecurityIssue[] = [];
    let deductions = 0;

    const addIssue = (level: RiskLevel, title: string, detail: string, points: number) => {
      issues.push({ level, title, detail });
      deductions += points;
    };

    if (!window.isSecureContext) {
      addIssue(
        "high",
        "Not running in a secure context",
        "HTTPS is required for stronger browser security handling and several safer APIs.",
        35
      );
    }

    const webdriver = (navigator as Navigator & { webdriver?: boolean }).webdriver;
    if (webdriver) {
      addIssue(
        "medium",
        "Browser automation detected",
        "This browser reports automation or WebDriver. That may be normal for testing, but unexpected automation should be reviewed.",
        10
      );
    }

    const sensitiveLabels = new Set(["Camera", "Microphone", "Location", "Clipboard Read"]);
    const sensitiveGranted = this.permissionRows.filter(
      (p) => sensitiveLabels.has(p.label) && p.state === "granted"
    );

    if (sensitiveGranted.length) {
      addIssue(
        "medium",
        "Sensitive permissions granted",
        `${sensitiveGranted.map((p) => p.label).join(", ")} are currently allowed in this browser context.`,
        Math.min(24, sensitiveGranted.length * 8)
      );
    }

    const notificationGranted = this.permissionRows.find(
      (p) => p.key === "notifications" && p.state === "granted"
    );
    if (notificationGranted) {
      addIssue(
        "low",
        "Notifications enabled",
        "Notifications are not always risky, but they expand browser reach and should be enabled only for trusted sites.",
        4
      );
    }

    if (this.storageUsagePct !== null && this.storageUsagePct >= 85) {
      addIssue(
        "medium",
        "High origin storage usage",
        "This origin is using a large share of browser storage quota, which may indicate heavy cached/local data.",
        8
      );
    }

    if (this.fileSummary.highRiskFiles > 0) {
      addIssue(
        "high",
        "High-risk files detected",
        `${this.fileSummary.highRiskFiles} high-risk file(s) were found in the selected scan.`,
        Math.min(30, this.fileSummary.highRiskFiles * 10)
      );
    }

    const mediumOrLowRisk = this.suspiciousFiles.filter((f) => f.risk !== "high").length;
    if (mediumOrLowRisk > 0) {
      addIssue(
        "medium",
        "Suspicious file names detected",
        `${mediumOrLowRisk} additional suspicious item(s) matched risky file patterns.`,
        Math.min(15, mediumOrLowRisk * 3)
      );
    }

    this.issues = issues;
    this.securityScore = Math.max(0, 100 - deductions);

    if (this.securityScore >= 85) {
      this.scoreLabel = "Low risk";
      this.scoreTone = "good";
      this.summaryText =
        "No critical browser-visible exposure was found. Keep permissions tight and avoid unknown downloads.";
    } else if (this.securityScore >= 65) {
      this.scoreLabel = "Needs attention";
      this.scoreTone = "warn";
      this.summaryText =
        "Some browser or selected-file signals need review. Tightening permissions and checking flagged files is recommended.";
    } else {
      this.scoreLabel = "High risk";
      this.scoreTone = "danger";
      this.summaryText =
        "Multiple high-risk signals were found from browser-visible checks or your selected files. Review them immediately.";
    }
  }

  private injectFaqSchema(): void {
    const old = document.getElementById("suai-device-security-faq-schema");
    old?.remove();

    const schema = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: this.faqItems.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.a,
        },
      })),
    };

    const script = document.createElement("script");
    script.id = "suai-device-security-faq-schema";
    script.type = "application/ld+json";
    script.text = JSON.stringify(schema);
    document.head.appendChild(script);
  }

  private detectBrowserName(ua: string): string {
    const s = ua.toLowerCase();
    if (s.includes("edg/")) return "Microsoft Edge";
    if (s.includes("opr/") || s.includes("opera")) return "Opera";
    if (s.includes("chrome/") && !s.includes("edg/") && !s.includes("opr/")) return "Google Chrome";
    if (s.includes("firefox/")) return "Mozilla Firefox";
    if (s.includes("safari/") && !s.includes("chrome/")) return "Safari";
    return "Unknown browser";
  }

  private mapNotificationState(state: NotificationPermission): PermissionViewState {
    if (state === "granted") return "granted";
    if (state === "denied") return "denied";
    return "prompt";
  }

  private normalizePermissionState(state?: string): PermissionViewState {
    switch (state) {
      case "granted":
        return "granted";
      case "prompt":
        return "prompt";
      case "denied":
        return "denied";
      default:
        return "unsupported";
    }
  }

  private getExtension(filename: string): string {
    const idx = filename.lastIndexOf(".");
    return idx >= 0 ? filename.slice(idx + 1).toLowerCase() : "";
  }

  private formatBytes(bytes?: number): string {
    if (!bytes || bytes <= 0) return "0 B";
    const units = ["B", "KB", "MB", "GB", "TB"];
    const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    const value = bytes / Math.pow(1024, exp);
    return `${value.toFixed(value >= 10 || exp === 0 ? 0 : 1)} ${units[exp]}`;
  }

  private toTitleCase(value: string): string {
    return value
      .replace(/[-_]/g, " ")
      .replace(/\b\w/g, (m) => m.toUpperCase());
  }

  private fileStamp(): string {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(
      now.getHours()
    )}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  }

  private saveBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}