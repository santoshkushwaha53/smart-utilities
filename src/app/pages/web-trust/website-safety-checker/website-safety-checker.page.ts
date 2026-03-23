import { CommonModule } from "@angular/common";
import { Component, ElementRef, OnDestroy, ViewChild } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";

import {
  WebsiteSafetyResponse,
  SafetyVerdict,
} from "./website-safety-checker.models";

type ImpactItem = {
  emoji: string;
  label: string;
  value: number;
};

@Component({
  standalone: true,
  selector: "app-website-safety-checker-page",
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./website-safety-checker.page.html",
  styleUrls: ["./website-safety-checker.page.scss"],
})
export class WebsiteSafetyCheckerPage implements OnDestroy {
    @ViewChild("reportContent") reportContent?: ElementRef<HTMLElement>;

isExporting = false;
  url = "";
  loading = false;
  errorMsg = "";
  result: WebsiteSafetyResponse | null = null;
  scanStage = "";



  readonly sampleUrls = [
    "smartutilitiesai.com",
    "amazon.com",
    "paypal.com",
    "github.com",
  ];

  readonly loadingStages = [
    "Normalizing website address…",
    "Tracing redirects…",
    "Reading security signals…",
    "Checking legal and contact pages…",
    "Collecting domain and certificate details…",
    "Building premium trust report…",
  ];

  readonly faqs = [
    {
      q: "Can this tool guarantee a website is safe?",
      a: "No. It highlights trust signals and warning signs, but it cannot guarantee safety. Always be careful before making payments, downloading files, or sharing personal details.",
    },
    {
      q: "Is HTTPS enough to prove a website is safe?",
      a: "No. HTTPS only means the connection is encrypted. Scam or phishing websites can also use HTTPS.",
    },
    {
      q: "What should I do if a site looks suspicious?",
      a: "Avoid payments, downloads, and sign-ins. Search for the official brand manually and compare the domain before taking any action.",
    },
  ];

  private stageTimer?: ReturnType<typeof setInterval>;

  ngOnDestroy(): void {
    this.stopStageTicker();
  }

  private normalizeWebsiteUrl(value: string): string {
  const v = (value || "").trim();
  if (!v) return "";
  if (/^https?:\/\//i.test(v)) return v;
  return `https://${v}`;
}

async runScan(): Promise<void> {
  const rawValue = this.url.trim();

  if (!rawValue) {
    this.errorMsg = "Please enter a website URL first.";
    this.result = null;
    return;
  }

  this.errorMsg = "";
  this.result = null;
  this.loading = true;
  this.startStageTicker();

  try {
    const normalizedUrl = this.normalizeWebsiteUrl(rawValue);

    const res = await fetch("/api/website-safety/check", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ url: normalizedUrl }),
    });

    const rawText = await res.text();

    let data: any = null;
    try {
      data = rawText ? JSON.parse(rawText) : null;
    } catch {
      data = null;
    }

    if (!res.ok) {
      throw new Error(
        data?.message || rawText || `Scan failed with status ${res.status}.`
      );
    }

    this.result = data as WebsiteSafetyResponse;
  } catch (error: any) {
    this.errorMsg =
      typeof error?.message === "string"
        ? error.message
        : "Unable to scan this website right now.";
  } finally {
    this.loading = false;
    this.stopStageTicker();
  }
}


  useSample(value: string): void {
    this.url = value;
  }

  verdictLabel(verdict?: SafetyVerdict | null): string {
    switch (verdict) {
      case "looks-trustworthy":
        return "Looks Trustworthy";
      case "use-caution":
        return "Use Caution";
      case "suspicious":
        return "Suspicious";
      case "high-risk":
        return "High Risk";
      default:
        return "Unknown";
    }
  }

  verdictClass(verdict?: SafetyVerdict | null): string {
    switch (verdict) {
      case "looks-trustworthy":
        return "tone-good";
      case "use-caution":
        return "tone-caution";
      case "suspicious":
        return "tone-warn";
      case "high-risk":
        return "tone-bad";
      default:
        return "tone-neutral";
    }
  }

  scoreStyle(score?: number): string {
    const safe = Math.max(0, Math.min(100, score || 0));
    return `${safe}%`;
  }

  percent(value: number, total: number): string {
    if (!total) return "0%";
    const pct = Math.max(0, Math.min(100, Math.round((value / total) * 100)));
    return `${pct}%`;
  }

  formatDate(value?: string): string {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";

    return new Intl.DateTimeFormat("en-IN", {
      year: "numeric",
      month: "short",
      day: "2-digit",
    }).format(date);
  }

  formatDateTime(value?: string): string {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";

    return new Intl.DateTimeFormat("en-IN", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  }

  formatDuration(ms?: number): string {
    if (!ms || ms < 1000) return `${ms || 0} ms`;
    return `${(ms / 1000).toFixed(1)} sec`;
  }

  hasResult(): boolean {
    return !!this.result;
  }

  list(items?: string[] | null): string[] {
    return Array.isArray(items) ? items : [];
  }

  policyFoundCount(r: WebsiteSafetyResponse): number {
    return [
      r.checks.policies.privacyFound,
      r.checks.policies.termsFound,
      r.checks.policies.contactFound,
      !!r.checks.policies.refundFound,
      !!r.checks.policies.aboutFound,
    ].filter(Boolean).length;
  }

  policyTotalCount(): number {
    return 5;
  }

  securityFoundCount(r: WebsiteSafetyResponse): number {
    const h = r.checks.technical?.securityHeaders;
    if (!h) return 0;
    return [
      !!h.contentSecurityPolicy,
      !!h.xFrameOptions,
      !!h.referrerPolicy,
      !!h.permissionsPolicy,
      !!h.xContentTypeOptions,
    ].filter(Boolean).length;
  }

  securityTotalCount(): number {
    return 5;
  }

  trustTotal(r: WebsiteSafetyResponse): number {
    return Math.max(1, r.trustSignals.length + r.warningSignals.length);
  }

  impactItems(r: WebsiteSafetyResponse): ImpactItem[] {
    const items: ImpactItem[] = [
      { emoji: "🔒", label: "HTTPS", value: r.checks.https.scoreImpact },
      { emoji: "🌐", label: "Domain", value: r.checks.domain.scoreImpact },
      { emoji: "↪️", label: "Redirects", value: r.checks.redirects.scoreImpact },
      { emoji: "📄", label: "Policies", value: r.checks.policies.scoreImpact },
      { emoji: "🚩", label: "Patterns", value: r.checks.suspiciousPatterns.scoreImpact },
      { emoji: "🧠", label: "Brand", value: r.checks.brandConsistency.scoreImpact },
      { emoji: "🛰️", label: "Reputation", value: r.checks.reputation.scoreImpact },
    ];

    if (r.checks.technical) {
      items.push({
        emoji: "🛠️",
        label: "Technical",
        value: r.checks.technical.scoreImpact,
      });
    }

    return items;
  }

  impactWidth(value: number): string {
    const pct = Math.min(100, Math.max(8, Math.abs(value) * 7));
    return `${pct}%`;
  }

  impactClass(value: number): string {
    if (value > 0) return "bar-positive";
    if (value < 0) return "bar-negative";
    return "bar-neutral";
  }

  certificateTone(days?: number): string {
    if (days === undefined || days === null) return "tone-neutral";
    if (days <= 7) return "tone-bad";
    if (days <= 30) return "tone-caution";
    return "tone-good";
  }

  certificateText(days?: number): string {
    if (days === undefined || days === null) return "Unknown";
    if (days < 0) return "Expired";
    return `${days} day(s) left`;
  }

  reputationLabel(status?: string): string {
    if (!status) return "Unknown";
    switch (status) {
      case "clean":
        return "Clean";
      case "suspicious":
        return "Suspicious";
      case "malicious":
        return "Malicious";
      default:
        return "Unknown";
    }
  }

  private startStageTicker(): void {
    this.stopStageTicker();
    let index = 0;
    this.scanStage = this.loadingStages[0];

    this.stageTimer = setInterval(() => {
      index = (index + 1) % this.loadingStages.length;
      this.scanStage = this.loadingStages[index];
    }, 900);
  }

  private stopStageTicker(): void {
    if (this.stageTimer) {
      clearInterval(this.stageTimer);
      this.stageTimer = undefined;
    }
    this.scanStage = "";
  }
  async downloadPdfReport(): Promise<void> {
  if (!this.reportContent?.nativeElement || !this.result) return;

  this.isExporting = true;

  try {
    const element = this.reportContent.nativeElement;

    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      backgroundColor: "#08111f",
      logging: false,
      windowWidth: Math.max(element.scrollWidth, element.clientWidth),
      scrollY: -window.scrollY,
    });

    const pdf = new jsPDF("p", "mm", "a4");
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 8;
    const usableWidth = pageWidth - margin * 2;
    const usableHeight = pageHeight - margin * 2;

    const pxPerMm = canvas.width / usableWidth;
    const pageCanvasHeight = Math.floor(usableHeight * pxPerMm);

    let renderedHeight = 0;
    let pageIndex = 0;

    while (renderedHeight < canvas.height) {
      if (pageIndex > 0) {
        pdf.addPage();
      }

      const sliceCanvas = document.createElement("canvas");
      sliceCanvas.width = canvas.width;
      sliceCanvas.height = Math.min(
        pageCanvasHeight,
        canvas.height - renderedHeight
      );

      const ctx = sliceCanvas.getContext("2d");
      if (!ctx) {
        throw new Error("Unable to prepare PDF canvas.");
      }

      ctx.drawImage(
        canvas,
        0,
        renderedHeight,
        canvas.width,
        sliceCanvas.height,
        0,
        0,
        canvas.width,
        sliceCanvas.height
      );

      const imgData = sliceCanvas.toDataURL("image/jpeg", 0.94);
      const sliceHeightMm = sliceCanvas.height / pxPerMm;

      pdf.addImage(
        imgData,
        "JPEG",
        margin,
        margin,
        usableWidth,
        sliceHeightMm,
        undefined,
        "FAST"
      );

      this.addPdfWatermark(pdf, pageWidth, pageHeight);

      pdf.setFontSize(8);
      pdf.setTextColor(150, 150, 150);
      pdf.text(
        `Generated by SmartUtilitiesAI • ${new Date().toLocaleString()}`,
        margin,
        pageHeight - 4
      );

      renderedHeight += sliceCanvas.height;
      pageIndex += 1;
    }

    const safeHost = (
      this.result.registrableDomain ||
      this.result.hostname ||
      "website"
    )
      .replace(/[^a-z0-9.-]+/gi, "-")
      .toLowerCase();

    pdf.save(`website-safety-report-${safeHost}.pdf`);
  } catch (error: any) {
    this.errorMsg =
      typeof error?.message === "string"
        ? error.message
        : "Unable to export PDF right now.";
  } finally {
    this.isExporting = false;
  }
}

private addPdfWatermark(pdf: jsPDF, pageWidth: number, pageHeight: number): void {
  pdf.setTextColor(210, 210, 210);
  pdf.setFontSize(26);

  pdf.text("smartutilitiesai.com", pageWidth / 2, pageHeight / 2, {
    align: "center",
    angle: 45,
  });

  pdf.setFontSize(12);
  pdf.setTextColor(225, 225, 225);
  pdf.text("smartutilitiesai.com", pageWidth - 12, 10, {
    align: "right",
  });
}
}