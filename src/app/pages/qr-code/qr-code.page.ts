import { CommonModule } from "@angular/common";
import { Component, ViewEncapsulation, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";
import QRCode from "qrcode";

import { ShareWidgetComponent, SharePayload } from "../../shared/share-widget.component";
import { QrService } from "../../shared/seo/qr.service";


type QrType =
  | "url"
  | "wifi"
  | "contact"
  | "location"
  | "payment"
  | "email"
  | "phone"
  | "text"
  | "social";

type QrTypeItem = { id: QrType; icon: string; label: string; sub: string };

@Component({
  standalone: true,
  selector: "app-qr-code",
  imports: [CommonModule, FormsModule, RouterModule, ShareWidgetComponent],
  templateUrl: "./qr-code.page.html",
  styleUrl: "./qr-code.page.scss",
  encapsulation: ViewEncapsulation.None,
})
export class QrCodePage {
  private seo = inject(QrService);
faqOpen: boolean[] = [true, false, false, false];
toggleFaq(i: number) {
  this.faqOpen[i] = !this.faqOpen[i];
}


  // UI state
  busy = false;
  toast = "";
  error = "";
  helpOpen = false;

  advanced = false;

  types: QrTypeItem[] = [
    { id: "url", icon: "🌐", label: "Website / Link", sub: "Open any URL instantly" },
    { id: "wifi", icon: "📶", label: "Wi-Fi", sub: "Join Wi-Fi without typing" },
    { id: "contact", icon: "👤", label: "Contact Card", sub: "vCard for visiting cards" },
    { id: "payment", icon: "💳", label: "Payment", sub: "UPI-style scan to pay" },
    { id: "location", icon: "📍", label: "Location", sub: "Open in Google Maps" },
    { id: "text", icon: "📝", label: "Text / Note", sub: "Quick shareable text" },
    { id: "email", icon: "✉️", label: "Email", sub: "Create email draft" },
    { id: "phone", icon: "📞", label: "Phone Call", sub: "Tap to call" },
    { id: "social", icon: "📱", label: "Social Profile", sub: "Open profile link" },
  ];

  type = signal<QrType>("url");
  qrValue = signal<string>("");

  // output
  qrPngUrl: string | null = null;
  qrSvg: string | null = null;

  // share
  shareFile: File | null = null;
  sharePayload: SharePayload = {
    title: "QR Code Generator",
    text: "Generated QR code from SmartUtilities.",
    url: location.href,
    file: null,
  };

  // model
  m: any = {
    url: "",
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
    text: "",
    socialUrl: "",
  };

  constructor() {
  const title = "QR Code Generator — Wi-Fi, Contact, Payment, URL | SmartUtilities";
  const desc =
    "Generate trending QR codes locally in your browser: Wi-Fi, Contact Card (vCard), Payment, Location, URL, Email, Phone, Text. Download PNG/SVG and share instantly.";

  this.seo.setTitle(title);
  this.seo.setDescription(desc);
  this.seo.setCanonical(location.origin + "/tools/qr-code");

this.seo.setJsonLd({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "SoftwareApplication",
      name: "QR Code Generator",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Web",
      description: desc,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }
    },
    {
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "Is this QR generator free to use?",
          acceptedAnswer: { "@type": "Answer", text: "Yes. SmartUtilities QR Code Generator is free and works directly in your browser." }
        },
        {
          "@type": "Question",
          name: "Will my data be uploaded or saved?",
          acceptedAnswer: { "@type": "Answer", text: "No. QR codes are generated locally. Your input data is not uploaded to a server by this tool." }
        },
        {
          "@type": "Question",
          name: "Why does my Contact QR show company name first?",
          acceptedAnswer: { "@type": "Answer", text: "Some scanners prioritize vCard fields differently. Including N and FN ensures the contact name is displayed correctly while company remains in ORG." }
        },
        {
          "@type": "Question",
          name: "Which QR type is most popular?",
          acceptedAnswer: { "@type": "Answer", text: "Wi-Fi QR and Contact (vCard) QR are most popular today, followed by payment and location QR codes." }
        }
      ]
    }
  ]
});

}


  // ---------- UI ----------
  setType(t: QrType) {
    this.type.set(t);
    this.clearOutput();
    this.error = "";
    this.toastMsg("Type selected ✅");
  }

  onInputChange() {
    // keep it clean: clear output only if user edits anything
    this.clearOutput();
  }

  openHelp() { this.helpOpen = true; }
  closeHelp() { this.helpOpen = false; }

  // ---------- Validation ----------
  canGenerate(): boolean {
    const t = this.type();
    switch (t) {
      case "url": return !!this.m.url?.trim();
      case "wifi": return !!this.m.wifiSsid?.trim() && (this.m.wifiSecurity === "nopass" || !!this.m.wifiPassword?.trim());
      case "contact": return !!this.m.name?.trim() || !!this.m.phone?.trim() || !!this.m.email?.trim();
      case "location": return !!this.m.address?.trim();
      case "payment": return !!this.m.upi?.trim() && !!this.m.payName?.trim();
      case "email": return !!this.m.toEmail?.trim();
      case "phone": return !!this.m.callPhone?.trim();
      case "social": return !!this.m.socialUrl?.trim();
      case "text":
      default: return !!this.m.text?.trim();
    }
  }

  // ---------- Build QR content ----------
  private buildValue(): string {
    const t = this.type();
    if (t === "url") return this.m.url.trim();

    if (t === "wifi") {
      const sec = this.m.wifiSecurity || "WPA";
      const ssid = (this.m.wifiSsid || "").trim();
      const pass = (this.m.wifiPassword || "").trim();
      // WIFI format: WIFI:T:WPA;S:MySSID;P:pass;;
      return `WIFI:T:${sec};S:${this.escapeWifi(ssid)};P:${this.escapeWifi(pass)};;`;
    }

   if (t === "contact") {
  const fullName = (this.m.name || "").trim();
  const company = (this.m.company || "").trim();
  const phone = (this.m.phone || "").trim();
  const email = (this.m.email || "").trim();
  const website = (this.m.website || "").trim();

  // Split full name into vCard N fields: Last;First;Middle;Prefix;Suffix
  const parts = fullName.split(/\s+/).filter(Boolean);
  const first = parts.shift() || "";
  const last = parts.join(" ") || "";

  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",

    // ✅ Important: provide N + FN
    `N:${this.vEscape(last)};${this.vEscape(first)};;;`,
    `FN:${this.vEscape(fullName || company || "Contact")}`,

    // Keep ORG separate so it doesn’t replace name in scanners
    company ? `ORG:${this.vEscape(company)}` : "",

    phone ? `TEL;TYPE=CELL:${this.vEscape(phone)}` : "",
    email ? `EMAIL;TYPE=INTERNET:${this.vEscape(email)}` : "",
    website ? `URL:${this.vEscape(website)}` : "",

    "END:VCARD",
  ].filter(Boolean);

  return lines.join("\n");
}


    if (t === "location") {
      return `https://www.google.com/maps?q=${encodeURIComponent(this.m.address.trim())}`;
    }

    if (t === "payment") {
      const pa = this.m.upi.trim();
      const pn = encodeURIComponent((this.m.payName || "").trim());
      const am = (this.m.amount || "").toString().trim();
      const tn = encodeURIComponent((this.m.note || "").trim());
      const parts = [`upi://pay?pa=${encodeURIComponent(pa)}`, `pn=${pn}`];
      if (this.advanced && am) parts.push(`am=${encodeURIComponent(am)}`);
      if (this.advanced && tn) parts.push(`tn=${tn}`);
      return parts.join("&");
    }

    if (t === "email") {
      const to = (this.m.toEmail || "").trim();
      const subject = (this.m.subject || "").trim();
      const body = (this.m.message || "").trim();
      const qs: string[] = [];
      if (subject) qs.push(`subject=${encodeURIComponent(subject)}`);
      if (body) qs.push(`body=${encodeURIComponent(body)}`);
      return `mailto:${to}${qs.length ? "?" + qs.join("&") : ""}`;
    }

    if (t === "phone") return `tel:${(this.m.callPhone || "").trim()}`;
    if (t === "social") return (this.m.socialUrl || "").trim();

    // text
    return (this.m.text || "").trim();
  }

  private escapeWifi(s: string): string {
    // escape characters that break WIFI payload
    return s.replace(/([\\;,:"])/g, "\\$1");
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
      this.qrValue.set(value);

      // PNG (data URL)
      this.qrPngUrl = await QRCode.toDataURL(value, {
        width: 320,
        margin: 2,
        errorCorrectionLevel: "M",
      });

      // SVG (string)
      this.qrSvg = await QRCode.toString(value, {
        type: "svg",
        margin: 2,
        errorCorrectionLevel: "M",
      });

      // build share file from PNG
      const blob = await (await fetch(this.qrPngUrl)).blob();
      this.shareFile = new File([blob], "qr-code.png", { type: "image/png" });

      this.sharePayload = {
        title: "QR Code Generator",
        text: "Generated QR code from SmartUtilities.",
        url: location.href,
        file: this.shareFile,
      };

      this.toastMsg("QR generated ✅");
    } catch (e: any) {
      this.error = e?.message ? String(e.message) : "Failed to generate QR.";
    } finally {
      this.busy = false;
    }
  }
private vEscape(s: string): string {
  // vCard escaping rules
  return String(s || "")
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

  // ---------- Downloads ----------
  downloadPng() {
    if (!this.qrPngUrl) return;
    const a = document.createElement("a");
    a.href = this.qrPngUrl;
    a.download = "qr-code.png";
    a.click();
    this.toastMsg("PNG downloaded ✅");
  }

  downloadSvg() {
    if (!this.qrSvg) return;
    const blob = new Blob([this.qrSvg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = "qr-code.svg";
    a.click();

    URL.revokeObjectURL(url);
    this.toastMsg("SVG downloaded ✅");
  }

  // ---------- Copy helpers ----------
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

  // ---------- Reset/Clear ----------
  resetAll() {
    this.error = "";
    this.toast = "";
    this.helpOpen = false;
    this.advanced = false;

    this.type.set("url");
    this.qrValue.set("");

    this.clearOutput();

    // clear model
    Object.keys(this.m).forEach((k) => (this.m[k] = ""));
    this.m.wifiSecurity = "WPA";
  }

  private clearOutput() {
    this.qrPngUrl = null;
    this.qrSvg = null;
    this.shareFile = null;

    this.sharePayload = {
      title: "QR Code Generator",
      text: "Generated QR code from SmartUtilities.",
      url: location.href,
      file: null,
    };
  }

  private toastMsg(msg: string) {
    this.toast = msg;
    window.clearTimeout((this as any)._t);
    (this as any)._t = window.setTimeout(() => (this.toast = ""), 1600);
  }
  
}
