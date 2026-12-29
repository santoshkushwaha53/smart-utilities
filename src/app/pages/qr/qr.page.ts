import { Component, inject, PLATFORM_ID } from "@angular/core";
import { isPlatformBrowser } from "@angular/common";

import { Hub, ToolHubComponent, tool as t } from "../../shared/ui/tool-hub";
import { QrService } from "../../shared/seo/qr.service";
import { QR_CATALOG } from "./qr-catalog";
import { QR_SEGMENTS } from "./qr-segments";

const ICONS: Record<string, string> = { wifi: "screen", contact: "info", upi: "money", whatsapp: "chat", url: "share", email: "mail", sms: "chat", location: "search", event: "grid", menu: "office", brochure: "pdf" };

function groups() {
  const listed = new Set<string>();
  return QR_SEGMENTS.map((s) => ({
    title: s.title,
    tab: s.title.split(" ")[0],
    tools: s.slugs
      .filter((slug) => !listed.has(slug) && !!listed.add(slug))
      .flatMap((slug) => {
        const c = QR_CATALOG.find((x) => x.slug === slug);
        return c ? [t(c.title.replace(/ Generator$/, ""), c.short, "/tools/qr/" + c.slug, ICONS[c.slug] ?? "qr", c.keywords.join(" ") + " " + s.title)] : [];
      }),
  })).filter((g) => g.tools.length);
}

@Component({
  standalone: true,
  selector: "app-qr-hub",
  imports: [ToolHubComponent],
  template: `<app-tool-hub [hub]="hub" />`,
})
export class QrHubPage {
  readonly hub: Hub = {
    title: "QR code generators",
    tone: "qr",
    search: "Search, e.g. Wi-Fi, UPI, menu",
    groups: groups(),
    note: "Scan a new code with your own phone before you print it.",
  };

  constructor() {
    const seo = inject(QrService);
    seo.setTitle("QR Code Generator (India) — Wi-Fi, UPI, WhatsApp, vCard | SmartUtilities");
    seo.setDescription("Generate trending QR codes for India: UPI payment, WhatsApp chat, Wi-Fi, vCard visiting card, Google Maps, URL and more. Free and privacy-first.");
    seo.setCanonical((isPlatformBrowser(inject(PLATFORM_ID)) ? window.location.origin : "") + "/tools/qr-code");
  }
}
