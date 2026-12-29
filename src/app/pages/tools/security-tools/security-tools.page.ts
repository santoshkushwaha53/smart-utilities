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
    faqs: [
      { q: "What can I do with these security tools?", a: "Create strong passwords, see how strong one is, make hashes to verify files or text, and check a website's security headers and CORS settings." },
      { q: "Is what I type uploaded?", a: "No. These tools run in your browser. You paste the headers to be checked yourself, so nothing is fetched from your website." },
      { q: "What makes a strong password?", a: "Length matters most. Use a different password for every account, such as a random passphrase kept in a password manager, and turn on two-step verification." },
      { q: "Is a hash the same as encryption?", a: "No. A hash is a one-way fingerprint and cannot be turned back into the original. MD5 is not safe for security use; use SHA-256 to verify files, and BCrypt for storing passwords." },
      { q: "Which security headers should a website send?", a: "Usually Content-Security-Policy, Strict-Transport-Security, X-Content-Type-Options and Referrer-Policy, plus protection against being framed by other sites. Test changes before making them live." },
    ],
    note: "What you type stays on your device.",
  };

  constructor() {
    inject(Title).setTitle("Security Tools — SmartUtilities");
    inject(Meta).updateTag({ name: "description", content: "Privacy-first security tools: password generator and safety check, hash generator, security headers and CORS checks, all in your browser." });
  }
}
