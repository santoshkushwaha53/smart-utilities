import { Component } from "@angular/core";
import { Hub, ToolHubComponent, tool as t } from "../../shared/ui/tool-hub";

@Component({
  standalone: true,
  selector: "app-web-trust-home-page",
  imports: [ToolHubComponent],
  template: `<app-tool-hub [hub]="hub" />`,
})
export class WebTrustHomePage {
  readonly hub: Hub = {
    title: "Web trust and network",
    tone: "trust",
    search: "Search, e.g. speed or data",
    groups: [
      { title: "Internet", tools: [
        t("Internet speed test", "Download, upload and delay", "/tools/web-trust/internet-speed-test", "rotate", "wifi latency network"),
        t("Data usage calculator", "Estimate data for browsing, calls and streaming", "/tools/web-trust/data-usage-calculator", "database", "mobile plan gb"),
      ] },
      { title: "Your device", tab: "Device", tools: [
        t("Device security check", "Permissions, storage and risky files", "/tools/web-trust/device-security-check", "shield", "privacy permissions"),
        t("Device system assistant", "CPU, memory, graphics, battery and network", "/tools/web-trust/device-system-assistant", "screen", "hardware info"),
      ] },
      { title: "Also useful", tab: "More", tools: [
        t("Security tools", "Passwords, hashes and headers", "/tools/security", "lock"),
      ] },
    ],
    faqs: [
      { q: "Can these checks tell me a website is safe?", a: "No. These tools look at your own connection and device. For an unfamiliar website, check the address carefully and do not enter payment details if unsure." },
      { q: "Is the data usage figure exact?", a: "No. It is an estimate, because real use depends on the app, video quality and device." },
    ],
  };
}
