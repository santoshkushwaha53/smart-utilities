/* =========================================================
   FILE: src/app/pages/tools/qr/qr-detail.page.ts
   (FULL REPLACE)
   ========================================================= */

import { CommonModule } from "@angular/common";
import {
  Component,
  ViewEncapsulation,
  inject,
  signal,
  OnDestroy,
  AfterViewInit,
  ElementRef,
  ViewChild,
  computed,
  HostListener,
} from "@angular/core";
import { ActivatedRoute, Router, RouterModule } from "@angular/router";
import { FormsModule } from "@angular/forms";
import * as L from "leaflet";
import { PDFDocument } from "pdf-lib";
import * as pdfjsLib from "pdfjs-dist";
import { QR_CATALOG, QrCatalogItem, QrSlug } from "./qr-catalog";
import { QrService } from "../../shared/seo/qr.service";
import {
  QR_SEGMENTS,
  QrSegmentId,
  segmentNavItems,
  inferSegmentFromSlug,
} from "./qr-segments";
import { Subscription, take } from "rxjs";
import { NgZone } from "@angular/core";

import QRCodeStyling from "qr-code-styling";
import { ShareWidgetComponent, SharePayload } from "../../shared/share-widget.component";
import { TrustHeroService } from "../../shared/trust-hero/trust-hero.service";

(pdfjsLib as any).GlobalWorkerOptions.workerSrc =
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.worker.min.mjs";

type WorkerFriendly = string;
type PlacePreset = "top-left" | "top-right" | "center" | "bottom-left" | "bottom-right";

@Component({
  standalone: true,
  selector: "app-qr-detail",
  imports: [CommonModule, RouterModule, FormsModule, ShareWidgetComponent],
  templateUrl: "./qr-detail.page.html",
  styleUrls: ["./qr-detail.page.scss"],
  encapsulation: ViewEncapsulation.None,
})
export class QrDetailPage implements OnDestroy, AfterViewInit {
  private route = inject(ActivatedRoute);
  private seo = inject(QrService);
  private router = inject(Router);
  private sub = new Subscription();
  private zone = inject(NgZone);
  private trustHero = inject(TrustHeroService);

  item!: QrCatalogItem;

  segments = QR_SEGMENTS;
  activeSeg: QrSegmentId = "basic";
  navItems: QrCatalogItem[] = [];

  busy = false;
  toast = "";
  error = "";
  advanced = false;

  showDesign = false;
  mobilePreviewSheetOpen = false;
  private readonly previewSample = "https://example.com";

  qrPngUrl: string | null = null;
  qrSvg: string | null = null;
  private hasGenerated = false;

  private _qrValue = signal<string>("");
  qrValue = this._qrValue.asReadonly();

  faqOpen: boolean[] = [];

  @ViewChild("qrCanvas", { read: ElementRef }) qrCanvas?: ElementRef<HTMLElement>;
  @ViewChild("qrCanvasMobile", { read: ElementRef }) qrCanvasMobile?: ElementRef<HTMLElement>;
  @ViewChild("editorSection", { read: ElementRef }) editorSection?: ElementRef<HTMLElement>;
  @ViewChild("mobilePreviewSection", { read: ElementRef }) mobilePreviewSection?: ElementRef<HTMLElement>;
  @ViewChild("composeStage", { static: false }) composeStage?: ElementRef<HTMLDivElement>;
  @ViewChild("composeQr", { static: false }) composeQr?: ElementRef<HTMLDivElement>;
  @ViewChild("composeCanvas", { static: false }) composeCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild("locMap", { static: false }) locMap?: ElementRef<HTMLDivElement>;
  @ViewChild("eventLocMap", { static: false }) eventLocMap!: ElementRef<HTMLDivElement>;

  private viewReady = false;

  openDesign = { frame: false, pattern: true, corners: false, logo: false };

  design = {
    fg: "#111827",
    bg: "#ffffff",
    dots: "rounded" as any,
    cornerSquare: "extra-rounded" as any,
    cornerDot: "dot" as any,
    ecc: "H" as "L" | "M" | "Q" | "H",
    frame: "soft" as "none" | "soft" | "glow" | "bold",
    framePad: 14,
    logoDataUrl: "",
    logoSize: 22,
    logoMargin: 4,
    labelText: "Scan me",
    labelPos: "below" as "below" | "none",
    captionText: "",
  };

  qrShareFile: File | null = null;

  sharePayload: SharePayload = {
    title: "QR Code",
    text: "Generated QR from SmartUtilities.",
    url: location.href,
    file: null,
  };

  presets = [
    {
      id: "classic",
      name: "Classic",
      fg: "#111827",
      bg: "#ffffff",
      dots: "rounded",
      cornerSquare: "extra-rounded",
      cornerDot: "dot",
      frame: "soft",
    },
    {
      id: "night",
      name: "Night",
      fg: "#E5E7EB",
      bg: "#0B1220",
      dots: "rounded",
      cornerSquare: "extra-rounded",
      cornerDot: "dot",
      frame: "glow",
    },
    {
      id: "violet",
      name: "Violet",
      fg: "#7C3AED",
      bg: "#ffffff",
      dots: "classy-rounded",
      cornerSquare: "extra-rounded",
      cornerDot: "dot",
      frame: "soft",
    },
    {
      id: "teal",
      name: "Teal",
      fg: "#14B8A6",
      bg: "#081018",
      dots: "rounded",
      cornerSquare: "dot",
      cornerDot: "dot",
      frame: "glow",
    },
  ];

  private qrStyled = new QRCodeStyling({
    width: 320,
    height: 320,
    type: "svg",
    data: "",
    margin: 8,
    qrOptions: { errorCorrectionLevel: "H" },
    dotsOptions: { type: "rounded", color: "#111827" },
    backgroundOptions: { color: "#ffffff" },
    cornersSquareOptions: { type: "extra-rounded", color: "#111827" },
    cornersDotOptions: { type: "dot", color: "#111827" },
  });

  upiProviderHandle = "";
  upiProviderName = "";

  private readonly UPI_LOGO_DATA_URL = this.svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <rect width="256" height="256" rx="44" fill="#ffffff"/>
  <g transform="translate(34,88)">
    <path d="M0 0h26v22c0 14 7 22 20 22s20-8 20-22V0h26v23c0 28-18 47-46 47S0 51 0 23V0z" fill="#111827"/>
    <path d="M118 0h26v66h-26V0z" fill="#111827"/>
    <path d="M160 0h24l18 28 18-28h24l-30 46v20h-24V46L160 0z" fill="#111827"/>
    <path d="M94 54h76" stroke="#F97316" stroke-width="10" stroke-linecap="round"/>
    <path d="M94 54h46" stroke="#22C55E" stroke-width="10" stroke-linecap="round"/>
  </g>
</svg>
`);

  private _pngObjectUrl: string | null = null;

  m: any = {
    url: "",
    text: "",

    wifiSsid: "",
    wifiPassword: "",
    wifiSecurity: "WPA",

    name: "",
    phone: "",
    email: "",
    company: "",
    website: "",

    address: "",

    payName: "",
    upi: "",
    amount: "",
    note: "",

    toEmail: "",
    subject: "",
    message: "",

    callPhone: "",

    waPhone: "",
    waText: "",

    eventTitle: "",
    eventNote: "",
    eventLocation: "",
    eventGroup: "",
    eventStart: "",
    eventEnd: "",
    eventTz: "Asia/Kuala_Lumpur",
    eventUrl: "",

    smsPhone: "",
    smsBody: "",

    utmBaseUrl: "",
    utmSource: "",
    utmMedium: "",
    utmCampaign: "",
    utmTerm: "",
    utmContent: "",
  };

  currentStep = 1;

  qrTemplates = [
    {
      id: "clean",
      name: "Clean",
      desc: "Minimal black & white",
      thumbLabel: "⬛",
      needsLogo: false,
      fg: "#111827",
      bg: "#ffffff",
      dots: "rounded",
      cornerSquare: "extra-rounded",
      cornerDot: "dot",
      frame: "soft",
      label: "Scan me",
    },
    {
      id: "brand",
      name: "Brand Card",
      desc: "Soft card with label",
      thumbLabel: "🏷️",
      needsLogo: false,
      fg: "#1d4ed8",
      bg: "#ffffff",
      dots: "classy-rounded",
      cornerSquare: "extra-rounded",
      cornerDot: "dot",
      frame: "soft",
      label: "Open now",
    },
    {
      id: "glow",
      name: "Glow Pro",
      desc: "Premium dark glowing style",
      thumbLabel: "✨",
      needsLogo: false,
      fg: "#e5e7eb",
      bg: "#0b1220",
      dots: "rounded",
      cornerSquare: "extra-rounded",
      cornerDot: "dot",
      frame: "glow",
      label: "Scan here",
    },
    {
      id: "poster",
      name: "Poster Style",
      desc: "Marketing style with caption",
      thumbLabel: "📣",
      needsLogo: false,
      fg: "#7c3aed",
      bg: "#ffffff",
      dots: "classy-rounded",
      cornerSquare: "extra-rounded",
      cornerDot: "dot",
      frame: "bold",
      label: "Discover more",
    },
    {
      id: "logo",
      name: "Logo Center",
      desc: "Best for brand identity",
      thumbLabel: "🖼️",
      needsLogo: true,
      fg: "#111827",
      bg: "#ffffff",
      dots: "rounded",
      cornerSquare: "extra-rounded",
      cornerDot: "dot",
      frame: "soft",
      label: "Scan with logo",
    },
  ];

  selectedTemplateId = "clean";

  get selectedTemplateName(): string {
    return this.qrTemplates.find((t) => t.id === this.selectedTemplateId)?.name || this.selectedTemplateId;
  }

  steps = [
    { id: 1, title: "Type", hint: "Pick QR type" },
    { id: 2, title: "Details", hint: "Fill content" },
    { id: 3, title: "Design", hint: "Choose template" },
    { id: 4, title: "Logo", hint: "Optional branding" },
    { id: 5, title: "Preview", hint: "Generate QR" },
    { id: 6, title: "Place & Export", hint: "Download/share/use on image" },
  ];

  readonly completedSteps = computed(() => {
    let count = 0;
    if (this.item?.slug) count++;
    if (this.canGenerate()) count++;
    if (this.selectedTemplateId) count++;
    if (!this.templateNeedsLogo() || !!this.design.logoDataUrl) count++;
    if (!!this.qrPngUrl) count++;
    if (!!this.qrPngUrl) count++;
    return count;
  });

  readonly progressPercent = computed(() =>
    Math.round((this.completedSteps() / this.steps.length) * 100)
  );

  studioFileName = "";
  studioFileType: "none" | "image" | "pdf" = "none";
  studioBgUrl: string | null = null;
  studioPreviewUrl: string | null = null;
  studioSourceFile: File | null = null;

  studio = {
    x: 40,
    y: 40,
    w: 180,
    h: 180,
    dragging: false,
    resizing: false,
    startX: 0,
    startY: 0,
    startLeft: 40,
    startTop: 40,
    startW: 180,
    startH: 180,
  };

  locQuery = "";
  locBusy = false;
  locSuggestions: Array<{ display_name: string; lat: string; lon: string }> = [];
  private _locTimer: any = null;
  private _map: L.Map | null = null;
  private _marker: L.Marker | null = null;

  eventLocQuery = "";
  eventLocBusy = false;
  eventLocSuggestions: Array<{ display_name: string; lat: string; lon: string }> = [];
  private _eventLocTimer: any = null;
  private _eventMap: L.Map | null = null;
  private _eventMarker: L.Marker | null = null;

  constructor() {
    this.sub.add(
      this.route.paramMap.subscribe((pm) => {
        const slug = (pm.get("slug") || "wifi") as QrSlug;
        this.item = QR_CATALOG.find((x) => x.slug === slug) || QR_CATALOG[0];

        this.trustHero.set({
          enabled: true,
          title: this.item?.title || "QR Code Generator",
          subtitle:
            this.item?.desc ||
            "Create a QR code locally in your browser. Download PNG/SVG and share instantly.",
          showFeatures: true,
        });

        this.clearOutput();

        if (this.item?.slug === "upi") {
          this.updateUpiProviderFromId(this.m.upi);
          this.applyDefaultLogoIfNeeded();
        }

        const faqLen = (this.item.faq || []).length;
        this.faqOpen = Array.from({ length: faqLen }, (_, i) => i === 0);

        this.seo.setTitle(this.item.seoTitle || this.item.title);
        this.seo.setDescription(this.item.desc || "");
        this.seo.setCanonical(location.origin + "/tools/qr/" + this.item.slug);

        if (this.item.faq?.length) {
          this.seo.setJsonLd({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: this.item.faq.map((f) => ({
              "@type": "Question",
              name: f.q,
              acceptedAnswer: { "@type": "Answer", text: f.a },
            })),
          });
        } else {
          this.seo.setJsonLd({
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: this.item.title,
            applicationCategory: "UtilitiesApplication",
            operatingSystem: "Web",
            description: this.item.desc || "",
            offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
          });
        }

        const seg = inferSegmentFromSlug(this.item.slug);
        this.updateLeftNav(seg);

        this.safeClearCanvas();
    this.closeMobilePreviewSheet(true);

       queueMicrotask(() => {
        this.syncCurrentStep();
        this.scheduleMapRefresh();
        this.initLocationMapIfNeeded(true);
        this.initEventLocationMapIfNeeded(true);
      });
      })
    );
  }

  private _onResize = () => {
    this.refreshStyledQr(true);
  };
ngAfterViewInit(): void {
  this.viewReady = true;
  window.addEventListener("resize", this._onResize, { passive: true });

  queueMicrotask(() => {
    requestAnimationFrame(() => {
      this.refreshStyledQr(true);
      this.initLocationMapIfNeeded();
      this.initEventLocationMapIfNeeded();
      this.syncCurrentStep();
    });
  });

  this.renderAfterDom();
}

  ngOnDestroy(): void {
    this.sub.unsubscribe();
    this.revokePngUrl();
    this.trustHero.clear();
    this.closeMobilePreviewSheet(true);

    if (this._map) {
      this._map.remove();
      this._map = null;
      this._marker = null;
    }
    if (this._eventMap) {
      this._eventMap.remove();
      this._eventMap = null;
      this._eventMarker = null;
    }

    if (this.studioBgUrl) {
      URL.revokeObjectURL(this.studioBgUrl);
      this.studioBgUrl = null;
    }
    if (this.studioPreviewUrl && this.studioPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(this.studioPreviewUrl);
    }

    window.removeEventListener("resize", this._onResize);
  }

  private updateLeftNav(seg: QrSegmentId) {
    const items = segmentNavItems(seg);
    this.navItems = items.length ? items : QR_CATALOG;
    this.activeSeg = seg;
  }

  setSegment(segId: QrSegmentId) {
    const seg = this.segments.find((s) => s.id === segId);
    if (!seg) return;

    this.activeSeg = segId;
    this.navItems = segmentNavItems(segId);

    const shouldMove = !!seg.slugs?.length && !seg.slugs.includes(this.item.slug);
    const targetSlug = shouldMove ? seg.slugs[0] : this.item.slug;

    this.router.navigate(["/tools/qr", targetSlug]);
  }

  toggleFaq(i: number) {
    if (!this.faqOpen?.length) return;
    this.faqOpen[i] = !this.faqOpen[i];
  }

  toggleDesign(key: keyof typeof this.openDesign) {
    this.openDesign[key] = !this.openDesign[key];
  }

  applyPreset(p: any) {
    this.design.fg = p.fg;
    this.design.bg = p.bg;
    this.design.dots = p.dots;
    this.design.cornerSquare = p.cornerSquare;
    this.design.cornerDot = p.cornerDot;
    this.design.frame = p.frame;
    this.refreshStyledQr(true);
  }

  goStep(step: number) {
    this.currentStep = step;
  }

  isStepDone(step: number): boolean {
    switch (step) {
      case 1:
        return !!this.item?.slug;
      case 2:
        return this.canGenerate();
      case 3:
        return !!this.selectedTemplateId;
      case 4:
        return !this.templateNeedsLogo() || !!this.design.logoDataUrl;
      case 5:
        return !!this.qrPngUrl;
      case 6:
        return !!this.qrPngUrl;
      default:
        return false;
    }
  }

  templateNeedsLogo(): boolean {
    return this.selectedTemplateId === "logo";
  }

  applyQrTemplate(t: any) {
  this.selectedTemplateId = t.id;
  this.showDesign = true;

  this.design.fg = t.fg;
  this.design.bg = t.bg;
  this.design.dots = t.dots as any;
  this.design.cornerSquare = t.cornerSquare as any;
  this.design.cornerDot = t.cornerDot as any;
  this.design.frame = t.frame as any;
  this.design.labelText = t.label || "Scan me";
  this.design.labelPos = "below";
  this.design.ecc = t.needsLogo ? "H" : "Q";

  if (!t.needsLogo && this.item?.slug !== "upi") {
    this.design.logoDataUrl = "";
  }

  this.currentStep = t.needsLogo ? 4 : 3;
  this.syncCurrentStep();

  // wait for DOM to render preview host, then draw QR
  queueMicrotask(() => {
    requestAnimationFrame(() => {
      this.refreshStyledQr(true);
    });
  });
}

  getTemplatePreviewStyle(t: any) {
    return {
      "--tp-fg": t.fg,
      "--tp-bg": t.bg,
    };
  }

  onLogoPick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      this.design.logoDataUrl = String(reader.result || "");
      this.design.ecc = "H";
      this.currentStep = 5;
      this.refreshStyledQr(true);
      this.syncCurrentStep();
    };
    reader.readAsDataURL(file);
  }

  private svgToDataUrl(svg: string): string {
    const s = svg.trim().replace(/\s{2,}/g, " ");
    return "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(s)));
  }

  private updateUpiProviderFromId(upiId: string) {
    const raw = String(upiId || "").trim().toLowerCase();
    const handle = raw.includes("@") ? raw.split("@").pop()!.trim() : "";
    this.upiProviderHandle = handle || "";
    this.upiProviderName = this.inferUpiProviderName(handle);
  }

  private inferUpiProviderName(handle: string): string {
    const h = (handle || "").toLowerCase();
    if (!h) return "";

    const map: Record<string, string> = {
      ybl: "PhonePe",
      axl: "PhonePe",
      okhdfcbank: "Google Pay",
      okicici: "Google Pay",
      oksbi: "Google Pay",
      okaxis: "Google Pay",
      okyesbank: "Google Pay",
      okbizaxis: "Google Pay",
      paytm: "Paytm",
      ptsbi: "Paytm",
      pnb: "Paytm",
      apl: "Amazon Pay",
      upi: "UPI",
      icici: "ICICI Bank",
      hdfcbank: "HDFC Bank",
      sbi: "State Bank of India",
      axisbank: "Axis Bank",
      yesbank: "YES Bank",
      kotak: "Kotak Bank",
      indus: "IndusInd Bank",
    };

    if (map[h]) return map[h];
    return h.length <= 2 ? h.toUpperCase() : h.charAt(0).toUpperCase() + h.slice(1);
  }

  private applyDefaultLogoIfNeeded() {
    if (this.item?.slug !== "upi") return;
    if ((this.design.logoDataUrl || "").trim()) return;

    this.design.logoDataUrl = this.UPI_LOGO_DATA_URL;
    this.design.ecc = "H";
    this.design.logoSize = Math.min(Math.max(this.design.logoSize || 22, 18), 26);
    this.design.logoMargin = Math.min(Math.max(this.design.logoMargin || 4, 2), 6);
  }

  private getActiveQrHost(): HTMLElement | null {
    const isMobile = window.matchMedia("(max-width: 980px)").matches;

    if (isMobile) {
      return this.qrCanvasMobile?.nativeElement || this.qrCanvas?.nativeElement || null;
    }

    return this.qrCanvas?.nativeElement || this.qrCanvasMobile?.nativeElement || null;
  }

  private syncCurrentStep() {
    if (this.qrPngUrl) {
      this.currentStep = this.studioPreviewUrl ? 6 : 5;
      return;
    }

    if (this.templateNeedsLogo() && this.selectedTemplateId && !this.design.logoDataUrl) {
      this.currentStep = 4;
      return;
    }

    if (this.selectedTemplateId) {
      this.currentStep = 3;
    }

    if (this.canGenerate()) {
      this.currentStep = Math.max(this.currentStep, 2);
    } else {
      this.currentStep = 1;
    }
  }

  private async syncShareFromPngUrl(): Promise<void> {
    if (!this.qrPngUrl) {
      this.qrShareFile = null;
      this.sharePayload = {
        title: this.item?.title || "QR Code",
        text: "Generated QR from SmartUtilities.",
        url: location.href,
        file: null,
      };
      return;
    }

    try {
      const res = await fetch(this.qrPngUrl);
      const blob = await res.blob();

      const slug = this.item?.slug || "qr";
      const safeSlug = String(slug).replace(/[^a-z0-9\-]/gi, "-").toLowerCase();
      const filename = `smartutilities-${safeSlug}-qr.png`;

      this.qrShareFile = new File([blob], filename, { type: "image/png" });

      this.sharePayload = {
        title: this.item?.title || "QR Code",
        text: `QR ready: ${this.item?.title || "QR Code"}`,
        url: location.href,
        file: this.qrShareFile,
      };
    } catch {
      this.qrShareFile = null;
      this.sharePayload = {
        title: this.item?.title || "QR Code",
        text: "Generated QR from SmartUtilities.",
        url: location.href,
        file: null,
      };
    }
  }

  async refreshStyledQr(forcePreview = false) {
  const hasReal = !!this.qrValue();
  const canPreview = this.showDesign || forcePreview;

  this.applyDefaultLogoIfNeeded();

  const value = hasReal ? this.qrValue() : canPreview ? this.previewSample : "";
  if (!value || !this.viewReady) return;

  const isMobile = window.matchMedia("(max-width: 980px)").matches;
  const size = isMobile ? 240 : 320;
  const margin = isMobile ? 4 : 8;

  this.qrStyled.update({
    width: size,
    height: size,
    data: value,
    margin,
    qrOptions: { errorCorrectionLevel: this.design.ecc },
    dotsOptions: { type: this.design.dots, color: this.design.fg },
    backgroundOptions: { color: this.design.bg },
    cornersSquareOptions: { type: this.design.cornerSquare, color: this.design.fg },
    cornersDotOptions: { type: this.design.cornerDot, color: this.design.fg },
    image: this.design.logoDataUrl || undefined,
    imageOptions: {
      margin: this.design.logoMargin,
      imageSize: this.design.logoSize / 100,
      crossOrigin: "anonymous",
    },
  });

  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
  });

  const host = this.getActiveQrHost();
  if (!host) return;

  host.innerHTML = "";
  this.qrStyled.append(host);

  const el = host.querySelector("canvas,svg") as HTMLElement | null;
  if (el) {
    el.style.display = "block";
    el.style.margin = "0 auto";
    el.style.maxWidth = "100%";
    el.style.height = "auto";
    el.style.background = "#ffffff";
    el.style.borderRadius = isMobile ? "20px" : "16px";
  }

  this.syncShareFromPngUrl().catch(() => {});
}

  private renderAfterDom() {
    this.zone.onStable.pipe(take(1)).subscribe(() => {
      requestAnimationFrame(() => this.refreshStyledQr());
    });
  }

  private async ensureQrRendered(): Promise<void> {
    if (!this.viewReady) return;

    await new Promise<void>((resolve) => {
      this.zone.onStable.pipe(take(1)).subscribe(() => resolve());
    });

    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    await this.refreshStyledQr(true);
  }

  onInputChange() {
    if (this.item?.slug === "upi") {
      this.updateUpiProviderFromId(this.m.upi);
      this.applyDefaultLogoIfNeeded();
    }

    if (this.hasGenerated) {
      this.clearOutput();
      this.toastMsg("Edited — generate again ✅");
    }

    this.syncCurrentStep();
  }

  canGenerate(): boolean {
    const s = this.item?.slug as QrSlug;

    switch (s) {
      case "wifi":
        return (
          !!this.m.wifiSsid?.trim() &&
          (this.m.wifiSecurity === "nopass" || !!this.m.wifiPassword?.trim())
        );

      case "contact":
        return !!this.m.name?.trim() || !!this.m.phone?.trim() || !!this.m.email?.trim();

      case "upi":
        return !!this.m.upi?.trim() && !!this.m.payName?.trim();

      case "whatsapp":
        return !!this.normalizePhone(this.m.waPhone);

      case "location":
        return !!this.m.address?.trim();

      case "url":
      case "google-review":
      case "menu":
      case "brochure":
      case "business-website":
      case "attendance":
      case "assignment":
      case "appointment":
      case "report":
      case "app-link":
        return !!this.m.url?.trim();

      case "text":
      case "class-notes":
        return !!this.m.text?.trim();

      case "email":
        return !!this.m.toEmail?.trim();

      case "phone":
      case "emergency":
        return !!this.normalizePhone(this.m.callPhone);

      case "event":
        return !!this.m.eventTitle?.trim() && !!this.m.eventStart?.trim();

      case "sms":
        return !!this.normalizePhone(this.m.smsPhone);

      case "utm":
        return (
          !!this.m.utmBaseUrl?.trim() &&
          !!this.m.utmSource?.trim() &&
          !!this.m.utmMedium?.trim() &&
          !!this.m.utmCampaign?.trim()
        );

      default: {
        const v = (this.buildValue() || "").trim();
        if (!v) return false;
        if (v === "tel:" || v === "sms:" || v === "mailto:") return false;
        if (/^mailto:\s*$/i.test(v)) return false;
        if (/^tel:\s*$/i.test(v)) return false;
        if (/^sms:\s*$/i.test(v)) return false;
        return true;
      }
    }
  }

  private buildValue(): WorkerFriendly {
    const s = this.item?.slug as QrSlug;

    if (s === "wifi") {
      const sec = this.m.wifiSecurity || "WPA";
      const ssid = (this.m.wifiSsid || "").trim();
      const pass = (this.m.wifiPassword || "").trim();

      const base = `WIFI:T:${sec};S:${this.escapeWifi(ssid)};`;
      if (sec === "nopass") return `${base};;`;
      return `${base}P:${this.escapeWifi(pass)};;`;
    }

    if (s === "contact") {
      const fullName = this.cleanText(this.m.name);
      const n = this.vcardNFromFullName(fullName);

      const phone = this.cleanPhoneForVCard(this.m.phone);
      const email = this.cleanText(this.m.email);
      const company = this.cleanText(this.m.company);
      const website = this.normalizeUrl(this.m.website);

      const lines = [
        "BEGIN:VCARD",
        "VERSION:3.0",
        fullName ? `N:${this.vcardEscape(n)}` : "",
        fullName ? `FN:${this.vcardEscape(fullName)}` : "",
        phone ? `TEL;TYPE=CELL:${this.vcardEscape(phone)}` : "",
        email ? `EMAIL:${this.vcardEscape(email)}` : "",
        company ? `ORG:${this.vcardEscape(company)}` : "",
        website ? `URL:${this.vcardEscape(website)}` : "",
        "END:VCARD",
      ].filter(Boolean);

      return lines.join("\n");
    }

    if (s === "upi") {
      const pa = this.cleanText(this.m.upi);
      const pn = this.cleanText(this.m.payName);
      const am = this.cleanText(this.m.amount);
      const tn = this.cleanText(this.m.note);

      const parts = [`upi://pay?pa=${encodeURIComponent(pa)}`, `pn=${encodeURIComponent(pn)}`];
      if (this.advanced && am) parts.push(`am=${encodeURIComponent(am)}`);
      if (this.advanced && tn) parts.push(`tn=${encodeURIComponent(tn)}`);
      parts.push("cu=INR");
      return parts.join("&");
    }

    if (s === "whatsapp") {
      const phone = this.normalizePhone(this.m.waPhone);
      const msg = this.cleanText(this.m.waText);
      return `https://wa.me/${encodeURIComponent(phone)}${msg ? `?text=${encodeURIComponent(msg)}` : ""}`;
    }

    if (s === "location") {
      const addr = this.cleanText(this.m.address);
      return `https://www.google.com/maps?q=${encodeURIComponent(addr)}`;
    }

    if (
      s === "url" ||
      s === "google-review" ||
      s === "menu" ||
      s === "brochure" ||
      s === "business-website" ||
      s === "attendance" ||
      s === "assignment" ||
      s === "appointment" ||
      s === "report" ||
      s === "app-link"
    ) {
      return this.normalizeUrl(this.m.url);
    }

    if (s === "text" || s === "class-notes") return this.cleanText(this.m.text);

    if (s === "email") {
      const to = this.cleanText(this.m.toEmail);
      const subject = this.cleanText(this.m.subject);
      const body = this.cleanText(this.m.message);
      const qs: string[] = [];
      if (subject) qs.push(`subject=${encodeURIComponent(subject)}`);
      if (body) qs.push(`body=${encodeURIComponent(body)}`);
      return `mailto:${to}${qs.length ? "?" + qs.join("&") : ""}`;
    }

    if (s === "phone" || s === "emergency") {
      const phone = this.normalizePhone(this.m.callPhone);
      return `tel:${phone}`;
    }

    if (s === "sms") {
      const phone = this.normalizePhone(this.m.smsPhone);
      const body = this.cleanText(this.m.smsBody);
      return body ? `sms:${phone}?&body=${encodeURIComponent(body)}` : `sms:${phone}`;
    }

    if (s === "utm") {
      const base = this.normalizeUrl(this.m.utmBaseUrl);
      if (!base) return "";

      const u = new URL(base);
      const set = (k: string, v: any) => {
        const vv = this.cleanText(v);
        if (vv) u.searchParams.set(k, vv);
      };

      set("utm_source", this.m.utmSource);
      set("utm_medium", this.m.utmMedium);
      set("utm_campaign", this.m.utmCampaign);
      set("utm_term", this.m.utmTerm);
      set("utm_content", this.m.utmContent);

      return u.toString();
    }

    if (s === "event") {
      const title = this.cleanText(this.m.eventTitle);
      const note = this.cleanText(this.m.eventNote);
      const loc = this.cleanText(this.m.eventLocation);
      const group = this.cleanText(this.m.eventGroup);
      const url = this.normalizeUrl(this.m.eventUrl);

      const start = this.parseLocalDateTime(this.m.eventStart);
      let end = this.parseLocalDateTime(this.m.eventEnd);
      if (!start) return "";

      if (!end || end.getTime() <= start.getTime()) {
        end = new Date(start.getTime() + 60 * 60 * 1000);
      }

      const dtStartUtc = this.toIcsUtcZ(start);
      const dtEndUtc = this.toIcsUtcZ(end);

      const uid = `${crypto?.randomUUID?.() || this.fallbackUid()}@smartutilities`;
      const dtStamp = this.toIcsUtcZ(new Date());

      const descParts = [
        note ? note : "",
        url ? `Link: ${url}` : "",
        group ? `WhatsApp: ${group}` : "",
      ].filter(Boolean);

      const lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//SmartUtilities//QR Event//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "BEGIN:VEVENT",
        `UID:${uid}`,
        `DTSTAMP:${dtStamp}`,
        `SUMMARY:${this.icsEscape(title)}`,
        `DTSTART:${dtStartUtc}`,
        `DTEND:${dtEndUtc}`,
        loc ? `LOCATION:${this.icsEscape(loc)}` : "",
        descParts.length ? `DESCRIPTION:${this.icsEscape(descParts.join("\\n"))}` : "",
        "END:VEVENT",
        "END:VCALENDAR",
      ].filter(Boolean);

      return lines.join("\r\n");
    }

    return "";
  }

  private parseLocalDateTime(v: any): Date | null {
    const s = this.cleanText(v);
    if (!s) return null;
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }

  private toIcsUtcZ(d: Date): string {
    const Y = d.getUTCFullYear();
    const M = String(d.getUTCMonth() + 1).padStart(2, "0");
    const D = String(d.getUTCDate()).padStart(2, "0");
    const hh = String(d.getUTCHours()).padStart(2, "0");
    const mm = String(d.getUTCMinutes()).padStart(2, "0");
    const ss = String(d.getUTCSeconds()).padStart(2, "0");
    return `${Y}${M}${D}T${hh}${mm}${ss}Z`;
  }

  private fallbackUid(): string {
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  private isMobileViewport(): boolean {
    return typeof window !== "undefined" && window.matchMedia("(max-width: 980px)").matches;
  }

  private scrollToSection(el?: ElementRef<HTMLElement> | null) {
    if (!el?.nativeElement) return;

    requestAnimationFrame(() => {
      el.nativeElement.scrollIntoView({
        behavior: "smooth",
        block: "start",
        inline: "nearest",
      });
    });
  }

  private scrollToPreviewSection() {
    if (!this.isMobileViewport()) return;
    this.scrollToSection(this.mobilePreviewSection);
  }

  scrollToEditSection() {
    this.closeMobilePreviewSheet(true);

    if (!this.isMobileViewport()) return;
    this.scrollToSection(this.editorSection);
  }

  onMobilePrimaryAction() {
    if (this.qrPngUrl) {
      this.scrollToEditSection();
      return;
    }

    this.generate();
  }

  async generate() {
    this.error = "";
    this.toast = "";

    if (!this.canGenerate()) {
      this.error = "Please fill the required fields first.";
      return;
    }

    this.busy = true;
    try {
      const value = this.buildValue();
      if (!String(value || "").trim()) {
        this.error = "Please fill the required fields first.";
        return;
      }

      this._qrValue.set(value);
      this.applyDefaultLogoIfNeeded();

      await this.ensureQrRendered();
      await this.buildExportsForDownloadAndShare();

      this.hasGenerated = true;
      this.syncShareFromPngUrl().catch(() => {});

      this.toastMsg("QR generated ✅");
      this.currentStep = 5;
      this.syncCurrentStep();
      this.scrollToPreviewSection();
    } catch (e: any) {
      this.error = e?.message ? String(e.message) : "Failed to generate QR.";
      this.qrPngUrl = null;
      this.qrSvg = null;
      this.sharePayload = { ...this.sharePayload, file: null };
    } finally {
      this.busy = false;
    }
  }

  private async buildExportsForDownloadAndShare() {
    this.revokePngUrl();

    const rawPng = await this.qrStyled.getRawData("png");
    const pngBlob = await this.toBrowserBlob(rawPng, "image/png");

    if (pngBlob) {
      const file = new File([pngBlob], `qr-${this.item?.slug || "code"}.png`, {
        type: "image/png",
      });

      const pageUrl = `${location.origin}/tools/qr/${this.item?.slug || "qr"}`;

      this.sharePayload = {
        title: `${this.item?.title || "QR Code"} • SmartUtilitiesAI`,
        text:
          `✅ Your QR code is ready!\n` +
          `Type: ${this.item?.title || "QR Code"}`,
        url: pageUrl,
        file,
      };

      this.revokePngUrl();
      this._pngObjectUrl = URL.createObjectURL(pngBlob);
      this.qrPngUrl = this._pngObjectUrl;
    } else {
      this.sharePayload = { ...this.sharePayload, file: null };
      this.qrPngUrl = null;
    }

    const svgRaw = await this.qrStyled.getRawData("svg");
    const svgBlob = await this.toBrowserBlob(svgRaw, "image/svg+xml");

    if (svgBlob) {
      this.qrSvg = await svgBlob.text();
    } else {
      this.qrSvg = null;
    }
  }

  private isBlob(x: any): x is Blob {
    return typeof Blob !== "undefined" && x instanceof Blob;
  }

  private async toBrowserBlob(x: any, mime: string): Promise<Blob | null> {
    if (!x) return null;
    if (this.isBlob(x)) return x;

    const u8 =
      x instanceof ArrayBuffer
        ? new Uint8Array(x)
        : x instanceof Uint8Array
        ? x
        : typeof x?.buffer !== "undefined"
        ? new Uint8Array(x.buffer)
        : null;

    if (!u8) return null;
    return new Blob([u8], { type: mime });
  }

  downloadPng() {
    if (!this.qrPngUrl) return;
    const a = document.createElement("a");
    a.href = this.qrPngUrl;
    a.download = `qr-${this.item?.slug || "code"}.png`;
    a.click();
    this.toastMsg("PNG downloaded ✅");
  }

  downloadSvg() {
    if (!this.qrSvg) return;
    const blob = new Blob([this.qrSvg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `qr-${this.item?.slug || "code"}.svg`;
    a.click();
    URL.revokeObjectURL(url);
    this.toastMsg("SVG downloaded ✅");
  }

  async copyValue() {
    const v = this.qrValue();
    if (!v) return;
    try {
      await navigator.clipboard.writeText(v);
      this.toastMsg("Copied ✅");
    } catch {
      this.error = "Copy failed. Please copy manually from the preview panel.";
    }
  }

  resetAll() {
    this.error = "";
    this.toast = "";
    this.advanced = false;

    Object.keys(this.m).forEach((k) => (this.m[k] = ""));
    this.m.wifiSecurity = "WPA";
    this.m.eventTz = "Asia/Kuala_Lumpur";

    this.design.logoDataUrl = "";
    this.clearOutput();
  }

  private clearOutput() {
    this.revokePngUrl();
    this.qrPngUrl = null;
    this.qrSvg = null;
    this._qrValue.set("");
    this.hasGenerated = false;

    this.qrShareFile = null;
    this.sharePayload = {
      title: "SmartUtilities QR Code",
      text: "Here is my QR code generated using SmartUtilities.",
      url: location.href,
      file: null,
    };

    this.studioFileName = "";
    this.studioFileType = "none";
    this.studioSourceFile = null;

    if (this.studioBgUrl) {
      URL.revokeObjectURL(this.studioBgUrl);
      this.studioBgUrl = null;
    }
    if (this.studioPreviewUrl && this.studioPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(this.studioPreviewUrl);
    }
    this.studioPreviewUrl = null;

    this.safeClearCanvas();

    queueMicrotask(() => {
      this.initLocationMapIfNeeded(true);
      this.initEventLocationMapIfNeeded(true);
    });

    this.currentStep = this.canGenerate() ? 2 : 1;
  }

  private safeClearCanvas() {
    if (this.qrCanvas?.nativeElement) this.qrCanvas.nativeElement.innerHTML = "";
    if (this.qrCanvasMobile?.nativeElement) this.qrCanvasMobile.nativeElement.innerHTML = "";
  }

  private revokePngUrl() {
    if (this._pngObjectUrl) {
      URL.revokeObjectURL(this._pngObjectUrl);
      this._pngObjectUrl = null;
    }
  }

  private toastMsg(msg: string) {
    this.toast = msg;
    window.clearTimeout((this as any)._t);
    (this as any)._t = window.setTimeout(() => (this.toast = ""), 1600);
  }

  private cleanText(v: any): string {
    return String(v ?? "").trim();
  }

  private normalizeUrl(v: any): string {
    const s = this.cleanText(v);
    if (!s) return "";
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(s)) return s;
    if (/^(mailto:|tel:|upi:|sms:)/i.test(s)) return s;
    return `https://${s}`;
  }

  private normalizePhone(v: any): string {
    const s = this.cleanText(v);
    if (!s) return "";
    return s.replace(/[^\d]/g, "");
  }

  private cleanPhoneForVCard(v: any): string {
    const s = this.cleanText(v);
    if (!s) return "";
    if (s.startsWith("+")) return "+" + s.slice(1).replace(/[^\d]/g, "");
    return s.replace(/[^\d]/g, "");
  }

  private escapeWifi(s: string): string {
    return String(s || "").replace(/([\\;,:"])/g, "\\$1");
  }

  private vcardEscape(s: string): string {
    return String(s || "")
      .replace(/\\/g, "\\\\")
      .replace(/\n/g, "\\n")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,");
  }

  private vcardNFromFullName(full: string): string {
    const clean = String(full || "").trim();
    if (!clean) return ";;;;";
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return `${parts[0]};;;;`;
    const family = parts[parts.length - 1];
    const given = parts.slice(0, parts.length - 1).join(" ");
    return `${family};${given};;;`;
  }

  private icsEscape(s: string): string {
    return String(s || "")
      .replace(/\\/g, "\\\\")
      .replace(/\n/g, "\\n")
      .replace(/,/g, "\\,")
      .replace(/;/g, "\\;");
  }

  private async blobToImageBitmap(blob: Blob): Promise<ImageBitmap> {
    if ("createImageBitmap" in window) {
      return await createImageBitmap(blob);
    }

    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = url;
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = () => rej(new Error("Failed to load image"));
      });
      // @ts-ignore
      return await createImageBitmap(img);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  private async buildPosterPng(qrPngBlob: Blob): Promise<Blob> {
    const label = (this.design?.labelPos === "below" ? this.design?.labelText || "" : "").trim();
    const caption = (this.design?.captionText || "").trim();

    const qrBmp = await this.blobToImageBitmap(qrPngBlob);

    const pad = 24;
    const cardPad = 18;
    const gap = 10;

    const qrW = qrBmp.width;
    const qrH = qrBmp.height;

    const labelH = label ? 22 : 0;
    const captionH = caption ? 22 : 0;

    const cardW = Math.max(qrW + cardPad * 2, 360);
    const cardH = cardPad * 2 + qrH + (labelH ? gap + labelH : 0) + (captionH ? 6 + captionH : 0);

    const outW = cardW + pad * 2;
    const outH = cardH + pad * 2;

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;

    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas not supported");

    ctx.fillStyle = "#0B1220";
    ctx.fillRect(0, 0, outW, outH);

    const cardX = pad;
    const cardY = pad;

    ctx.save();
    const baseLabel = (this.item?.title || "QR Code").trim();
    const typeLabel =
      this.item?.slug === "upi" && this.upiProviderName
        ? `${baseLabel} • ${this.upiProviderName}`
        : baseLabel;

    ctx.font = "700 14px system-ui, -apple-system, Segoe UI, Roboto, Arial";
    ctx.fillStyle = "rgba(148,163,184,.9)";
    ctx.textAlign = "center";
    ctx.fillText(typeLabel, outW / 2, 18);

    ctx.shadowColor = "rgba(0,0,0,.35)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle =
      this.design?.frame === "glow" ? "rgba(255,255,255,.08)" : "rgba(255,255,255,.06)";
    this.roundRect(ctx, cardX, cardY, cardW, cardH, 18);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = this.design?.bg || "#ffffff";
    this.roundRect(ctx, cardX + 10, cardY + 10, cardW - 20, cardH - 20, 14);
    ctx.fill();

    const qrX = cardX + (cardW - qrW) / 2;
    let y = cardY + 10 + cardPad;

    ctx.drawImage(qrBmp, qrX, y);
    y += qrH + gap;

    ctx.fillStyle = this.design?.fg || "#111827";
    ctx.textAlign = "center";

    if (label) {
      ctx.font = "700 16px system-ui, -apple-system, Segoe UI, Roboto, Arial";
      ctx.fillText(label, cardX + cardW / 2, y + 16);
      y += labelH;
    }

    if (caption) {
      ctx.font = "600 13px system-ui, -apple-system, Segoe UI, Roboto, Arial";
      ctx.fillStyle = "rgba(71,85,105,.95)";
      ctx.fillText(caption, cardX + cardW / 2, y + 14);
    }

    const footerH = 34;

    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = "rgba(2,6,23,.55)";
    this.roundRect(ctx, 12, outH - footerH - 10, outW - 24, footerH, 12);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(22, outH - footerH - 10, outW - 44, 1);
    ctx.restore();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 12px system-ui, -apple-system, Segoe UI, Roboto, Arial";
    ctx.fillStyle = "rgba(226,232,240,.95)";
    ctx.fillText("SmartUtilitiesAI", outW / 2, outH - footerH / 2 - 10);

    ctx.font = "600 11px system-ui, -apple-system, Segoe UI, Roboto, Arial";
    ctx.fillStyle = "rgba(148,163,184,.95)";
    ctx.fillText("Fast • Privacy-first • Runs in your browser", outW / 2, outH - 11);

    const outBlob: Blob = await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Failed to export PNG"))), "image/png");
    });

    return outBlob;
  }

  private initLocationMapIfNeeded(force = false) {
  if (!this.viewReady) return;
  if (this.item?.slug !== "location") return;

  const host = this.locMap?.nativeElement;
  if (!host) {
    requestAnimationFrame(() => this.initLocationMapIfNeeded(force));
    return;
  }

  const ensureVisibleAndBuild = () => {
    const rect = host.getBoundingClientRect();
    const hasSize = rect.width > 40 && rect.height > 40;

    if (!hasSize) {
      requestAnimationFrame(() => this.initLocationMapIfNeeded(force));
      return;
    }

    if (this._map && !force) {
      setTimeout(() => this._map?.invalidateSize(), 0);
      setTimeout(() => this._map?.invalidateSize(), 180);
      requestAnimationFrame(() => this._map?.invalidateSize());
      return;
    }

    if (this._map && force) {
      this._map.off();
      this._map.remove();
      this._map = null;
      this._marker = null;
    }

    host.innerHTML = "";

    const fallbackCenter: L.LatLngExpression = [3.139, 101.6869];

    this._map = L.map(host, {
      zoomControl: true,
      attributionControl: true,
      preferCanvas: true,
    }).setView(fallbackCenter, 13);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(this._map);

    this._marker = L.marker(fallbackCenter, { draggable: true }).addTo(this._map);

    this._map.on("click", (e: L.LeafletMouseEvent) => {
      const lat = e.latlng?.lat;
      const lon = e.latlng?.lng;
      if (typeof lat === "number" && typeof lon === "number") {
        this.setMarker(lat, lon);
        this.reverseGeocode(lat, lon);
      }
    });

    this._marker.on("dragend", () => {
      const p = this._marker?.getLatLng();
      if (p) this.reverseGeocode(p.lat, p.lng);
    });

    const invalidate = () => this._map?.invalidateSize();
    setTimeout(invalidate, 0);
    setTimeout(invalidate, 120);
    setTimeout(invalidate, 320);
    requestAnimationFrame(invalidate);

    const existingAddress = String(this.m.address || "").trim();
    if (existingAddress) {
      this.locQuery = existingAddress;
      this.geocode(existingAddress, true);
    }
  };

  if (typeof IntersectionObserver !== "undefined") {
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting || e.intersectionRatio > 0);
        if (visible) {
          io.disconnect();
          ensureVisibleAndBuild();
        }
      },
      { threshold: 0.01 }
    );

    io.observe(host);

    setTimeout(() => {
      io.disconnect();
      ensureVisibleAndBuild();
    }, 500);
  } else {
    ensureVisibleAndBuild();
  }
}

  private setMarker(lat: number, lon: number) {
    if (!this._map || !this._marker) return;
    this._marker.setLatLng([lat, lon]);
    this._map.setView([lat, lon], Math.max(this._map.getZoom(), 15));
  }

  onLocQueryChange(v: string) {
    this.locQuery = v;

    window.clearTimeout(this._locTimer);
    this._locTimer = window.setTimeout(() => {
      const q = (this.locQuery || "").trim();
      if (q.length < 3) {
        this.locSuggestions = [];
        return;
      }
      this.geocode(q);
    }, 450);
  }

  onAddressManualChange(v: string) {
    this.m.address = v;
    this.onInputChange();

    const q = (v || "").trim();
    if (q.length >= 4) {
      window.clearTimeout(this._locTimer);
      this._locTimer = window.setTimeout(() => this.geocode(q, false), 550);
    }
  }

  private async geocode(q: string, pickFirst = false) {
    try {
      this.locBusy = true;

      const url =
        "https://nominatim.openstreetmap.org/search?format=json&limit=5&q=" +
        encodeURIComponent(q);

      const res = await fetch(url, {
        headers: { Accept: "application/json", "Accept-Language": "en" },
      });

      const arr = (await res.json()) as Array<any>;
      this.locSuggestions = (arr || []).map((x) => ({
        display_name: String(x.display_name || ""),
        lat: String(x.lat || ""),
        lon: String(x.lon || ""),
      }));

      if (pickFirst && this.locSuggestions.length) {
        this.selectLocSuggestion(this.locSuggestions[0]);
      }
    } catch {
      this.locSuggestions = [];
    } finally {
      this.locBusy = false;
    }
  }

  selectLocSuggestion(s: { display_name: string; lat: string; lon: string }) {
    const lat = Number(s.lat);
    const lon = Number(s.lon);

    this.m.address = s.display_name;
    this.onInputChange();

    if (!isNaN(lat) && !isNaN(lon)) {
      this.setMarker(lat, lon);
    }

    this.locQuery = s.display_name;
    this.locSuggestions = [];
  }

  private async reverseGeocode(lat: number, lon: number) {
    try {
      this.locBusy = true;

      const url =
        "https://nominatim.openstreetmap.org/reverse?format=json&lat=" +
        encodeURIComponent(String(lat)) +
        "&lon=" +
        encodeURIComponent(String(lon));

      const res = await fetch(url, {
        headers: { Accept: "application/json", "Accept-Language": "en" },
      });

      const data = await res.json();
      const name = String(data?.display_name || "").trim();

      if (name) {
        this.m.address = name;
        this.locQuery = name;
        this.onInputChange();
      }
    } catch {
      // ignore
    } finally {
      this.locBusy = false;
    }
  }

  async useMyLocation() {
    if (!("geolocation" in navigator)) {
      this.toastMsg("Location not supported on this device.");
      return;
    }

    this.locBusy = true;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.locBusy = false;
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        this.setMarker(lat, lon);
        this.reverseGeocode(lat, lon);
      },
      () => {
        this.locBusy = false;
        this.toastMsg("Permission denied or unable to fetch location.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  private initEventLocationMapIfNeeded(force = false) {
    if (!this.viewReady) return;
    if (this.item?.slug !== "event") return;
    if (!this.eventLocMap?.nativeElement) return;

    if (this._eventMap && !force) return;

    if (this._eventMap && force) {
      this._eventMap.remove();
      this._eventMap = null;
      this._eventMarker = null;
    }

    const center: L.LatLngExpression = [3.139, 101.6869];
    this.eventLocMap.nativeElement.innerHTML = "";

    this._eventMap = L.map(this.eventLocMap.nativeElement, {
      zoomControl: true,
      attributionControl: true,
    }).setView(center, 13);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(this._eventMap);

    setTimeout(() => this._eventMap?.invalidateSize(), 0);
    setTimeout(() => this._eventMap?.invalidateSize(), 250);
    requestAnimationFrame(() => this._eventMap?.invalidateSize());

    this._eventMarker = L.marker(center, { draggable: true }).addTo(this._eventMap);

    this._eventMap.on("click", (e: any) => {
      const lat = e?.latlng?.lat;
      const lon = e?.latlng?.lng;
      if (typeof lat === "number" && typeof lon === "number") {
        this.setEventMarker(lat, lon);
        this.reverseGeocodeEvent(lat, lon);
      }
    });

    this._eventMarker.on("dragend", () => {
      const p = this._eventMarker?.getLatLng();
      if (p) this.reverseGeocodeEvent(p.lat, p.lng);
    });

    if ((this.m.eventLocation || "").trim()) {
      this.eventLocQuery = this.m.eventLocation;
      this.geocodeEvent(this.eventLocQuery, true);
    }
  }

  private setEventMarker(lat: number, lon: number) {
    if (!this._eventMap || !this._eventMarker) return;
    this._eventMarker.setLatLng([lat, lon]);
    this._eventMap.setView([lat, lon], Math.max(this._eventMap.getZoom(), 15));
  }

  onEventLocQueryChange(v: string) {
    this.eventLocQuery = v;

    window.clearTimeout(this._eventLocTimer);
    this._eventLocTimer = window.setTimeout(() => {
      const q = (this.eventLocQuery || "").trim();
      if (q.length < 3) {
        this.eventLocSuggestions = [];
        return;
      }
      this.geocodeEvent(q);
    }, 450);
  }

  onEventAddressManualChange(v: string) {
    this.m.eventLocation = v;
    this.onInputChange();

    const q = (v || "").trim();
    if (q.length >= 4) {
      window.clearTimeout(this._eventLocTimer);
      this._eventLocTimer = window.setTimeout(() => this.geocodeEvent(q, false), 550);
    }
  }

  private async geocodeEvent(q: string, pickFirst = false) {
    try {
      this.eventLocBusy = true;

      const url =
        "https://nominatim.openstreetmap.org/search?format=json&limit=5&q=" +
        encodeURIComponent(q);

      const res = await fetch(url, {
        headers: { Accept: "application/json", "Accept-Language": "en" },
      });

      const arr = (await res.json()) as Array<any>;
      this.eventLocSuggestions = (arr || []).map((x) => ({
        display_name: String(x.display_name || ""),
        lat: String(x.lat || ""),
        lon: String(x.lon || ""),
      }));

      if (pickFirst && this.eventLocSuggestions.length) {
        this.selectEventLocSuggestion(this.eventLocSuggestions[0]);
      }
    } catch {
      this.eventLocSuggestions = [];
    } finally {
      this.eventLocBusy = false;
    }
  }

  selectEventLocSuggestion(s: { display_name: string; lat: string; lon: string }) {
    const lat = Number(s.lat);
    const lon = Number(s.lon);

    this.m.eventLocation = s.display_name;
    this.onInputChange();

    if (!isNaN(lat) && !isNaN(lon)) {
      this.setEventMarker(lat, lon);
    }

    this.eventLocQuery = s.display_name;
    this.eventLocSuggestions = [];
  }

  private async reverseGeocodeEvent(lat: number, lon: number) {
    try {
      this.eventLocBusy = true;

      const url =
        "https://nominatim.openstreetmap.org/reverse?format=json&lat=" +
        encodeURIComponent(String(lat)) +
        "&lon=" +
        encodeURIComponent(String(lon));

      const res = await fetch(url, {
        headers: { Accept: "application/json", "Accept-Language": "en" },
      });

      const data = await res.json();
      const name = String(data?.display_name || "").trim();

      if (name) {
        this.m.eventLocation = name;
        this.eventLocQuery = name;
        this.onInputChange();
      }
    } catch {
      // ignore
    } finally {
      this.eventLocBusy = false;
    }
  }

  async useMyLocationForEvent() {
    if (!("geolocation" in navigator)) {
      this.toastMsg("Location not supported on this device.");
      return;
    }

    this.eventLocBusy = true;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.eventLocBusy = false;
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        this.setEventMarker(lat, lon);
        this.reverseGeocodeEvent(lat, lon);
      },
      () => {
        this.eventLocBusy = false;
        this.toastMsg("Permission denied or unable to fetch location.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  async onStudioFilePick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.studioFileName = file.name;
    this.studioSourceFile = file;

    if (this.studioBgUrl) {
      URL.revokeObjectURL(this.studioBgUrl);
      this.studioBgUrl = null;
    }

    if (this.studioPreviewUrl && this.studioPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(this.studioPreviewUrl);
    }
    this.studioPreviewUrl = null;

    if (file.type.startsWith("image/")) {
      this.studioFileType = "image";
      this.studioBgUrl = URL.createObjectURL(file);
      this.studioPreviewUrl = this.studioBgUrl;

      setTimeout(() => {
        this.fitQrInsideStage();
        this.placeQrPreset("bottom-right");
      }, 60);

      this.currentStep = 6;
      this.syncCurrentStep();
      return;
    }

    if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
      this.studioFileType = "pdf";
      await this.renderPdfFirstPage(file);

      setTimeout(() => {
        this.fitQrInsideStage();
        this.placeQrPreset("bottom-right");
      }, 60);

      this.currentStep = 6;
      this.syncCurrentStep();
      return;
    }

    this.studioFileType = "none";
    this.toastMsg("Please upload an image or PDF file.");
  }

  private async renderPdfFirstPage(file: File) {
    const arr = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arr });
    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(1);

    const viewport = page.getViewport({ scale: 1.5 });
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas not supported");

    canvas.width = viewport.width;
    canvas.height = viewport.height;

    await page.render({
      canvasContext: ctx,
      viewport,
    }).promise;

    this.studioPreviewUrl = canvas.toDataURL("image/png");
  }

  placeQrPreset(pos: PlacePreset) {
    const stage = this.composeStage?.nativeElement;
    if (!stage) return;

    const pad = 18;
    const sw = stage.clientWidth || 600;
    const sh = stage.clientHeight || 420;

    switch (pos) {
      case "top-left":
        this.studio.x = pad;
        this.studio.y = pad;
        break;
      case "top-right":
        this.studio.x = Math.max(pad, sw - this.studio.w - pad);
        this.studio.y = pad;
        break;
      case "center":
        this.studio.x = Math.max(pad, Math.floor((sw - this.studio.w) / 2));
        this.studio.y = Math.max(pad, Math.floor((sh - this.studio.h) / 2));
        break;
      case "bottom-left":
        this.studio.x = pad;
        this.studio.y = Math.max(pad, sh - this.studio.h - pad);
        break;
      case "bottom-right":
        this.studio.x = Math.max(pad, sw - this.studio.w - pad);
        this.studio.y = Math.max(pad, sh - this.studio.h - pad);
        break;
    }
  }

  async downloadPlacedFile() {
    if (!this.studioSourceFile || !this.qrPngUrl) {
      this.toastMsg("Upload a file and generate QR first.");
      return;
    }

    if (this.studioFileType === "image") {
      await this.downloadPlacedImageFile();
      return;
    }

    if (this.studioFileType === "pdf") {
      await this.downloadPlacedPdfFile();
      return;
    }

    this.toastMsg("Unsupported file type.");
  }

  private async downloadPlacedImageFile() {
    if (!this.studioPreviewUrl || !this.qrPngUrl) {
      this.toastMsg("Upload an image and generate QR first.");
      return;
    }

    const canvas = this.composeCanvas?.nativeElement;
    const stage = this.composeStage?.nativeElement;
    if (!canvas || !stage) return;

    const bg = await this.loadImage(this.studioPreviewUrl);
    const qr = await this.loadImage(this.qrPngUrl);

    const rectW = stage.clientWidth || 800;
    const rectH = stage.clientHeight || 600;

    canvas.width = rectW;
    canvas.height = rectH;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, rectW, rectH);
    ctx.drawImage(bg, 0, 0, rectW, rectH);
    ctx.drawImage(qr, this.studio.x, this.studio.y, this.studio.w, this.studio.h);

    const blob: Blob = await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Failed to export"))), "image/png");
    });

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `qr-placed-${this.item?.slug || "design"}.png`;
    a.click();
    URL.revokeObjectURL(url);

    this.toastMsg("Final image downloaded ✅");
  }

  private async downloadPlacedPdfFile() {
    if (!this.studioSourceFile || !this.qrPngUrl || !this.composeStage?.nativeElement) return;

    const pdfBytes = await this.studioSourceFile.arrayBuffer();
    const pdfDoc = await PDFDocument.load(pdfBytes);

    const page = pdfDoc.getPages()[0];
    const pngBytes = await fetch(this.qrPngUrl).then((r) => r.arrayBuffer());
    const pngImage = await pdfDoc.embedPng(pngBytes);

    const stage = this.composeStage.nativeElement;
    const stageW = stage.clientWidth || 800;
    const stageH = stage.clientHeight || 600;

    const pageW = page.getWidth();
    const pageH = page.getHeight();

    const xRatio = pageW / stageW;
    const yRatio = pageH / stageH;

    const pdfX = this.studio.x * xRatio;
    const pdfW = this.studio.w * xRatio;
    const pdfH = this.studio.h * yRatio;
    const pdfY = pageH - (this.studio.y * yRatio + pdfH);

    page.drawImage(pngImage, {
      x: pdfX,
      y: pdfY,
      width: pdfW,
      height: pdfH,
    });

    const outBytes = await pdfDoc.save();
    const blob = new Blob([outBytes], { type: "application/pdf" });

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `qr-placed-${this.item?.slug || "design"}.pdf`;
    a.click();
    URL.revokeObjectURL(url);

    this.toastMsg("Final PDF downloaded ✅");
  }

  async downloadPreviewPng() {
    if (!this.studioPreviewUrl || !this.qrPngUrl) return;
    await this.downloadPlacedImageFile();
  }

  private fitQrInsideStage() {
    const stage = this.composeStage?.nativeElement;
    if (!stage) return;

    const sw = stage.clientWidth || 600;
    const sh = stage.clientHeight || 420;

    const size = Math.max(120, Math.min(220, Math.floor(Math.min(sw, sh) * 0.28)));

    this.studio.w = size;
    this.studio.h = size;
    this.studio.x = Math.max(16, Math.floor((sw - size) / 2));
    this.studio.y = Math.max(16, Math.floor((sh - size) / 2));
  }

  startDragQr(ev: MouseEvent) {
    if (!this.qrPngUrl || !this.studioPreviewUrl) return;
    ev.preventDefault();

    this.studio.dragging = true;
    this.studio.startX = ev.clientX;
    this.studio.startY = ev.clientY;
    this.studio.startLeft = this.studio.x;
    this.studio.startTop = this.studio.y;
  }

  startResizeQr(ev: MouseEvent) {
    ev.preventDefault();
    ev.stopPropagation();

    this.studio.resizing = true;
    this.studio.startX = ev.clientX;
    this.studio.startY = ev.clientY;
    this.studio.startW = this.studio.w;
    this.studio.startH = this.studio.h;
  }

  @HostListener("window:mousemove", ["$event"])
  onStudioMouseMove(ev: MouseEvent) {
    const stage = this.composeStage?.nativeElement;
    if (!stage) return;

    if (this.studio.dragging) {
      const dx = ev.clientX - this.studio.startX;
      const dy = ev.clientY - this.studio.startY;

      const maxX = Math.max(0, stage.clientWidth - this.studio.w);
      const maxY = Math.max(0, stage.clientHeight - this.studio.h);

      this.studio.x = Math.max(0, Math.min(maxX, this.studio.startLeft + dx));
      this.studio.y = Math.max(0, Math.min(maxY, this.studio.startTop + dy));
    }

    if (this.studio.resizing) {
      const dx = ev.clientX - this.studio.startX;
      const next = Math.max(90, Math.min(420, this.studio.startW + dx));
      this.studio.w = next;
      this.studio.h = next;

      const maxX = Math.max(0, stage.clientWidth - this.studio.w);
      const maxY = Math.max(0, stage.clientHeight - this.studio.h);

      this.studio.x = Math.min(this.studio.x, maxX);
      this.studio.y = Math.min(this.studio.y, maxY);
    }
  }

  @HostListener("window:mouseup")
  endStudioDrag() {
    this.studio.dragging = false;
    this.studio.resizing = false;
  }

  async downloadComposedImage() {
    await this.downloadPlacedImageFile();
  }

  private loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Image load failed"));
      img.src = src;
    });
  }
  setStudioQrSize(next: number) {
  const stage = this.composeStage?.nativeElement;
  const safe = Math.max(90, Math.min(420, Number(next) || 180));

  this.studio.w = safe;
  this.studio.h = safe;

  if (stage) {
    const maxX = Math.max(0, stage.clientWidth - this.studio.w);
    const maxY = Math.max(0, stage.clientHeight - this.studio.h);
    this.studio.x = Math.min(this.studio.x, maxX);
    this.studio.y = Math.min(this.studio.y, maxY);
  }
}

get studioQrSizePercent(): number {
  const stage = this.composeStage?.nativeElement;
  if (!stage) return 0;
  return Math.round((this.studio.w / stage.clientWidth) * 100);
}

nudgeQr(dx: number, dy: number) {
  const stage = this.composeStage?.nativeElement;
  if (!stage) return;

  const maxX = Math.max(0, stage.clientWidth - this.studio.w);
  const maxY = Math.max(0, stage.clientHeight - this.studio.h);

  this.studio.x = Math.max(0, Math.min(maxX, this.studio.x + dx));
  this.studio.y = Math.max(0, Math.min(maxY, this.studio.y + dy));
}

startResizeQrTouch(ev: TouchEvent) {
  ev.preventDefault();
  ev.stopPropagation();

  const t = ev.touches?.[0];
  if (!t) return;

  this.studio.resizing = true;
  this.studio.startX = t.clientX;
  this.studio.startY = t.clientY;
  this.studio.startW = this.studio.w;
  this.studio.startH = this.studio.h;
}

startDragQrTouch(ev: TouchEvent) {
  if (!this.qrPngUrl || !this.studioPreviewUrl) return;

  const t = ev.touches?.[0];
  if (!t) return;

  this.studio.dragging = true;
  this.studio.startX = t.clientX;
  this.studio.startY = t.clientY;
  this.studio.startLeft = this.studio.x;
  this.studio.startTop = this.studio.y;
}

@HostListener("window:touchmove", ["$event"])
onStudioTouchMove(ev: TouchEvent) {
  const stage = this.composeStage?.nativeElement;
  const t = ev.touches?.[0];
  if (!stage || !t) return;

  if (this.studio.dragging) {
    const dx = t.clientX - this.studio.startX;
    const dy = t.clientY - this.studio.startY;

    const maxX = Math.max(0, stage.clientWidth - this.studio.w);
    const maxY = Math.max(0, stage.clientHeight - this.studio.h);

    this.studio.x = Math.max(0, Math.min(maxX, this.studio.startLeft + dx));
    this.studio.y = Math.max(0, Math.min(maxY, this.studio.startTop + dy));
  }

  if (this.studio.resizing) {
    const dx = t.clientX - this.studio.startX;
    const next = Math.max(90, Math.min(420, this.studio.startW + dx));
    this.studio.w = next;
    this.studio.h = next;

    const maxX = Math.max(0, stage.clientWidth - this.studio.w);
    const maxY = Math.max(0, stage.clientHeight - this.studio.h);

    this.studio.x = Math.min(this.studio.x, maxX);
    this.studio.y = Math.min(this.studio.y, maxY);
  }
}

@HostListener("window:touchend")
endStudioTouch() {
  this.studio.dragging = false;
  this.studio.resizing = false;
}
openMobilePreviewSheet() {
  if (!this.qrPngUrl) return;
  this.mobilePreviewSheetOpen = true;
  document.body.classList.add("qr-mobile-preview-open");
}

closeMobilePreviewSheet(silent = false) {
  this.mobilePreviewSheetOpen = false;
  document.body.classList.remove("qr-mobile-preview-open");
  if (!silent) {
    this.syncCurrentStep();
  }
}

@HostListener("document:keydown.escape")
onPreviewEscape() {
  if (this.mobilePreviewSheetOpen) {
    this.closeMobilePreviewSheet();
  }
}

onDesignToggle(checked: boolean) {
  this.showDesign = !!checked;

  if (this.showDesign) {
    this.refreshStyledQr(true);
  }
}
private scheduleMapRefresh() {
  this.zone.onStable.pipe(take(1)).subscribe(() => {
    requestAnimationFrame(() => {
      setTimeout(() => {
        this._map?.invalidateSize(true);
        this._eventMap?.invalidateSize(true);
      }, 120);

      setTimeout(() => {
        this._map?.invalidateSize(true);
        this._eventMap?.invalidateSize(true);
      }, 420);
    });
  });
}
}