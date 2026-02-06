import { CommonModule } from "@angular/common";
import { Component, ViewEncapsulation, inject, signal, OnDestroy } from "@angular/core";
import { ActivatedRoute, RouterModule } from "@angular/router";
import { FormsModule } from "@angular/forms";
import QRCode from "qrcode";
import { Subscription } from "rxjs";

import { QR_CATALOG, QrCatalogItem, QrSlug } from "./qr-catalog";
import { QrService } from "../../shared/seo/qr.service";
import { Router } from "@angular/router";
import { QR_SEGMENTS, QrSegmentId, segmentNavItems, inferSegmentFromSlug } from "./qr-segments";

type WorkerFriendly = string;

@Component({
  standalone: true,
  selector: "app-qr-detail",
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: "./qr-detail.page.html",
  styleUrl: "./qr-detail.page.scss",
  encapsulation: ViewEncapsulation.None,
})
export class QrDetailPage implements OnDestroy {
  private route = inject(ActivatedRoute);
  private seo = inject(QrService);
  private sub = new Subscription();

  item!: QrCatalogItem;
private router = inject(Router);

segments = QR_SEGMENTS;
activeSeg: QrSegmentId = "basic";
navItems: QrCatalogItem[] = [];

private updateLeftNav(seg: QrSegmentId) {
  const items = segmentNavItems(seg);

  // If segment has no tools, fallback to ALL catalog
  this.navItems = items.length ? items : QR_CATALOG;

  this.activeSeg = seg;
}

  // UI state
  busy = false;
  toast = "";
  error = "";
  advanced = false;

  // Output
  qrPngUrl: string | null = null;
  qrSvg: string | null = null;

  // if user edits after generate -> auto clear output
  private hasGenerated = false;

  // raw payload used to generate QR (shown in UI)
  private _qrValue = signal<string>("");
  qrValue = this._qrValue.asReadonly();

  // FAQ open states (dynamic size based on item.faq)
  faqOpen: boolean[] = [];

  // Model (must match HTML fields)
  m: any = {
    // common
    url: "",
    text: "",

    // wifi
    wifiSsid: "",
    wifiPassword: "",
    wifiSecurity: "WPA", // "WPA" | "WEP" | "nopass"

    // vCard
    name: "",
    phone: "",
    email: "",
    company: "",
    website: "",

    // location
    address: "",

    // upi
    payName: "",
    upi: "",
    amount: "",
    note: "",

    // email
    toEmail: "",
    subject: "",
    message: "",

    // phone
    callPhone: "",

    // whatsapp
    waPhone: "",
    waText: "",

    // event (REAL iCalendar)
    eventTitle: "",
    eventNote: "",
    eventLocation: "",
    eventGroup: "",
    eventStart: "", // datetime-local: "YYYY-MM-DDTHH:mm"
    eventEnd: "",   // optional
    eventTz: "Asia/Kuala_Lumpur",
    eventUrl: "",   // optional
  };

  constructor() {
    // react to slug changes without reload
    this.sub.add(
      this.route.paramMap.subscribe((pm) => {
        const slug = (pm.get("slug") || "wifi") as QrSlug;
        this.item = QR_CATALOG.find((x) => x.slug === slug) || QR_CATALOG[0];

        // clear output per page switch
        this.clearOutput();

        // FAQ open states per page
        const faqLen = (this.item.faq || []).length;
        this.faqOpen = Array.from({ length: faqLen }, (_, i) => i === 0);

        // SEO per detail page
        this.seo.setTitle(this.item.seoTitle || this.item.title);
        this.seo.setDescription(this.item.desc || "");
        this.seo.setCanonical(location.origin + "/tools/qr/" + this.item.slug);

        // JSON-LD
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
        const qpSeg = (this.route.snapshot.queryParamMap.get("seg") || "") as QrSegmentId;
    const seg = (qpSeg && this.segments.some(s => s.id === qpSeg))
      ? qpSeg
      : inferSegmentFromSlug(this.item.slug);

    this.updateLeftNav(seg);
      })
    );
  }
  setSegment(segId: QrSegmentId) {
  const seg = this.segments.find(s => s.id === segId);
  if (!seg) return;

  // if current slug not in segment, go to first slug in segment
  const shouldMove = seg.slugs?.length && !seg.slugs.includes(this.item.slug);
  const targetSlug = shouldMove ? seg.slugs[0] : this.item.slug;

  this.router.navigate(["/tools/qr", targetSlug], {
    queryParams: { seg: segId },
    queryParamsHandling: "merge",
  });
}


  ngOnDestroy(): void {
    this.sub.unsubscribe();
  }

  // ---------- FAQ ----------
  toggleFaq(i: number) {
    if (!this.faqOpen?.length) return;
    this.faqOpen[i] = !this.faqOpen[i];
  }

  // ---------- Input ----------
  onInputChange() {
    // ✅ only clear if there was a generated QR already
    if (this.hasGenerated) {
      this.clearOutput();
      this.toastMsg("Edited — generate again ✅");
    }
  }

  // ---------- Validation ----------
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
        return !!this.m.url?.trim();

      case "text":
        return !!this.m.text?.trim();

      case "email":
        return !!this.m.toEmail?.trim();

      case "phone":
        return !!this.normalizePhone(this.m.callPhone);

      case "event":
        // ✅ real event must have title + start time
        return !!this.m.eventTitle?.trim() && !!this.m.eventStart?.trim();

      default:
        return false;
    }
  }

  // ---------- Build QR content ----------
  private buildValue(): WorkerFriendly {
    const s = this.item?.slug as QrSlug;

    if (s === "wifi") {
      const sec = this.m.wifiSecurity || "WPA";
      const ssid = (this.m.wifiSsid || "").trim();
      const pass = (this.m.wifiPassword || "").trim();

      // WIFI:T:WPA;S:MySSID;P:pass;;
      // For open networks, omit P: completely.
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

      // Standard UPI deep link
      const parts = [
        `upi://pay?pa=${encodeURIComponent(pa)}`,
        `pn=${encodeURIComponent(pn)}`,
      ];
      if (this.advanced && am) parts.push(`am=${encodeURIComponent(am)}`);
      if (this.advanced && tn) parts.push(`tn=${encodeURIComponent(tn)}`);
      parts.push("cu=INR"); // ✅ India-friendly
      return parts.join("&");
    }

    if (s === "whatsapp") {
      const phone = this.normalizePhone(this.m.waPhone);
      const msg = this.cleanText(this.m.waText);

      // wa.me format expects digits only, no '+'
      return `https://wa.me/${encodeURIComponent(phone)}${msg ? `?text=${encodeURIComponent(msg)}` : ""}`;
    }

    if (s === "location") {
      const addr = this.cleanText(this.m.address);
      return `https://www.google.com/maps?q=${encodeURIComponent(addr)}`;
    }

    if (s === "url") {
      return this.normalizeUrl(this.m.url);
    }

    if (s === "text") {
      return this.cleanText(this.m.text);
    }

    if (s === "email") {
      const to = this.cleanText(this.m.toEmail);
      const subject = this.cleanText(this.m.subject);
      const body = this.cleanText(this.m.message);
      const qs: string[] = [];
      if (subject) qs.push(`subject=${encodeURIComponent(subject)}`);
      if (body) qs.push(`body=${encodeURIComponent(body)}`);
      return `mailto:${to}${qs.length ? "?" + qs.join("&") : ""}`;
    }

    if (s === "phone") {
      const phone = this.normalizePhone(this.m.callPhone);
      return `tel:${phone}`;
    }

    if (s === "event") {
  const title = this.cleanText(this.m.eventTitle);
  const note = this.cleanText(this.m.eventNote);
  const loc = this.cleanText(this.m.eventLocation);
  const group = this.cleanText(this.m.eventGroup);
  const url = this.normalizeUrl(this.m.eventUrl);

  // Parse datetime-local in local timezone
  const start = this.parseLocalDateTime(this.m.eventStart);
  let end = this.parseLocalDateTime(this.m.eventEnd);

  if (!start) return "";

  // If end missing or earlier than start -> set end = start + 1 hour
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

  // IMPORTANT: use CRLF (\r\n) for maximum scanner compatibility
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

  // expected: "YYYY-MM-DDTHH:mm"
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

  // ---------- Generate ----------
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
      this._qrValue.set(value);

     this.qrPngUrl = await QRCode.toDataURL(value, {
  width: 360,
  margin: 1,
  errorCorrectionLevel: "L", // less dense, scans easier
});


     this.qrSvg = await QRCode.toString(value, {
  type: "svg",
  margin: 1,
  errorCorrectionLevel: "L",
});

      this.hasGenerated = true;
      this.toastMsg("QR generated ✅");
    } catch (e: any) {
      this.error = e?.message ? String(e.message) : "Failed to generate QR.";
    } finally {
      this.busy = false;
    }
  }

  // ---------- Downloads ----------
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

  // ---------- Copy ----------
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

  // ---------- Reset / Clear ----------
  resetAll() {
    this.error = "";
    this.toast = "";
    this.advanced = false;

    Object.keys(this.m).forEach((k) => (this.m[k] = ""));
    this.m.wifiSecurity = "WPA";
    this.m.eventTz = "Asia/Kuala_Lumpur";

    this.clearOutput();
  }

  private clearOutput() {
    this.qrPngUrl = null;
    this.qrSvg = null;
    this._qrValue.set("");
    this.hasGenerated = false;
  }

  // ---------- Helpers ----------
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
    // if already has scheme
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(s)) return s;
    // allow mailto/tel/upi already
    if (/^(mailto:|tel:|upi:)/i.test(s)) return s;
    return `https://${s}`;
  }

  private normalizePhone(v: any): string {
    const s = this.cleanText(v);
    if (!s) return "";
    // keep digits only
    const digits = s.replace(/[^\d]/g, "");
    // If user entered like 91XXXXXXXXXX (India) or 60... (MY), accept as-is.
    return digits;
  }

  private cleanPhoneForVCard(v: any): string {
    // vCard accepts + and digits; keep + if starts with + else just digits
    const s = this.cleanText(v);
    if (!s) return "";
    if (s.startsWith("+")) return "+" + s.slice(1).replace(/[^\d]/g, "");
    return s.replace(/[^\d]/g, "");
  }

  private escapeWifi(s: string): string {
    return String(s || "").replace(/([\\;,:"])/g, "\\$1");
  }

  private vcardEscape(s: string): string {
    // vCard escape: \n , ; \
    return String(s || "")
      .replace(/\\/g, "\\\\")
      .replace(/\n/g, "\\n")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,");
  }

  private vcardNFromFullName(full: string): string {
    // N:Family;Given;Additional;Prefix;Suffix
    const clean = String(full || "").trim();
    if (!clean) return ";;;;";
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return `${parts[0]};;;;`;

    const family = parts[parts.length - 1];
    const given = parts.slice(0, parts.length - 1).join(" ");
    return `${family};${given};;;`;
  }

  private toIcsLocal(dt: string): string {
    // expects "YYYY-MM-DDTHH:mm"
    if (!dt) return "";
    const [d, t] = dt.split("T");
    if (!d || !t) return "";
    const [Y, M, D] = d.split("-");
    const [hh, mm] = t.split(":");
    if (!Y || !M || !D || !hh || !mm) return "";
    return `${Y}${M}${D}T${hh}${mm}00`;
  }

  private icsEscape(s: string): string {
    // iCal escaping: backslash, newline, comma, semicolon
    return String(s || "")
      .replace(/\\/g, "\\\\")
      .replace(/\n/g, "\\n")
      .replace(/,/g, "\\,")
      .replace(/;/g, "\\;");
  }
}
