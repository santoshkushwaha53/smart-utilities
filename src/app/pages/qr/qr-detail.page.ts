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
import { PDFJS_WORKER_SRC } from "../../core/pdf/pdfjs-worker";

(pdfjsLib as any).GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;

type WorkerFriendly = string;
type PlacePreset = "top-left" | "top-right" | "center" | "bottom-left" | "bottom-right";
type StudioMockupId =
  | "cup"
  | "car"
  | "tv"
  | "placard"
  | "hoarding"
  | "shirt"
  | "shopping-bag"
  | "table-tent"
  | "heart-frame"
  | "couple-frame"
  | "invitation-card"
  | "phone-mockup"
  | "wedding-card"
  | "polaroid";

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
  @ViewChild("templateSlider", { read: ElementRef }) templateSlider?: ElementRef<HTMLDivElement>;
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
    labelPos: "up" as "up" | "down",
    captionText: "",
  };

  qrShareFile: File | null = null;
  private liveSyncTimer: number | null = null;
  private liveSyncSeq = 0;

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
      category: "minimal",
      previewMode: "card",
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
      category: "business",
      previewMode: "card",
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
      category: "cute",
      previewMode: "sticker",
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
      category: "business",
      previewMode: "card",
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
      category: "business",
      previewMode: "card",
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
    {
      id: "wedding",
      name: "Wedding Invite",
      desc: "Romantic invitation card frame",
      category: "romantic",
      previewMode: "portrait",
      thumbLabel: "💍",
      needsLogo: false,
      fg: "#7c2d12",
      bg: "#fffaf5",
      dots: "classy-rounded",
      cornerSquare: "extra-rounded",
      cornerDot: "dot",
      frame: "soft",
      label: "Scan for RSVP",
      caption: "With love, from our family to yours",
      labelPos: "up",
    },
    {
      id: "shop-pay",
      name: "Shop Payment",
      desc: "Counter-ready payment stand",
      category: "business",
      previewMode: "card",
      thumbLabel: "💳",
      needsLogo: false,
      fg: "#0f172a",
      bg: "#ffffff",
      dots: "rounded",
      cornerSquare: "square",
      cornerDot: "dot",
      frame: "bold",
      label: "Pay here",
      caption: "Fast checkout for in-store customers",
      labelPos: "down",
    },
    {
      id: "cute-sticker",
      name: "Cute Sticker",
      desc: "Playful sticker with a friendly feel",
      category: "cute",
      previewMode: "sticker",
      thumbLabel: "🌟",
      needsLogo: false,
      fg: "#111827",
      bg: "#fffef7",
      dots: "rounded",
      cornerSquare: "extra-rounded",
      cornerDot: "dot",
      frame: "glow",
      label: "Scan me!",
      caption: "Tap in for the good stuff",
      labelPos: "up",
    },
    {
      id: "menu-card",
      name: "Menu Card",
      desc: "Elegant restaurant table card",
      category: "business",
      previewMode: "playing-card",
      thumbLabel: "🍽️",
      needsLogo: false,
      fg: "#111827",
      bg: "#ffffff",
      dots: "classy-rounded",
      cornerSquare: "extra-rounded",
      cornerDot: "dot",
      frame: "soft",
      label: "Scan for menu",
      caption: "For dine-in customers only",
      labelPos: "up",
    },
    {
      id: "gift-tag",
      name: "Gift Tag",
      desc: "Ribbon-style premium print sticker",
      category: "gift-card",
      previewMode: "sticker",
      thumbLabel: "🎁",
      needsLogo: false,
      fg: "#111827",
      bg: "#fffdfa",
      dots: "classy-rounded",
      cornerSquare: "extra-rounded",
      cornerDot: "dot",
      frame: "soft",
      label: "A surprise inside",
      caption: "Scan to open your gift message",
      labelPos: "down",
    },
    {
      id: "coffee-pass",
      name: "Coffee Cup",
      desc: "Cafe-ready takeaway order frame",
      category: "mug-cup",
      previewMode: "mug",
      thumbLabel: "☕",
      needsLogo: false,
      fg: "#2b2118",
      bg: "#fffaf2",
      dots: "rounded",
      cornerSquare: "extra-rounded",
      cornerDot: "dot",
      frame: "soft",
      label: "Scan for order",
      caption: "Hot deals and cafe rewards",
      labelPos: "down",
    },
    {
      id: "ticket-stub",
      name: "Ticket Stub",
      desc: "Event ticket frame made for print",
      category: "festival",
      previewMode: "playing-card",
      thumbLabel: "🎟️",
      needsLogo: false,
      fg: "#111827",
      bg: "#ffffff",
      dots: "rounded",
      cornerSquare: "square",
      cornerDot: "dot",
      frame: "bold",
      label: "Scan for entry",
      caption: "Present this pass at the gate",
      labelPos: "up",
    },
    {
      id: "portrait-heart",
      name: "Portrait Heart",
      desc: "Soft heart portrait composition for greeting cards",
      category: "portrait",
      previewMode: "portrait",
      thumbLabel: "💗",
      needsLogo: false,
      fg: "#1f2937",
      bg: "#fff7fb",
      dots: "classy-rounded",
      cornerSquare: "extra-rounded",
      cornerDot: "dot",
      frame: "soft",
      label: "Scan this from my heart",
      caption: "A little moment made just for you",
      labelPos: "down",
    },
    {
      id: "playing-card",
      name: "Playing Card",
      desc: "Collector-style reveal card with a bold center QR",
      category: "playing-card",
      previewMode: "playing-card",
      thumbLabel: "🂡",
      needsLogo: false,
      fg: "#111827",
      bg: "#fffdf8",
      dots: "rounded",
      cornerSquare: "square",
      cornerDot: "dot",
      frame: "bold",
      label: "Open the card",
      caption: "Scan for your reveal",
      labelPos: "up",
    },
    {
      id: "polaroid",
      name: "Polaroid Note",
      desc: "Tape, shadow, and handwritten-style mini memory card",
      category: "cute",
      previewMode: "card",
      thumbLabel: "📷",
      needsLogo: false,
      fg: "#334155",
      bg: "#ffffff",
      dots: "rounded",
      cornerSquare: "extra-rounded",
      cornerDot: "dot",
      frame: "soft",
      label: "A tiny memory",
      caption: "Scan for the full story",
      labelPos: "down",
    },
    {
      id: "sticker-sheet",
      name: "Sticker Sheet",
      desc: "Print-friendly repeated mini stickers on one page",
      category: "sticker-sheet",
      previewMode: "sticker-sheet",
      thumbLabel: "🧷",
      needsLogo: false,
      fg: "#111827",
      bg: "#ffffff",
      dots: "rounded",
      cornerSquare: "extra-rounded",
      cornerDot: "dot",
      frame: "soft",
      label: "Scan me",
      caption: "Peel, stick, share",
      labelPos: "down",
    },
  ];

  selectedTemplateId = "clean";
  selectedTemplateCategory = "all";
  previewMode: "phone" | "card" | "sticker" | "portrait" | "mug" | "playing-card" | "sticker-sheet" = "phone";
  printConfig = {
    mode: "single" as "single" | "multiple" | "sticker-sheet" | "a4" | "postcard" | "card",
    copies: 1,
    orientation: "portrait" as "portrait" | "landscape",
    margin: 12,
    padding: 16,
    printSafeBackground: true,
    hideUiForPrint: true,
  };
  designerMeta = {
    title: "",
    subtitle: "",
    cta: "Scan me",
    emoji: "✨",
    icon: "heart",
    handwrite: false,
  };
  templateCategories = [
    { id: "all", label: "All Studio" },
    { id: "romantic", label: "Romantic" },
    { id: "cute", label: "Cute" },
    { id: "minimal", label: "Minimal" },
    { id: "gift-card", label: "Gift Card" },
    { id: "portrait", label: "Portrait QR" },
    { id: "mug-cup", label: "Mug / Cup QR" },
    { id: "playing-card", label: "Playing Card" },
    { id: "sticker-sheet", label: "Sticker Sheet" },
    { id: "festival", label: "Festival / Greeting" },
    { id: "business", label: "Business Elegant" },
  ];
  previewModes = [
    { id: "phone", label: "Phone" },
    { id: "card", label: "Card" },
    { id: "sticker", label: "Sticker" },
    { id: "portrait", label: "Portrait Art" },
    { id: "mug", label: "Mug" },
    { id: "playing-card", label: "Playing Card" },
    { id: "sticker-sheet", label: "Sticker Sheet" },
  ] as const;
  trustChips = [
    "Privacy-first QR design",
    "Print-ready, stylish, instant",
    "Runs in your browser",
    "Fast, creative, shareable",
  ];
  studioStoryCards = [
    {
      title: "Romantic QR Cards",
      body: "Turn a simple link into a keepsake card with soft messages, elegant frames, and greeting-card energy.",
    },
    {
      title: "Gift & Surprise Moments",
      body: "Design QR tags for flowers, parcels, return gifts, and reveals people will actually want to keep.",
    },
    {
      title: "Cafe, Menu & Table Print",
      body: "Create cup mockups, menu cards, and elegant table-tent layouts that feel ready for real spaces.",
    },
  ];

  get selectedTemplateName(): string {
    return this.qrTemplates.find((t) => t.id === this.selectedTemplateId)?.name || this.selectedTemplateId;
  }

  get filteredTemplates() {
    if (this.selectedTemplateCategory === "all") return this.qrTemplates;
    return this.qrTemplates.filter((t: any) => t.category === this.selectedTemplateCategory);
  }

  get activeTemplate(): any {
    return this.qrTemplates.find((t: any) => t.id === this.selectedTemplateId) || this.qrTemplates[0];
  }

  get previewTitle(): string {
    return this.designerMeta.title.trim() || this.activeTemplate?.name || this.item?.title || "QR Story";
  }

  get previewSubtitle(): string {
    return this.designerMeta.subtitle.trim() || this.activeTemplate?.caption || "Create beautiful scannable moments";
  }

  get previewCta(): string {
    return this.designerMeta.cta.trim() || this.design.labelText.trim() || "Scan me";
  }

  get decorativeGlyph(): string {
    const map: Record<string, string> = {
      heart: "♥",
      spark: "✦",
      flower: "✿",
      gift: "🎁",
      cup: "☕",
      card: "♠",
    };
    return map[this.designerMeta.icon] || "✦";
  }

  get sheetCopies() {
    return Array.from({ length: Math.max(1, Math.min(12, this.printConfig.copies)) }, (_, index) => index);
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
  studioMockupId: StudioMockupId | null = null;

  /** Which mockup is shown in the live right-panel preview */
  activeMockupPreview: StudioMockupId | null = null;

  studioMockups = [
    { id: "cup",          name: "Cup",        icon: "☕",  label: "Coffee Cup",    desc: "Café ready" },
    { id: "car",          name: "Car",         icon: "🚗",  label: "Car Door",      desc: "Vehicle branding" },
    { id: "tv",           name: "TV",          icon: "📺",  label: "TV Screen",     desc: "Display/signage" },
    { id: "placard",      name: "Placard",     icon: "🪧",  label: "Placard",       desc: "Table/counter" },
    { id: "hoarding",     name: "Hoarding",    icon: "🏙️", label: "Billboard",     desc: "Outdoor media" },
    { id: "shirt",        name: "T-Shirt",     icon: "👕",  label: "T-Shirt",      desc: "Merchandise" },
    { id: "shopping-bag", name: "Bag",         icon: "🛍️", label: "Shopping Bag",  desc: "Retail" },
    { id: "table-tent",      name: "Table Tent",    icon: "🍽️", label: "Table Tent",      desc: "Restaurant" },
    { id: "heart-frame",     name: "Heart",         icon: "💕", label: "Heart Frame",     desc: "Romantic" },
    { id: "couple-frame",    name: "Couple",        icon: "👫", label: "Couple Frame",    desc: "For two" },
    { id: "invitation-card", name: "Invitation",    icon: "💌", label: "Invitation Card", desc: "Elegant RSVP" },
    { id: "phone-mockup",    name: "Phone",         icon: "📱", label: "Phone Screen",    desc: "App preview" },
    { id: "wedding-card",    name: "Wedding",       icon: "💍", label: "Wedding Card",    desc: "Special day" },
    { id: "polaroid",        name: "Polaroid",      icon: "📷", label: "Polaroid",        desc: "Photo frame" },
  ] as const;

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
  this.precomputeMockupThumbs();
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
    if (this.liveSyncTimer !== null) {
      window.clearTimeout(this.liveSyncTimer);
      this.liveSyncTimer = null;
    }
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
    this.onDesignChange();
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
  this.previewMode = t.previewMode || "card";

  this.design.fg = t.fg;
  this.design.bg = t.bg;
  this.design.dots = t.dots as any;
  this.design.cornerSquare = t.cornerSquare as any;
  this.design.cornerDot = t.cornerDot as any;
  this.design.frame = t.frame as any;
  this.design.labelText = t.label || "Scan me";
  this.design.labelPos = t.labelPos || "up";
  this.design.captionText = t.caption || this.design.captionText || "";
  this.designerMeta.title = t.title || t.name || "";
  this.designerMeta.subtitle = t.subtitle || t.caption || "";
  this.designerMeta.cta = t.label || this.designerMeta.cta || "Scan me";
  this.designerMeta.emoji = t.emoji || this.designerMeta.emoji || "✨";
  this.designerMeta.icon = t.icon || this.designerMeta.icon || "heart";
  this.designerMeta.handwrite = !!t.handwrite;
  this.design.ecc = t.needsLogo ? "H" : "Q";

  if (!t.needsLogo && this.item?.slug !== "upi") {
    this.design.logoDataUrl = "";
  }

  this.currentStep = t.needsLogo ? 4 : 3;
  this.syncCurrentStep();

  // wait for DOM to render preview host, then draw QR
  queueMicrotask(() => {
    requestAnimationFrame(() => {
      this.onDesignChange();
      this.keepActiveTemplateVisible();
    });
  });
}

  getTemplatePreviewStyle(t: any) {
    return {
      "--tp-fg": t.fg,
      "--tp-bg": t.bg,
      "--tp-accent": t.accent || t.fg,
    };
  }

  getActiveTemplateClass(): string {
    return this.selectedTemplateId || "clean";
  }

  selectTemplateCategory(categoryId: string) {
    this.selectedTemplateCategory = categoryId;
    if (!this.filteredTemplates.some((t: any) => t.id === this.selectedTemplateId)) {
      this.applyQrTemplate(this.filteredTemplates[0] || this.qrTemplates[0]);
      return;
    }
    queueMicrotask(() => this.keepActiveTemplateVisible());
  }

  setPreviewMode(mode: typeof this.previewMode) {
    this.previewMode = mode;
  }

  adjustCopies(delta: number) {
    const next = Math.max(1, Math.min(24, this.printConfig.copies + delta));
    this.printConfig.copies = next;
  }

  selectPreviousTemplate() {
    const list = this.filteredTemplates.length ? this.filteredTemplates : this.qrTemplates;
    const currentIndex = list.findIndex((t: any) => t.id === this.selectedTemplateId);
    const nextIndex = currentIndex <= 0 ? list.length - 1 : currentIndex - 1;
    this.applyQrTemplate(list[nextIndex]);
  }

  selectNextTemplate() {
    const list = this.filteredTemplates.length ? this.filteredTemplates : this.qrTemplates;
    const currentIndex = list.findIndex((t: any) => t.id === this.selectedTemplateId);
    const nextIndex = currentIndex >= list.length - 1 ? 0 : currentIndex + 1;
    this.applyQrTemplate(list[nextIndex]);
  }

  scrollTemplateSlider(direction: "prev" | "next") {
    const host = this.templateSlider?.nativeElement;
    if (!host) return;
    const amount = Math.max(220, Math.round(host.clientWidth * 0.72));
    host.scrollBy({
      left: direction === "next" ? amount : -amount,
      behavior: "smooth",
    });
  }

  private keepActiveTemplateVisible() {
    const host = this.templateSlider?.nativeElement;
    if (!host) return;
    const active = host.querySelector(".templateCard.active") as HTMLElement | null;
    active?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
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
      this.onDesignChange();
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
      const stickerBlob = await this.buildPosterPng(blob);

      const slug = this.item?.slug || "qr";
      const safeSlug = String(slug).replace(/[^a-z0-9\-]/gi, "-").toLowerCase();
      const filename = `smartutilities-${safeSlug}-sticker.png`;

      this.qrShareFile = new File([stickerBlob], filename, { type: "image/png" });

      this.sharePayload = {
        title: this.item?.title || "QR Code",
        text: `Sticker ready: ${this.item?.title || "QR Code"}`,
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
    this.scheduleLiveQrSync();
    this.syncCurrentStep();
  }

  onDesignChange() {
    this.scheduleLiveQrSync(true);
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
      const stickerBlob = await this.buildPosterPng(pngBlob);
      const file = new File([stickerBlob], `smartutilities-${this.item?.slug || "code"}-sticker.png`, {
        type: "image/png",
      });

      const pageUrl = `${location.origin}/tools/qr/${this.item?.slug || "qr"}`;

      this.sharePayload = {
        title: `${this.item?.title || "QR Code"} • SmartUtilitiesAI`,
        text:
          `✅ Your QR sticker is ready!\n` +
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

  async downloadPng() {
    if (!this.qrPngUrl) return;

    try {
      const res = await fetch(this.qrPngUrl);
      const blob = await res.blob();
      const stickerBlob = await this.buildPosterPng(blob);
      const url = URL.createObjectURL(stickerBlob);

      const a = document.createElement("a");
      a.href = url;
      a.download = `smartutilities-${this.item?.slug || "code"}-sticker.png`;
      a.click();
      URL.revokeObjectURL(url);
      this.toastMsg("Sticker PNG downloaded ✅");
    } catch {
      this.error = "Could not export the full sticker image. Please try again.";
    }
  }

  async printSticker() {
    if (!this.qrPngUrl) return;

    try {
      const res = await fetch(this.qrPngUrl);
      const blob = await res.blob();
      const stickerBlob = await this.buildPosterPng(blob);
      const url = URL.createObjectURL(stickerBlob);
      const win = window.open("", "_blank", "noopener,noreferrer,width=900,height=1200");

      if (!win) {
        this.toastMsg("Popup blocked. Please allow popups to print.");
        URL.revokeObjectURL(url);
        return;
      }

      const markup = this.buildPrintMarkup(url);

      win.document.write(`<!doctype html>
<html>
  <head>
    <title>Print Sticker</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      html,body{margin:0;padding:0;background:#fff;font-family:Arial,sans-serif}
      body{padding:${this.printConfig.margin}mm}
      .printGrid{display:grid;grid-template-columns:${this.getPrintGridColumns()};gap:${this.printConfig.padding}px;align-items:start}
      .printCard{break-inside:avoid;page-break-inside:avoid}
      .printCard img{width:100%;height:auto;display:block}
      @page{size:A4 ${this.printConfig.orientation};margin:${this.printConfig.margin}mm}
      @media print{body{padding:0}}
    </style>
  </head>
  <body>
    ${markup}
    <script>
      window.addEventListener('load', function () {
        setTimeout(function () { window.print(); }, 120);
      });
      window.addEventListener('afterprint', function () { window.close(); });
    <\/script>
  </body>
</html>`);
      win.document.close();
      this.toastMsg("Print preview opened ✅");
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      this.error = "Could not open the print-ready sticker preview.";
    }
  }

  async exportDesignPdf() {
    if (!this.qrPngUrl) return;

    try {
      const res = await fetch(this.qrPngUrl);
      const blob = await res.blob();
      const stickerBlob = await this.buildPosterPng(blob);
      const bytes = await stickerBlob.arrayBuffer();
      const pdf = await PDFDocument.create();
      const png = await pdf.embedPng(bytes);
      const page = pdf.addPage(
        this.printConfig.orientation === "landscape" ? [842, 595] : [595, 842]
      );
      const placements = this.getPrintPlacements(page.getWidth(), page.getHeight(), png.width, png.height);

      placements.forEach((placement) => {
        page.drawImage(png, placement);
      });

      const out = await pdf.save();
      const url = URL.createObjectURL(new Blob([out], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `smartutilities-${this.item?.slug || "qr"}-design.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      this.toastMsg("Design PDF downloaded ✅");
    } catch {
      this.error = "Could not export the design PDF.";
    }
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

  /** Share QR content + page URL to WhatsApp */
  shareToWhatsApp() {
    const qrContent = this.qrValue();
    const title = this.item?.title || "QR Code";
    const text = qrContent
      ? `Check out my ${title} QR: ${qrContent}\n\nGenerated at: ${location.href}`
      : `Check out this ${title} QR generator: ${location.href}`;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
  }

  /** Download the active CSS mockup + QR as a sticker PNG via canvas */
  async downloadMockupStickerPng() {
    if (!this.qrPngUrl) {
      this.toastMsg("Generate your QR first ✨");
      return;
    }

    const mockupId = this.activeMockupPreview || this.studioMockupId;
    if (!mockupId) {
      // Fall back to regular sticker download
      await this.downloadPng();
      return;
    }

    try {
      const res = await fetch(this.qrPngUrl);
      const blob = await res.blob();
      const qrBmp = await this.blobToImageBitmap(blob);

      const W = 600, H = 700;
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d")!;

      // Draw mockup background using the SVG
      const svgStr = this.buildStudioMockupSvg(mockupId);
      const svgBlob = new Blob([svgStr], { type: "image/svg+xml" });
      const svgUrl = URL.createObjectURL(svgBlob);
      const bg = new Image();
      bg.crossOrigin = "anonymous";
      bg.src = svgUrl;
      await new Promise<void>((res, rej) => { bg.onload = () => res(); bg.onerror = () => rej(); });
      URL.revokeObjectURL(svgUrl);

      ctx.drawImage(bg, 0, 0, W, H);

      // Centre the QR code
      const qrSize = Math.min(W, H) * 0.32;
      const qrX = (W - qrSize) / 2;
      const qrY = (H - qrSize) / 2;
      ctx.save();
      ctx.beginPath();
      this.roundRect(ctx, qrX - 4, qrY - 4, qrSize + 8, qrSize + 8, 16);
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "rgba(0,0,0,.22)";
      ctx.shadowBlur = 18;
      ctx.fill();
      ctx.restore();
      ctx.drawImage(qrBmp, qrX, qrY, qrSize, qrSize);

      // Footer label
      ctx.save();
      ctx.font = "600 15px system-ui, sans-serif";
      ctx.fillStyle = "rgba(15,23,42,.7)";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText("smartutilities.ai", W / 2, H - 8);
      ctx.restore();

      const finalBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((b) => b ? resolve(b) : reject(new Error("canvas toBlob failed")), "image/png");
      });

      const dlUrl = URL.createObjectURL(finalBlob);
      const a = document.createElement("a");
      a.href = dlUrl;
      a.download = `smartutilities-${mockupId}-qr-sticker.png`;
      a.click();
      URL.revokeObjectURL(dlUrl);
      this.toastMsg(`${mockupId} sticker downloaded ✅`);
    } catch {
      this.error = "Could not render the mockup sticker. Try the regular PNG download.";
    }
  }

  /** Preview the mockup in the right panel */
  previewMockup(id: StudioMockupId | null) {
    this.activeMockupPreview = id;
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
    if (this.liveSyncTimer !== null) {
      window.clearTimeout(this.liveSyncTimer);
      this.liveSyncTimer = null;
    }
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
    this.studioMockupId = null;
    this.activeMockupPreview = null;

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

  private scheduleLiveQrSync(forcePreview = false) {
    if (this.liveSyncTimer !== null) {
      window.clearTimeout(this.liveSyncTimer);
    }

    const seq = ++this.liveSyncSeq;
    this.liveSyncTimer = window.setTimeout(async () => {
      this.liveSyncTimer = null;

      if (!this.viewReady) return;

      if (!this.canGenerate()) {
        this.revokePngUrl();
        this.qrPngUrl = null;
        this.qrSvg = null;
        this._qrValue.set("");
        this.hasGenerated = false;
        this.qrShareFile = null;
        this.sharePayload = {
          title: this.item?.title || "QR Code",
          text: "Generated QR from SmartUtilities.",
          url: location.href,
          file: null,
        };
        this.syncCurrentStep();
        await this.refreshStyledQr(forcePreview);
        return;
      }

      try {
        const value = this.buildValue();
        if (!String(value || "").trim()) return;

        this._qrValue.set(value);
        this.applyDefaultLogoIfNeeded();
        await this.ensureQrRendered();

        if (seq !== this.liveSyncSeq) return;

        await this.buildExportsForDownloadAndShare();
        if (seq !== this.liveSyncSeq) return;

        this.hasGenerated = true;
        this.syncCurrentStep();
      } catch {
        // Live sync should stay non-blocking while the user edits.
      }
    }, 120);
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

  private getLabelPosition(): "up" | "down" {
    return this.design?.labelPos === "down" ? "down" : "up";
  }

  private getStickerTopText(): string {
    const customTitle = String(this.designerMeta?.title || "").trim();
    if (customTitle) return customTitle;
    const label = String(this.design?.labelText || "").trim();
    return label && this.getLabelPosition() === "up" ? label : "";
  }

  private getStickerBottomText(): string {
    const parts: string[] = [];
    const customSubtitle = String(this.designerMeta?.subtitle || "").trim();
    const customCta = String(this.designerMeta?.cta || "").trim();
    const label = String(this.design?.labelText || "").trim();
    const caption = String(this.design?.captionText || "").trim();

    if (customSubtitle) {
      parts.push(customSubtitle);
    } else if (caption) {
      parts.push(caption);
    }

    if (customCta) {
      parts.push(customCta);
    } else if (label && this.getLabelPosition() === "down") {
      parts.push(label);
    }

    return parts.join("\n").trim();
  }

  private getPrintGridColumns(): string {
    switch (this.printConfig.mode) {
      case "sticker-sheet":
        return "repeat(3, minmax(0, 1fr))";
      case "multiple":
      case "a4":
        return "repeat(2, minmax(0, 1fr))";
      default:
        return "minmax(0, 1fr)";
    }
  }

  private buildPrintMarkup(url: string): string {
    const copies = Math.max(1, this.printConfig.mode === "single" ? 1 : this.printConfig.copies);
    const cards = Array.from({ length: copies }, () => {
      const style =
        this.printConfig.mode === "postcard"
          ? 'style="max-width:420px;margin:0 auto"'
          : this.printConfig.mode === "card"
          ? 'style="max-width:360px;margin:0 auto"'
          : "";
      return `<div class="printCard" ${style}><img src="${url}" alt="QR Sticker" /></div>`;
    }).join("");
    return `<div class="printGrid">${cards}</div>`;
  }

  private getPrintPlacements(pageW: number, pageH: number, imgW: number, imgH: number) {
    const margin = this.printConfig.margin * 2.835;
    const gap = this.printConfig.padding;
    const copies = Math.max(1, this.printConfig.mode === "single" ? 1 : this.printConfig.copies);
    const cols = this.printConfig.mode === "sticker-sheet" ? 3 : this.printConfig.mode === "multiple" || this.printConfig.mode === "a4" ? 2 : 1;
    const rows = Math.max(1, Math.ceil(copies / cols));
    const cellW = (pageW - margin * 2 - gap * (cols - 1)) / cols;
    const cellH = (pageH - margin * 2 - gap * (rows - 1)) / rows;
    const scale = Math.min(cellW / imgW, cellH / imgH, this.printConfig.mode === "card" ? 0.62 : this.printConfig.mode === "postcard" ? 0.78 : 1);

    return Array.from({ length: copies }, (_, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const width = imgW * scale;
      const height = imgH * scale;
      const x = margin + col * (cellW + gap) + (cellW - width) / 2;
      const y = margin + row * (cellH + gap) + (cellH - height) / 2;
      return { x, y, width, height };
    });
  }

  private wrapCanvasText(
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number
  ): string[] {
    const normalized = String(text || "")
      .replace(/\r/g, "")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    const lines: string[] = [];

    for (const paragraph of normalized) {
      const words = paragraph.split(/\s+/).filter(Boolean);
      let current = "";

      for (const word of words) {
        const next = current ? `${current} ${word}` : word;
        if (!current || ctx.measureText(next).width <= maxWidth) {
          current = next;
        } else {
          lines.push(current);
          current = word;
        }
      }

      if (current) lines.push(current);
    }

    return lines.length ? lines : [""];
  }

  private drawWrappedCenterText(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    lineHeight: number
  ): number {
    const lines = this.wrapCanvasText(ctx, text, maxWidth);
    lines.forEach((line, index) => {
      ctx.fillText(line, x, y + lineHeight * index);
    });
    return lines.length * lineHeight;
  }

  private async buildPosterPng(qrPngBlob: Blob): Promise<Blob> {
    const topText = this.getStickerTopText();
    const bottomText = this.getStickerBottomText();
    const templateId = this.selectedTemplateId || "clean";

    const qrBmp = await this.blobToImageBitmap(qrPngBlob);

    const pad = 26;
    const cardPadX = 24;
    const cardPadY = 22;
    const gap = 14;

    const qrW = qrBmp.width;
    const qrH = qrBmp.height;
    const contentW = Math.max(qrW + cardPadX * 2, 420);
    const contentMaxTextW = contentW - 64;

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas not supported");

    ctx.textAlign = "center";
    ctx.textBaseline = "top";

    ctx.font = "900 30px system-ui, -apple-system, Segoe UI, Roboto, Arial";
    const topLines = topText ? this.wrapCanvasText(ctx, topText, contentMaxTextW) : [];
    const topTextH = topLines.length ? topLines.length * 36 : 0;

    ctx.font = "700 20px system-ui, -apple-system, Segoe UI, Roboto, Arial";
    const bottomLines = bottomText ? this.wrapCanvasText(ctx, bottomText, contentMaxTextW) : [];
    const bottomTextH = bottomLines.length ? bottomLines.length * 26 : 0;

    const cardW = contentW;
    const cardH =
      cardPadY * 2 +
      (topTextH ? topTextH + gap : 0) +
      qrH +
      (bottomTextH ? gap + bottomTextH : 0);

    const footerH = 34;
    const outW = cardW + pad * 2;
    const outH = cardH + pad * 2 + footerH + 10;

    canvas.width = outW;
    canvas.height = outH;

    this.paintStickerBackground(ctx, templateId, outW, outH);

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
    ctx.textBaseline = "middle";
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
    this.paintStickerCardDecor(ctx, templateId, cardX + 10, cardY + 10, cardW - 20, cardH - 20);

    const qrX = cardX + (cardW - qrW) / 2;
    let y = cardY + 10 + cardPadY;

    ctx.textBaseline = "top";
    ctx.fillStyle = this.design?.fg || "#111827";
    ctx.textAlign = "center";

    if (topText) {
      ctx.font = "900 30px system-ui, -apple-system, Segoe UI, Roboto, Arial";
      y += this.drawWrappedCenterText(ctx, topText, cardX + cardW / 2, y, contentMaxTextW, 36);
      y += gap;
    }

    ctx.drawImage(qrBmp, qrX, y);
    y += qrH;

    if (bottomText) {
      y += gap;
      ctx.font = "700 20px system-ui, -apple-system, Segoe UI, Roboto, Arial";
      ctx.fillStyle = "rgba(51,65,85,.98)";
      this.drawWrappedCenterText(ctx, bottomText, cardX + cardW / 2, y, contentMaxTextW, 26);
    }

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

  private paintStickerBackground(
    ctx: CanvasRenderingContext2D,
    templateId: string,
    outW: number,
    outH: number
  ) {
    const gradient = ctx.createLinearGradient(0, 0, 0, outH);

    switch (templateId) {
      case "wedding":
        gradient.addColorStop(0, "#fff8f2");
        gradient.addColorStop(1, "#f6e7df");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, outW, outH);
        ctx.fillStyle = "rgba(190, 24, 93, 0.06)";
        for (let i = 0; i < 8; i++) {
          ctx.beginPath();
          ctx.arc(60 + i * 52, 48 + (i % 2) * 10, 14, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      case "shop-pay":
        gradient.addColorStop(0, "#0f172a");
        gradient.addColorStop(1, "#1e293b");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, outW, outH);
        ctx.fillStyle = "rgba(255,255,255,0.04)";
        for (let y = 0; y < outH; y += 28) {
          ctx.fillRect(0, y, outW, 1);
        }
        break;
      case "cute-sticker":
        gradient.addColorStop(0, "#fffdf3");
        gradient.addColorStop(1, "#fef3c7");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, outW, outH);
        break;
      case "menu-card":
        gradient.addColorStop(0, "#fffdf8");
        gradient.addColorStop(1, "#f7f1e8");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, outW, outH);
        break;
      case "gift-tag":
        gradient.addColorStop(0, "#fffdfa");
        gradient.addColorStop(1, "#f5efe6");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, outW, outH);
        break;
      case "coffee-pass":
        gradient.addColorStop(0, "#fffaf2");
        gradient.addColorStop(1, "#ead8c0");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, outW, outH);
        break;
      case "ticket-stub":
        gradient.addColorStop(0, "#f8fafc");
        gradient.addColorStop(1, "#dbeafe");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, outW, outH);
        break;
      default:
        ctx.fillStyle = "#0B1220";
        ctx.fillRect(0, 0, outW, outH);
    }
  }

  private paintStickerCardDecor(
    ctx: CanvasRenderingContext2D,
    templateId: string,
    x: number,
    y: number,
    w: number,
    h: number
  ) {
    switch (templateId) {
      case "wedding":
        ctx.save();
        ctx.strokeStyle = "#d4a373";
        ctx.lineWidth = 2;
        this.roundRect(ctx, x + 10, y + 10, w - 20, h - 20, 18);
        ctx.stroke();
        ctx.fillStyle = "#be185d";
        this.drawHeart(ctx, x + 28, y + 28, 10);
        this.drawHeart(ctx, x + w - 28, y + 28, 10);
        this.drawHeart(ctx, x + 28, y + h - 28, 10);
        this.drawHeart(ctx, x + w - 28, y + h - 28, 10);
        ctx.restore();
        break;
      case "shop-pay":
        ctx.save();
        ctx.fillStyle = "#0f172a";
        this.roundRect(ctx, x + 14, y + h - 84, w - 28, 60, 14);
        ctx.fill();
        ctx.fillStyle = "#22c55e";
        this.roundRect(ctx, x + w - 132, y + 18, 102, 34, 10);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.font = "800 14px system-ui, -apple-system, Segoe UI, Roboto, Arial";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("ACCEPTED", x + w - 81, y + 35);
        ctx.restore();
        break;
      case "cute-sticker":
        ctx.save();
        ctx.strokeStyle = "#111827";
        ctx.lineWidth = 4;
        this.drawStickerCutout(ctx, x + 6, y + 6, w - 12, h - 12, 18);
        ctx.stroke();
        ctx.restore();
        break;
      case "menu-card":
        ctx.save();
        ctx.strokeStyle = "#111827";
        ctx.lineWidth = 2;
        this.roundRect(ctx, x + 14, y + 14, w - 28, h - 28, 10);
        ctx.stroke();
        ctx.fillStyle = "#111827";
        this.roundRect(ctx, x + 26, y + 18, 120, 26, 8);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.font = "800 14px system-ui, -apple-system, Segoe UI, Roboto, Arial";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("TABLE MENU", x + 86, y + 31);
        ctx.restore();
        break;
      case "gift-tag":
        ctx.save();
        ctx.strokeStyle = "#111827";
        ctx.lineWidth = 2;
        this.roundRect(ctx, x + 18, y + 18, w - 36, h - 36, 18);
        ctx.stroke();
        ctx.fillStyle = "#dc2626";
        ctx.fillRect(x + w / 2 - 8, y + 18, 16, h - 36);
        ctx.fillRect(x + 18, y + h / 2 - 8, w - 36, 16);
        ctx.restore();
        break;
      case "coffee-pass":
        ctx.save();
        ctx.fillStyle = "#2b2118";
        this.roundRect(ctx, x + 20, y + h - 88, w - 40, 64, 16);
        ctx.fill();
        ctx.strokeStyle = "#6b4f36";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.35, y + 20);
        ctx.bezierCurveTo(x + w * 0.33, y + 2, x + w * 0.24, y + 2, x + w * 0.22, y + 32);
        ctx.stroke();
        ctx.restore();
        break;
      case "ticket-stub":
        ctx.save();
        ctx.strokeStyle = "#111827";
        ctx.lineWidth = 2;
        this.roundRect(ctx, x + 18, y + 18, w - 36, h - 36, 12);
        ctx.stroke();
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.moveTo(x + 18, y + h - 76);
        ctx.lineTo(x + w - 18, y + h - 76);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        break;
      default:
        break;
    }
  }

  private drawHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy + size / 2);
    ctx.bezierCurveTo(cx + size, cy - size / 2, cx + size * 1.6, cy + size * 0.9, cx, cy + size * 1.8);
    ctx.bezierCurveTo(cx - size * 1.6, cy + size * 0.9, cx - size, cy - size / 2, cx, cy + size / 2);
    ctx.fill();
    ctx.restore();
  }

  private drawStickerCutout(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ) {
    const radius = Math.min(r, w / 8, h / 8);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();

    const notches = [
      [x + w / 2, y],
      [x + w, y + h / 2],
      [x + w / 2, y + h],
      [x, y + h / 2],
    ] as const;

    for (const [nx, ny] of notches) {
      ctx.moveTo(nx + 10, ny);
      ctx.arc(nx, ny, 10, 0, Math.PI * 2);
    }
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
    this.studioMockupId = null;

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

  applyStudioMockup(id: StudioMockupId) {
    const mockup = this.studioMockups.find((x) => x.id === id);
    if (!mockup) return;

    if (this.studioBgUrl) {
      URL.revokeObjectURL(this.studioBgUrl);
      this.studioBgUrl = null;
    }

    if (this.studioPreviewUrl && this.studioPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(this.studioPreviewUrl);
    }

    this.studioSourceFile = null;
    this.studioFileType = "image";
    this.studioMockupId = id;
    this.studioFileName = `${mockup.name} mockup`;
    this.studioPreviewUrl = this.buildStudioMockupDataUrl(id);

    setTimeout(() => {
      this.fitQrInsideStage();
      this.placeQrPreset("center");
      if (id === "cup" || id === "shopping-bag" || id === "table-tent") {
        this.setStudioQrSize(150);
      }
      if (id === "car" || id === "hoarding") {
        this.setStudioQrSize(170);
      }
    }, 60);

    this.currentStep = 6;
    this.syncCurrentStep();
    this.toastMsg(`${mockup.name} mockup ready ✅`);
  }

  async selectStudioMockup(id: StudioMockupId) {
    // Toggle off if clicking the already-active mockup
    if (this.activeMockupPreview === id) {
      this.activeMockupPreview = null;
      this.studioMockupId = null;
      return;
    }

    // Always show in live preview first (no QR required for preview)
    this.activeMockupPreview = id;

    if (!this.qrPngUrl) {
      if (this.canGenerate()) {
        await this.generate();
      } else {
        this.toastMsg("Add your QR content first to preview it on objects.");
        return;
      }
    }

    if (!this.qrPngUrl) {
      this.toastMsg("Generate the QR first to use object mockups.");
      return;
    }

    this.applyStudioMockup(id);
  }

  mockupThumbUrls: Partial<Record<StudioMockupId, string>> = {};

  buildStudioMockupDataUrl(id: StudioMockupId): string {
    const svg = this.buildStudioMockupSvg(id);
    return "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svg)));
  }

  private precomputeMockupThumbs(): void {
    for (const m of this.studioMockups) {
      this.mockupThumbUrls[m.id as StudioMockupId] = this.buildStudioMockupDataUrl(m.id as StudioMockupId);
    }
  }

  private buildStudioMockupSvg(id: StudioMockupId): string {
    const templates: Record<StudioMockupId, string> = {
      cup: `
        <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
          <rect width="1200" height="800" fill="#f6f0e8"/>
          <ellipse cx="600" cy="710" rx="260" ry="40" fill="#d6c6b5"/>
          <rect x="430" y="180" width="340" height="420" rx="42" fill="#fffdf9" stroke="#2b2118" stroke-width="12"/>
          <path d="M770 270c70 0 110 46 110 102s-40 102-110 102" fill="none" stroke="#2b2118" stroke-width="18"/>
          <rect x="500" y="255" width="200" height="210" rx="22" fill="#ece8e2" stroke="#cabfae" stroke-width="6"/>
          <text x="600" y="130" font-family="Arial, sans-serif" font-size="48" font-weight="700" text-anchor="middle" fill="#2b2118">Print on Cup</text>
        </svg>`,
      car: `
        <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
          <rect width="1200" height="800" fill="#dde7f2"/>
          <rect y="580" width="1200" height="220" fill="#bcccdc"/>
          <path d="M220 520h760l-40-110-120-70H420l-110 64z" fill="#d62839" stroke="#7f1d1d" stroke-width="12"/>
          <rect x="410" y="360" width="170" height="120" rx="18" fill="#b7d8f6"/>
          <rect x="600" y="360" width="180" height="120" rx="18" fill="#b7d8f6"/>
          <circle cx="380" cy="540" r="62" fill="#111827"/><circle cx="830" cy="540" r="62" fill="#111827"/>
          <circle cx="380" cy="540" r="28" fill="#cbd5e1"/><circle cx="830" cy="540" r="28" fill="#cbd5e1"/>
          <rect x="645" y="392" width="120" height="120" rx="18" fill="#f8fafc" stroke="#0f172a" stroke-width="6"/>
          <text x="600" y="122" font-family="Arial, sans-serif" font-size="48" font-weight="700" text-anchor="middle" fill="#0f172a">Print on Car Door</text>
        </svg>`,
      tv: `
        <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
          <rect width="1200" height="800" fill="#e5ecf4"/>
          <rect x="180" y="150" width="840" height="470" rx="28" fill="#111827"/>
          <rect x="220" y="190" width="760" height="390" rx="14" fill="#c5d7eb"/>
          <rect x="490" y="625" width="220" height="22" rx="10" fill="#334155"/>
          <path d="M520 647l-42 62h244l-42-62" fill="#475569"/>
          <rect x="520" y="260" width="160" height="160" rx="20" fill="#f8fafc" stroke="#111827" stroke-width="7"/>
          <text x="600" y="108" font-family="Arial, sans-serif" font-size="48" font-weight="700" text-anchor="middle" fill="#0f172a">Print on TV Screen</text>
        </svg>`,
      placard: `
        <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
          <rect width="1200" height="800" fill="#f2efe9"/>
          <rect x="360" y="130" width="480" height="420" rx="18" fill="#fffdf9" stroke="#111827" stroke-width="10"/>
          <rect x="560" y="550" width="80" height="170" rx="10" fill="#8b5e3c"/>
          <rect x="470" y="240" width="260" height="220" rx="18" fill="#eceff5" stroke="#94a3b8" stroke-width="6"/>
          <text x="600" y="112" font-family="Arial, sans-serif" font-size="48" font-weight="700" text-anchor="middle" fill="#111827">Print on Placard</text>
        </svg>`,
      hoarding: `
        <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
          <rect width="1200" height="800" fill="#d9ebff"/>
          <rect y="610" width="1200" height="190" fill="#d1d5db"/>
          <rect x="180" y="120" width="840" height="360" rx="12" fill="#0f172a"/>
          <rect x="220" y="160" width="760" height="280" rx="8" fill="#f8fafc"/>
          <rect x="310" y="420" width="36" height="240" fill="#6b7280"/>
          <rect x="854" y="420" width="36" height="240" fill="#6b7280"/>
          <rect x="520" y="190" width="160" height="160" rx="18" fill="#eceff5" stroke="#0f172a" stroke-width="7"/>
          <text x="600" y="120" font-family="Arial, sans-serif" font-size="46" font-weight="700" text-anchor="middle" fill="#0f172a">Print on Hoarding</text>
        </svg>`,
      shirt: `
        <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
          <rect width="1200" height="800" fill="#eef2f7"/>
          <path d="M410 160l88 76h204l88-76 124 92-92 138-62-48v284H440V342l-62 48-92-138z" fill="#f8fafc" stroke="#334155" stroke-width="10"/>
          <circle cx="600" cy="236" r="54" fill="#e5e7eb"/>
          <rect x="520" y="320" width="160" height="160" rx="18" fill="#eceff5" stroke="#64748b" stroke-width="6"/>
          <text x="600" y="114" font-family="Arial, sans-serif" font-size="48" font-weight="700" text-anchor="middle" fill="#0f172a">Print on T-Shirt</text>
        </svg>`,
      "shopping-bag": `
        <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
          <rect width="1200" height="800" fill="#efe8e1"/>
          <path d="M380 220h440l-42 420H422z" fill="#fffdf9" stroke="#4b5563" stroke-width="10"/>
          <path d="M500 258c0-62 32-94 100-94s100 32 100 94" fill="none" stroke="#6b7280" stroke-width="12"/>
          <rect x="500" y="320" width="200" height="200" rx="22" fill="#eceff5" stroke="#cbd5e1" stroke-width="6"/>
          <text x="600" y="126" font-family="Arial, sans-serif" font-size="48" font-weight="700" text-anchor="middle" fill="#111827">Print on Shopping Bag</text>
        </svg>`,
      "table-tent": `
        <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
          <rect width="1200" height="800" fill="#f5f1ea"/>
          <path d="M390 620l210-420 210 420z" fill="#fffdf9" stroke="#111827" stroke-width="10"/>
          <path d="M480 620l120-250 120 250" fill="none" stroke="#d1d5db" stroke-width="8"/>
          <rect x="500" y="320" width="200" height="180" rx="18" fill="#eceff5" stroke="#94a3b8" stroke-width="6"/>
          <text x="600" y="114" font-family="Arial, sans-serif" font-size="48" font-weight="700" text-anchor="middle" fill="#111827">Print on Table Tent</text>
        </svg>`,
      "heart-frame": `
        <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
          <defs>
            <linearGradient id="hfBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff0f3"/><stop offset="100%" stop-color="#fce7f3"/></linearGradient>
            <linearGradient id="hfHeart" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fb7185"/><stop offset="100%" stop-color="#be123c"/></linearGradient>
          </defs>
          <rect width="1200" height="800" fill="url(#hfBg)"/>
          <circle cx="130" cy="140" r="10" fill="#fda4af" opacity="0.5"/>
          <circle cx="190" cy="90" r="6" fill="#fda4af" opacity="0.4"/>
          <circle cx="1060" cy="170" r="8" fill="#fda4af" opacity="0.45"/>
          <circle cx="1010" cy="110" r="6" fill="#fda4af" opacity="0.35"/>
          <circle cx="100" cy="620" r="7" fill="#fda4af" opacity="0.4"/>
          <circle cx="1110" cy="590" r="9" fill="#fda4af" opacity="0.4"/>
          <circle cx="300" cy="740" r="5" fill="#fda4af" opacity="0.3"/>
          <circle cx="900" cy="760" r="6" fill="#fda4af" opacity="0.3"/>
          <path d="M600 640 C600 640 245 472 245 302 C245 186 334 136 430 136 C510 136 568 176 600 216 C632 176 690 136 770 136 C866 136 955 186 955 302 C955 472 600 640 600 640 Z" fill="url(#hfHeart)" opacity="0.92"/>
          <path d="M600 594 C600 594 306 452 306 314 C306 222 382 182 458 182 C526 182 574 212 600 248 C626 212 674 182 742 182 C818 182 894 222 894 314 C894 452 600 594 600 594 Z" fill="none" stroke="rgba(255,255,255,0.32)" stroke-width="3"/>
          <rect x="488" y="278" width="224" height="224" rx="24" fill="rgba(255,255,255,0.90)" stroke="rgba(255,255,255,0.6)" stroke-width="5"/>
          <rect x="502" y="292" width="52" height="52" rx="8" fill="#fda4af" opacity="0.18"/>
          <rect x="646" y="292" width="52" height="52" rx="8" fill="#fda4af" opacity="0.18"/>
          <rect x="502" y="428" width="52" height="52" rx="8" fill="#fda4af" opacity="0.18"/>
          <text x="600" y="86" font-family="Georgia,serif" font-size="46" font-weight="700" text-anchor="middle" fill="#9f1239">Heart Frame</text>
          <text x="600" y="730" font-family="Georgia,serif" font-size="22" text-anchor="middle" fill="#be123c" font-style="italic">Scan with love ♥</text>
        </svg>`,
      "couple-frame": `
        <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
          <defs>
            <linearGradient id="cfBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fdf4ff"/><stop offset="100%" stop-color="#ede9fe"/></linearGradient>
            <linearGradient id="cfLeft" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#f5d0fe" stop-opacity="0.6"/><stop offset="100%" stop-color="#ddd6fe" stop-opacity="0.4"/></linearGradient>
          </defs>
          <rect width="1200" height="800" fill="url(#cfBg)"/>
          <rect x="0" y="0" width="580" height="800" fill="url(#cfLeft)"/>
          <line x1="580" y1="50" x2="580" y2="750" stroke="#c4b5fd" stroke-width="2" stroke-dasharray="7,8"/>
          <circle cx="580" cy="130" r="14" fill="#a78bfa" opacity="0.5"/>
          <circle cx="580" cy="400" r="22" fill="#fb7185" opacity="0.7"/>
          <circle cx="580" cy="670" r="14" fill="#a78bfa" opacity="0.5"/>
          <circle cx="250" cy="220" r="56" fill="#7c3aed" opacity="0.78"/>
          <rect x="192" y="292" width="116" height="180" rx="28" fill="#8b5cf6" opacity="0.72"/>
          <path d="M192 470 Q250 520 308 470 L308 490 Q250 545 192 490 Z" fill="#7c3aed" opacity="0.5"/>
          <circle cx="355" cy="238" r="46" fill="#db2777" opacity="0.76"/>
          <rect x="305" y="298" width="100" height="162" rx="26" fill="#ec4899" opacity="0.70"/>
          <path d="M305 460 Q355 506 405 460 L405 480 Q355 528 305 480 Z" fill="#db2777" opacity="0.48"/>
          <path d="M285 350 Q290 340 308 338 Q326 336 340 330" fill="none" stroke="#c4b5fd" stroke-width="4" opacity="0.6"/>
          <path d="M580 386 C580 386 566 376 566 368 C566 362 570 358 574 358 C577 358 579 360 580 362 C581 360 583 358 586 358 C590 358 594 362 594 368 C594 376 580 386 580 386 Z" fill="#fb7185"/>
          <text x="285" y="610" font-family="Georgia,serif" font-size="30" font-weight="700" text-anchor="middle" fill="#4c1d95" font-style="italic">Together</text>
          <text x="285" y="650" font-family="Georgia,serif" font-size="20" text-anchor="middle" fill="#6d28d9" font-style="italic">forever</text>
          <text x="870" y="160" font-family="Georgia,serif" font-size="32" font-weight="700" text-anchor="middle" fill="#4c1d95">Scan to connect</text>
          <rect x="718" y="208" width="304" height="304" rx="28" fill="rgba(255,255,255,0.82)" stroke="#c4b5fd" stroke-width="5"/>
          <rect x="732" y="222" width="64" height="64" rx="10" fill="#a78bfa" opacity="0.14"/>
          <rect x="858" y="222" width="64" height="64" rx="10" fill="#a78bfa" opacity="0.14"/>
          <rect x="732" y="434" width="64" height="64" rx="10" fill="#a78bfa" opacity="0.14"/>
          <text x="870" y="566" font-family="Georgia,serif" font-size="20" text-anchor="middle" fill="#6d28d9" font-style="italic">Our story, one scan away</text>
          <text x="870" y="720" font-family="Arial,sans-serif" font-size="38" font-weight="800" text-anchor="middle" fill="#4c1d95">Couple Frame</text>
        </svg>`,
      "invitation-card": `
        <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
          <rect width="1200" height="800" fill="#fdf8f0"/>
          <rect x="160" y="50" width="880" height="700" rx="22" fill="#fffdf8" stroke="#d4af37" stroke-width="3"/>
          <rect x="178" y="68" width="844" height="664" rx="14" fill="none" stroke="#d4af37" stroke-width="1.5" opacity="0.45" stroke-dasharray="6,5"/>
          <path d="M178 80 L228 80 L228 88 M178 80 L178 130 L186 130" stroke="#d4af37" stroke-width="2.5" fill="none"/>
          <path d="M1022 80 L972 80 L972 88 M1022 80 L1022 130 L1014 130" stroke="#d4af37" stroke-width="2.5" fill="none"/>
          <path d="M178 720 L228 720 L228 712 M178 720 L178 670 L186 670" stroke="#d4af37" stroke-width="2.5" fill="none"/>
          <path d="M1022 720 L972 720 L972 712 M1022 720 L1022 670 L1014 670" stroke="#d4af37" stroke-width="2.5" fill="none"/>
          <ellipse cx="245" cy="148" rx="22" ry="28" fill="#fda4af" opacity="0.45"/>
          <ellipse cx="245" cy="128" rx="14" ry="18" fill="#fda4af" opacity="0.35"/>
          <ellipse cx="245" cy="168" rx="14" ry="18" fill="#fda4af" opacity="0.35"/>
          <ellipse cx="955" cy="148" rx="22" ry="28" fill="#fda4af" opacity="0.45"/>
          <ellipse cx="955" cy="128" rx="14" ry="18" fill="#fda4af" opacity="0.35"/>
          <ellipse cx="955" cy="168" rx="14" ry="18" fill="#fda4af" opacity="0.35"/>
          <text x="600" y="154" font-family="Georgia,serif" font-size="56" font-weight="700" text-anchor="middle" fill="#8b6914">You're Invited</text>
          <line x1="290" y1="182" x2="910" y2="182" stroke="#d4af37" stroke-width="1.5"/>
          <circle cx="600" cy="182" r="7" fill="#d4af37"/>
          <circle cx="290" cy="182" r="4" fill="#d4af37"/>
          <circle cx="910" cy="182" r="4" fill="#d4af37"/>
          <text x="600" y="230" font-family="Georgia,serif" font-size="22" text-anchor="middle" fill="#b8962a" font-style="italic">Please join us for a special celebration</text>
          <rect x="460" y="268" width="280" height="280" rx="26" fill="#fdf8f0" stroke="#d4af37" stroke-width="4"/>
          <rect x="476" y="284" width="72" height="72" rx="10" fill="none" stroke="#c8a951" stroke-width="3" opacity="0.45"/>
          <rect x="652" y="284" width="72" height="72" rx="10" fill="none" stroke="#c8a951" stroke-width="3" opacity="0.45"/>
          <rect x="476" y="460" width="72" height="72" rx="10" fill="none" stroke="#c8a951" stroke-width="3" opacity="0.45"/>
          <line x1="290" y1="614" x2="910" y2="614" stroke="#d4af37" stroke-width="1.5"/>
          <circle cx="600" cy="614" r="7" fill="#d4af37"/>
          <circle cx="290" cy="614" r="4" fill="#d4af37"/>
          <circle cx="910" cy="614" r="4" fill="#d4af37"/>
          <text x="600" y="660" font-family="Georgia,serif" font-size="28" text-anchor="middle" fill="#8b6914" font-style="italic">Scan to RSVP</text>
          <text x="600" y="704" font-family="Georgia,serif" font-size="17" text-anchor="middle" fill="#c8a951">Join us for a special celebration</text>
        </svg>`,
      "phone-mockup": `
        <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
          <defs>
            <linearGradient id="pmBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0f172a"/><stop offset="100%" stop-color="#1e3a5f"/></linearGradient>
            <linearGradient id="pmPhone" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1e293b"/><stop offset="100%" stop-color="#0f172a"/></linearGradient>
          </defs>
          <rect width="1200" height="800" fill="url(#pmBg)"/>
          <ellipse cx="600" cy="420" rx="270" ry="330" fill="#3b82f6" opacity="0.07"/>
          <rect x="425" y="55" width="350" height="690" rx="50" fill="url(#pmPhone)" stroke="#334155" stroke-width="8"/>
          <rect x="416" y="196" width="8" height="72" rx="4" fill="#475569"/>
          <rect x="416" y="288" width="8" height="52" rx="4" fill="#475569"/>
          <rect x="776" y="218" width="8" height="88" rx="4" fill="#475569"/>
          <rect x="448" y="92" width="304" height="616" rx="34" fill="#f8fafc"/>
          <rect x="554" y="100" width="92" height="26" rx="13" fill="#1e293b"/>
          <circle cx="612" cy="113" r="8" fill="#0f172a"/>
          <circle cx="612" cy="113" r="4" fill="#1d4ed8" opacity="0.45"/>
          <rect x="466" y="146" width="268" height="506" rx="20" fill="#f1f5f9"/>
          <rect x="466" y="146" width="268" height="54" rx="20" fill="#6366f1"/>
          <rect x="466" y="176" width="268" height="24" fill="#6366f1"/>
          <text x="600" y="181" font-family="Arial,sans-serif" font-size="17" font-weight="700" text-anchor="middle" fill="#fff">Scan QR Code</text>
          <rect x="506" y="230" width="188" height="188" rx="18" fill="#fff" stroke="#e2e8f0" stroke-width="3"/>
          <rect x="516" y="240" width="46" height="46" rx="8" fill="#6366f1" opacity="0.18"/>
          <rect x="648" y="240" width="46" height="46" rx="8" fill="#6366f1" opacity="0.18"/>
          <rect x="516" y="372" width="46" height="46" rx="8" fill="#6366f1" opacity="0.18"/>
          <line x1="506" y1="324" x2="694" y2="324" stroke="#6366f1" stroke-width="2.5" opacity="0.55" stroke-dasharray="8,5"/>
          <text x="600" y="450" font-family="Arial,sans-serif" font-size="14" text-anchor="middle" fill="#64748b">Point camera at QR code</text>
          <rect x="542" y="472" width="116" height="40" rx="20" fill="#6366f1"/>
          <text x="600" y="497" font-family="Arial,sans-serif" font-size="14" font-weight="700" text-anchor="middle" fill="#fff">Scan Now</text>
          <rect x="557" y="678" width="86" height="6" rx="3" fill="#94a3b8"/>
          <text x="600" y="36" font-family="Arial,sans-serif" font-size="38" font-weight="700" text-anchor="middle" fill="#f8fafc">Phone Screen</text>
        </svg>`,
      "wedding-card": `
        <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
          <rect width="1200" height="800" fill="#fdf7ef"/>
          <rect x="140" y="55" width="920" height="690" rx="24" fill="#fffdf9" stroke="#c8a951" stroke-width="2.5"/>
          <rect x="156" y="71" width="888" height="658" rx="16" fill="none" stroke="#c8a951" stroke-width="1" opacity="0.4"/>
          <circle cx="500" cy="196" r="52" fill="none" stroke="#d4af37" stroke-width="9"/>
          <circle cx="550" cy="196" r="52" fill="none" stroke="#d4af37" stroke-width="9" opacity="0.72"/>
          <path d="M477 162 L500 148 L523 162 L523 180 L500 196 L477 180 Z" fill="#d4af37" opacity="0.55"/>
          <circle cx="870" cy="175" r="22" fill="#fda4af" opacity="0.65"/>
          <circle cx="900" cy="154" r="14" fill="#fda4af" opacity="0.5"/>
          <circle cx="900" cy="196" r="14" fill="#fda4af" opacity="0.5"/>
          <circle cx="848" cy="152" r="11" fill="#fecdd3" opacity="0.6"/>
          <circle cx="848" cy="198" r="11" fill="#fecdd3" opacity="0.6"/>
          <line x1="870" y1="197" x2="870" y2="246" stroke="#86efac" stroke-width="3" opacity="0.75"/>
          <line x1="848" y1="163" x2="848" y2="218" stroke="#86efac" stroke-width="2.5" opacity="0.6"/>
          <line x1="900" y1="165" x2="900" y2="224" stroke="#86efac" stroke-width="2.5" opacity="0.6"/>
          <text x="680" y="176" font-family="Georgia,serif" font-size="50" font-weight="700" text-anchor="middle" fill="#8b6914">Mr. &amp; Mrs.</text>
          <text x="680" y="228" font-family="Georgia,serif" font-size="26" text-anchor="middle" fill="#b8962a" font-style="italic">We're getting married!</text>
          <line x1="250" y1="270" x2="950" y2="270" stroke="#d4af37" stroke-width="1.5" opacity="0.55"/>
          <circle cx="600" cy="270" r="6" fill="#d4af37" opacity="0.7"/>
          <rect x="450" y="300" width="300" height="300" rx="28" fill="#fdf7ef" stroke="#d4af37" stroke-width="4"/>
          <rect x="466" y="316" width="72" height="72" rx="10" fill="none" stroke="#c8a951" stroke-width="3" opacity="0.4"/>
          <rect x="662" y="316" width="72" height="72" rx="10" fill="none" stroke="#c8a951" stroke-width="3" opacity="0.4"/>
          <rect x="466" y="512" width="72" height="72" rx="10" fill="none" stroke="#c8a951" stroke-width="3" opacity="0.4"/>
          <line x1="250" y1="658" x2="950" y2="658" stroke="#d4af37" stroke-width="1.5" opacity="0.55"/>
          <circle cx="600" cy="658" r="6" fill="#d4af37" opacity="0.7"/>
          <text x="600" y="696" font-family="Georgia,serif" font-size="28" text-anchor="middle" fill="#8b6914" font-style="italic">Scan to RSVP</text>
          <text x="600" y="732" font-family="Georgia,serif" font-size="17" text-anchor="middle" fill="#b8962a">Join us for our special day</text>
        </svg>`,
      "polaroid": `
        <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
          <defs>
            <linearGradient id="polBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#e0e7ff"/><stop offset="100%" stop-color="#f0fdf4"/></linearGradient>
            <linearGradient id="polPhoto" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#bfdbfe"/><stop offset="100%" stop-color="#ddd6fe"/></linearGradient>
          </defs>
          <rect width="1200" height="800" fill="url(#polBg)"/>
          <rect x="352" y="122" width="496" height="568" rx="12" fill="#0f172a" opacity="0.14"/>
          <rect x="344" y="114" width="512" height="572" rx="10" fill="#fff" stroke="#e2e8f0" stroke-width="2"/>
          <rect x="372" y="142" width="456" height="392" rx="6" fill="url(#polPhoto)"/>
          <rect x="474" y="192" width="252" height="252" rx="20" fill="rgba(255,255,255,0.88)" stroke="rgba(99,102,241,0.28)" stroke-width="4"/>
          <rect x="488" y="206" width="52" height="52" rx="8" fill="#6366f1" opacity="0.15"/>
          <rect x="614" y="206" width="52" height="52" rx="8" fill="#6366f1" opacity="0.15"/>
          <rect x="488" y="332" width="52" height="52" rx="8" fill="#6366f1" opacity="0.15"/>
          <rect x="372" y="534" width="456" height="114" fill="#fff"/>
          <text x="600" y="582" font-family="Georgia,serif" font-size="26" text-anchor="middle" fill="#1e293b" font-style="italic">Scan &amp; remember this moment</text>
          <text x="600" y="618" font-family="Arial,sans-serif" font-size="13" text-anchor="middle" fill="#94a3b8">smartutilitiesai.com</text>
          <rect x="558" y="100" width="84" height="30" rx="7" fill="rgba(253,230,138,0.72)" stroke="rgba(202,184,100,0.5)" stroke-width="1"/>
          <circle cx="196" cy="300" r="80" fill="#a5b4fc" opacity="0.18"/>
          <circle cx="1004" cy="450" r="60" fill="#86efac" opacity="0.18"/>
          <circle cx="160" cy="580" r="44" fill="#fda4af" opacity="0.14"/>
          <text x="600" y="74" font-family="Arial,sans-serif" font-size="40" font-weight="700" text-anchor="middle" fill="#1e293b">Polaroid Frame</text>
        </svg>`,
    };

    return templates[id];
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

  scrollToCompose() {
    const el = document.querySelector(".composeCard");
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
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
    if (!this.studioPreviewUrl || !this.qrPngUrl) {
      this.toastMsg("Choose a mockup or upload a file first.");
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

    this.toastMsg("This mockup can be downloaded as image only.");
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
