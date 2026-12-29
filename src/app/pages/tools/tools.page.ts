import { Component, inject } from "@angular/core";
import { DOCUMENT } from "@angular/common";

import { Hub, ToolHubComponent, tool as t } from "../../shared/ui/tool-hub";
import { SeoService } from "../../shared/seo/seo.service";
import { QR_CATALOG } from "../qr/qr-catalog";
import { flattenDirectory, getDirectoryTree } from "./tools-directory.builder";

const link = (title: string, desc: string, path: string, icon: string) => t(title, desc, path, icon);

@Component({
  standalone: true,
  selector: "app-tools-directory",
  imports: [ToolHubComponent],
  template: `<app-tool-hub [hub]="hub" />`,
})
export class ToolsDirectoryPage {
  readonly hub: Hub = {
    title: "All tools",
    tone: "all",
    search: "Search all tools",
    groups: [
      { title: "Files and media", tab: "Files", tools: [
        link("PDF tools", "Merge, split, compress, sign", "/tools/pdf", "pdf"),
        link("Image tools", "Resize, crop, convert", "/tools/image-tools", "image"),
        link("Audio and video", "Trim, convert, make reels", "/tools/audio-video-studio", "video"),
        link("File converters", "Change one format to another", "/tools/file-conversion", "rotate"),
        link("Compare files", "See what changed", "/tools/file-comparator", "split"),
        link("Device share", "Send files between devices", "/tools/local-share", "upload"),
      ] },
      { title: "Work and money", tab: "Work", tools: [
        link("Calculators", "Loans, salary, tax, shopping", "/tools/calculators", "calc"),
        link("Office tools", "Invoices, data and documents", "/tools/office-tools", "office"),
        link("Excel tools", "Clean, convert and join sheets", "/tools/excel-tools", "grid"),
        link("QR codes", "Wi-Fi, UPI, WhatsApp", "/tools/qr", "qr"),
        link("Developer tools", "Format, validate and generate", "/dev-tools", "code"),
      ] },
      { title: "Safety and everyday", tab: "Safety", tools: [
        link("Security tools", "Passwords, hashes, headers", "/tools/security", "lock"),
        link("Web trust and network", "Speed, device and data checks", "/tools/web-trust", "shield"),
        link("Car tools", "Parking, contact sticker, trip cost", "/tools/car", "car"),
        link("Exam helper", "Study tools for students", "/tools/student-exam-helper", "edit"),
      ] },
    ],
    extra: flattenDirectory(getDirectoryTree()).map((x) => t(x.title, x.desc, x.path, "grid", x.trail.join(" ")))
      .concat(QR_CATALOG.map((c) => t(c.title, c.short, "/tools/qr/" + c.slug, "qr", c.keywords.join(" ")))),
  };

  constructor() {
    const seo = inject(SeoService, { optional: true });
    seo?.setTitle?.("All Tools | SmartUtilitiesAI");
    seo?.setDescription?.("Browse all SmartUtilitiesAI tools in one place: PDF, image, audio and video, calculator, office, QR, security and developer tools.");
    seo?.setCanonical?.(inject(DOCUMENT).location?.href ?? "");
  }
}
