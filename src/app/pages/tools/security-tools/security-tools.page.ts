import { Component, inject } from "@angular/core";
import { Meta, Title } from "@angular/platform-browser";
import { Hub, ToolHubComponent, tool as t } from "../../../shared/ui/tool-hub";

@Component({
  standalone: true,
  selector: "app-security-tools-page",
  imports: [ToolHubComponent],
  template: `<app-tool-hub [hub]="hub" />`,
})
export class SecurityToolsPage {
  readonly hub: Hub = {
    title: "Security tools",
    tone: "security",
    search: "Search security tools",
    groups: [
      { title: "Passwords and hashes", tab: "Passwords", tools: [
        t("Password generator", "Strong passwords and easy-to-type passphrases", "/tools/security/password-generator", "lock", "random passphrase"),
        t("Password safety lab", "See how strong a password is and why", "/tools/security/password-safety-lab", "shield", "strength checker entropy"),
        t("Hash generator", "SHA-256, SHA-512, MD5, HMAC and BCrypt", "/tools/hash-generator/sha256", "code", "sha md5 hmac bcrypt checksum"),
      ] },
      { title: "Website settings", tab: "Websites", tools: [
        t("Security headers analyzer", "Paste response headers, get a grade and fixes", "/tools/security/headers-analyzer", "search", "csp hsts x-frame-options"),
        t("CORS checker", "Find risky cross-origin settings", "/tools/security/cors-validator", "share", "cors origin api"),
      ] },
      { title: "Also useful", tab: "More", tools: [
        t("Device security check", "Browser permissions and risky files", "/tools/web-trust/device-security-check", "screen"),
        t("Web trust and network", "Speed, device and data tools", "/tools/web-trust", "info"),
      ] },
    ],
    note: "What you type stays on your device.",
  };

  constructor() {
    inject(Title).setTitle("Security Tools — SmartUtilities");
    inject(Meta).updateTag({ name: "description", content: "Privacy-first security tools: password generator and safety check, hash generator, security headers and CORS checks, all in your browser." });
  }
}
