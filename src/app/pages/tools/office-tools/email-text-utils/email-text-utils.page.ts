/* =========================================================
   FILE: src/app/pages/tools/office-tools/email-text-utils/email-text-utils.page.ts
   (FULL REPLACE) — SHARE ENABLED + REQUIRED + TEMPLATES + FAQ + JSON-LD
   ========================================================= */

import { CommonModule, DOCUMENT, isPlatformBrowser } from "@angular/common";
import { Component, Inject, PLATFORM_ID, computed, effect, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";

import { ShareWidgetComponent, SharePayload } from "../../../../shared/share-widget.component";

type Tab = "email" | "signature" | "format" | "replace";
type EmailStyle = "formal" | "neutral" | "friendly" | "urgent" | "apology" | "escalation";
type MissingKey = "to" | "topic" | "action" | "context";

/* ===========================
   ✅ EMAIL TEMPLATES (dropdown)
   - user selects → auto fills → generate
   - user can choose “No template” → manual typing
   =========================== */
type EmailTemplateId =
  | "promo_approval"
  | "status_update"
  | "meeting_request"
  | "bug_fix_ready"
  | "followup_reminder";

type EmailTemplate = {
  id: EmailTemplateId;
  name: string;
  style: EmailStyle;
  topic: string;
  subject: string;
  action: string;
  deadline?: string;
  context: string;
  includeBullets: boolean;
  mentionAttachments: boolean;
  includeSignaturePlaceholder: boolean;
};

const EMAIL_TEMPLATES: readonly EmailTemplate[] = [
  {
    id: "promo_approval",
    name: "Promotion Approval Pending",
    style: "formal",
    topic: "Promotion file approval pending",
    subject: "Action required: Promotion approval pending",
    action: "Please review and approve the promotion file.",
    deadline: "Today EOD",
    context:
      "The promotion file is pending approval. Kindly review the details and approve at your earliest convenience. If changes are required, please share comments.",
    includeBullets: true,
    mentionAttachments: true,
    includeSignaturePlaceholder: true,
  },
  {
    id: "status_update",
    name: "Project Status Update",
    style: "neutral",
    topic: "Project status update",
    subject: "Update: Project status",
    action: "Please review the status and share your feedback.",
    deadline: "",
    context:
      "Sharing a quick status update. Completed items, current blockers (if any), and next planned steps are included below.",
    includeBullets: true,
    mentionAttachments: false,
    includeSignaturePlaceholder: true,
  },
  {
    id: "meeting_request",
    name: "Meeting Request / Quick Sync",
    style: "friendly",
    topic: "Quick sync meeting request",
    subject: "Request: Quick sync",
    action: "Please confirm a suitable time slot.",
    deadline: "This week",
    context:
      "Can we have a quick sync to align on the next steps? Please share your availability and preferred time.",
    includeBullets: true,
    mentionAttachments: false,
    includeSignaturePlaceholder: true,
  },
  {
    id: "bug_fix_ready",
    name: "Bug Fix Ready for QA",
    style: "neutral",
    topic: "Bug fix ready for testing",
    subject: "Update: Fix ready for QA validation",
    action: "Please validate the fix and confirm the results.",
    deadline: "Today / Tomorrow",
    context:
      "The fix has been applied and deployed to the target environment. Requesting QA validation and confirmation. If any issues are found, please share steps to reproduce.",
    includeBullets: true,
    mentionAttachments: false,
    includeSignaturePlaceholder: true,
  },
  {
    id: "followup_reminder",
    name: "Follow-up Reminder",
    style: "formal",
    topic: "Follow-up / reminder",
    subject: "Reminder: Follow-up required",
    action: "Please provide an update and expected timeline.",
    deadline: "Today EOD",
    context:
      "Following up on the pending item. Kindly share the latest status and expected completion timeline.",
    includeBullets: true,
    mentionAttachments: false,
    includeSignaturePlaceholder: true,
  },
] as const;

@Component({
  standalone: true,
  selector: "app-email-text-utils-page",
  imports: [CommonModule, FormsModule, RouterModule, ShareWidgetComponent],
  templateUrl: "./email-text-utils.page.html",
  styleUrl: "./email-text-utils.page.scss",
})
export class EmailTextUtilsPage {
  constructor(
    @Inject(DOCUMENT) private doc: Document,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    // ✅ Share widget enable fix:
    // - always has url + fallback text
    // - AND when output exists, pass a File (many widgets require file OR generated output)
    effect(() => {
      const t = this.tab();
      const mode =
        t === "email"
          ? `Email (${this.emailOutType().toUpperCase()})`
          : t === "signature"
          ? "Signature"
          : t === "format"
          ? "Formatter"
          : "Bulk Replace";

      const subject = (this.emailSubject() || "").trim();
      const draft = (this.outputDraft() || "").trim();

      const safeText =
        draft ||
        "Draft emails and format text locally — privacy-first, runs locally (no uploads).";

      const shareText =
        t === "email" && subject ? `Subject: ${subject}\n\n${safeText}` : safeText;

      // ✅ create a file only in browser, only when output exists
      const file =
        isPlatformBrowser(this.platformId) && draft
          ? new File([draft], `smartutilitiesai-${t}-output.txt`, { type: "text/plain" })
          : null;

      // IMPORTANT: assign a NEW object (OnPush-safe)
      this.sharePayload = {
        title: `SmartUtilitiesAI — ${mode}`,
        text: shareText,
        url: this.currentUrl,
        file,
      };
    });
  }

  // ============ Page copy ============
  privacyLine = "Privacy-first: runs locally in your browser — no uploads.";
  adsenseSafeNote = "No data is uploaded. Everything stays on your device.";
  currentUrl = "https://www.smartutilitiesai.com/tools/office-tools/email-text-utils";

  // ============ Share widget ============
  shareWidgetEnabled = true;
  sharePayload: SharePayload = {
    title: "SmartUtilitiesAI — Email & Text Utilities",
    text: "Privacy-first tools that run locally in your browser.",
    url: this.currentUrl,
    file: null,
  };

  // ============ FAQ (visible + JSON-LD) ============
  faq = [
    { q: "Is this tool free?", a: "Yes. It is free to use and runs locally in your browser." },
    { q: "Is any data uploaded?", a: "No. Your text and drafts stay on your device — no uploads." },
    { q: "Which output is best for Outlook/Gmail?", a: "Use HTML (Email-safe) for consistent formatting in Outlook/Gmail." },
    { q: "Can I edit the generated output?", a: "Yes. The Output area is fully editable before copying or sharing." },
    { q: "Does sharing include my private text?", a: "Sharing uses your current output draft. If you don’t want to share text, clear it first and share just the page link." },
  ];

  ngOnInit() {
    this.setTab("email");
    this.setJsonLdFaq();
  }

  private setJsonLdFaq() {
    if (!isPlatformBrowser(this.platformId)) return;

    const faqJsonLd = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: this.faq.map((x) => ({
        "@type": "Question",
        name: x.q,
        acceptedAnswer: { "@type": "Answer", text: x.a },
      })),
    };

    let script = this.doc.head.querySelector<HTMLScriptElement>("script#jsonld-etu-faq");
    if (!script) {
      script = this.doc.createElement("script");
      script.type = "application/ld+json";
      script.id = "jsonld-etu-faq";
      this.doc.head.appendChild(script);
    }
    script.text = JSON.stringify(faqJsonLd);
  }

  // ============ Tabs ============
  tab = signal<Tab>("email");
  tabLabel = computed(() => {
    const t = this.tab();
    if (t === "email") return "Email";
    if (t === "signature") return "Signature";
    if (t === "format") return "Formatter";
    return "Bulk Replace";
  });

  // ✅ Editable output (source of truth for copy/share/download)
  outputDraft = signal<string>("");

  setTab(t: Tab) {
    this.tab.set(t);
    if (t === "email") this.outputDraft.set("");
    if (t === "signature") {
      this.buildSignature();
      this.syncDraftFromActive();
    }
    if (t === "format") {
      this.runFormatter();
      this.syncDraftFromActive();
    }
    if (t === "replace") {
      this.runReplace();
      this.syncDraftFromActive();
    }
  }

  // ============ ✅ Templates ============
  templates = EMAIL_TEMPLATES;
  selectedTemplateId = signal<EmailTemplateId | "">("");

  applyTemplate(id: EmailTemplateId | "") {
    this.selectedTemplateId.set(id);

    // No template → manual entry (clear required fields)
    if (!id) {
      this.emailStyle.set("neutral");
      this.emailTopic.set("");
      this.emailSubject.set("");
      this.emailAction.set("");
      this.emailDeadline.set("");
      this.emailContext.set("");
      this.emailIncludeBullets.set(true);
      this.emailMentionAttachments.set(false);
      this.emailIncludeSignaturePlaceholder.set(true);

      this.emailPlain.set("");
      this.emailHtml.set("");
      this.outputDraft.set("");
      return;
    }

    const t = this.templates.find((x) => x.id === id);
    if (!t) return;

    // Keep recipient/sender as user typed; template fills the rest
    this.emailStyle.set(t.style);
    this.emailTopic.set(t.topic);
    this.emailSubject.set(t.subject);
    this.emailAction.set(t.action);
    this.emailDeadline.set(t.deadline || "");
    this.emailContext.set(t.context);
    this.emailIncludeBullets.set(t.includeBullets);
    this.emailMentionAttachments.set(t.mentionAttachments);
    this.emailIncludeSignaturePlaceholder.set(t.includeSignaturePlaceholder);

    // Auto-generate now
    this.buildEmail(false);
  }

  // ============ Email required validation ============
  emailStyle = signal<EmailStyle>("neutral");
  emailTo = signal<string>("");
  emailFrom = signal<string>("");
  emailTopic = signal<string>("");
  emailSubject = signal<string>("");
  emailAction = signal<string>("");
  emailDeadline = signal<string>("");
  emailContext = signal<string>("");

  emailIncludeBullets = signal<boolean>(true);
  emailMentionAttachments = signal<boolean>(false);
  emailIncludeSignaturePlaceholder = signal<boolean>(true);

  emailPlain = signal<string>("");
  emailHtml = signal<string>("");
  emailOutType = signal<"plain" | "html">("plain");

  emailMissing = computed(() => {
    const miss: string[] = [];
    if (!this.emailTo().trim()) miss.push("Recipient");
    if (!this.emailTopic().trim()) miss.push("Topic");
    if (!this.emailAction().trim()) miss.push("Action required");
    if (!this.emailContext().trim()) miss.push("Context / details");
    return miss;
  });

  emailCanGenerate = computed(() => this.emailMissing().length === 0);

  isMissing(key: MissingKey) {
    if (key === "to") return !this.emailTo().trim();
    if (key === "topic") return !this.emailTopic().trim();
    if (key === "action") return !this.emailAction().trim();
    return !this.emailContext().trim();
  }

  setEmailOut(t: "plain" | "html") {
    this.emailOutType.set(t);
    if (this.emailPlain() || this.emailHtml()) this.syncDraftFromActive();
  }

  loadEmailSample() {
    this.selectedTemplateId.set(""); // sample is manual sample
    this.emailStyle.set("formal");
    this.emailTo.set("Henry");
    this.emailFrom.set("Santosh");
    this.emailTopic.set("Promotion file approval pending");
    this.emailAction.set("Please review and approve the promotion file.");
    this.emailDeadline.set("Today EOD");
    this.emailContext.set(
      "The promotion file is pending approval. Kindly review the details and approve at your earliest convenience. If changes are required, please share comments."
    );
    this.emailIncludeBullets.set(true);
    this.emailMentionAttachments.set(true);
    this.emailIncludeSignaturePlaceholder.set(true);
    this.buildEmail();
  }

  buildEmail(autoSubject = true) {
    if (!this.emailCanGenerate()) {
      this.emailPlain.set("");
      this.emailHtml.set("");
      this.outputDraft.set("");
      return;
    }

    const style = this.emailStyle();
    const to = this.emailTo().trim();
    const from = (this.emailFrom() || "").trim();
    const topic = this.emailTopic().trim();
    const action = this.emailAction().trim();
    const deadline = (this.emailDeadline() || "").trim();
    const ctx = this.emailContext().trim();

    if (autoSubject && !this.emailSubject().trim()) {
      const prefix =
        style === "urgent" ? "Action required: " :
        style === "escalation" ? "Escalation: " :
        style === "apology" ? "Apology / Update: " : "";
      this.emailSubject.set((prefix + (topic || "Update")).slice(0, 120));
    }

    const subj = this.emailSubject().trim() || topic;

    const greet =
      style === "formal" ? `Dear ${to},` :
      style === "friendly" ? `Hi ${to},` :
      `Hello ${to},`;

    const closing =
      style === "formal" ? "Regards," :
      style === "friendly" ? "Thanks," :
      "Regards,";

    const opener =
      style === "urgent" ? "This is a high-priority request." :
      style === "apology" ? "Apologies for the inconvenience." :
      style === "escalation" ? "Escalating this for immediate attention." :
      style === "formal" ? "I would like to share the following." :
      "Sharing a quick update.";

    const bullets = this.emailIncludeBullets()
      ? [
          "Key points:",
          `• Topic: ${topic}`,
          `• Action: ${action}`,
          deadline ? `• Deadline: ${deadline}` : "",
        ].filter(Boolean).join("\n")
      : "";

    const attach = this.emailMentionAttachments()
      ? "\n\nAttachments: Please refer to the attached file(s).\n"
      : "";

    const sig = this.emailIncludeSignaturePlaceholder()
      ? `\n${closing}\n${from || "{{Your Name}}"}`
      : `\n${closing}\n${from || ""}`.trimEnd();

    const plain = [
      `Subject: ${subj}`,
      "",
      greet,
      "",
      opener,
      "",
      ctx,
      bullets ? `\n${bullets}\n` : "",
      attach ? attach.trimEnd() : "",
      sig.trimEnd(),
    ].join("\n").trim();

    const html = [
      `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.55;color:#111;">`,
      `<div><b>Subject:</b> ${this.esc(subj)}</div>`,
      `<br/>`,
      `<div>${this.esc(greet)}</div>`,
      `<br/>`,
      `<div>${this.esc(opener)}</div>`,
      `<div style="margin-top:10px;white-space:pre-wrap;">${this.esc(ctx)}</div>`,
      bullets ? `<div style="margin-top:12px;"><b>Key points:</b><ul style="margin:6px 0 0 18px;padding:0;">${
        this.bulletsToLi(bullets)
      }</ul></div>` : "",
      this.emailMentionAttachments()
        ? `<div style="margin-top:12px;"><b>Attachments:</b> Please refer to the attached file(s).</div>`
        : "",
      `<br/>`,
      `<div>${this.esc(closing)}<br/>${this.esc(from || "{{Your Name}}")}</div>`,
      `</div>`,
    ].filter(Boolean).join("");

    this.emailPlain.set(plain);
    this.emailHtml.set(html);

    this.syncDraftFromActive();
  }

  private bulletsToLi(bullets: string) {
    return bullets
      .split("\n")
      .filter((l) => l.trim().startsWith("•"))
      .map((l) => `<li>${this.esc(l.replace(/^•\s*/, ""))}</li>`)
      .join("");
  }

  // ============ Signature ============
  logoName = signal<string>("");
  logoDataUrl = signal<string>("");

  sigPlain = signal<string>("");
  sigHtml = signal<string>("");

  sigName = signal<string>("Your Name");
  sigRole = signal<string>("Your Title");
  sigCompany = signal<string>("Your Company");
  sigEmail = signal<string>("name@company.com");
  sigPhone = signal<string>("");
  sigWeb = signal<string>("");
  sigLinkedIn = signal<string>("");
  sigAddress = signal<string>("");

  sigAccent = signal<"purple" | "cyan" | "green" | "gray">("purple");
  sigSep = signal<"line" | "dot" | "none">("line");
  sigDisclaimer = signal<boolean>(false);

  async onPickLogo(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = "";
    if (!f) return;

    if (f.size > 700_000) {
      this.logoName.set("");
      this.logoDataUrl.set("");
      alert("Logo too large. Please use an image under ~700 KB.");
      return;
    }

    this.logoName.set(f.name);
    const data = await this.fileToDataUrl(f);
    this.logoDataUrl.set(data);
    this.buildSignature();
    this.syncDraftFromActive();
  }

  loadSigSample() {
    this.sigName.set("Santosh Kushwaha");
    this.sigRole.set("Packaged App Development Specialist");
    this.sigCompany.set("Accenture");
    this.sigEmail.set("your.email@accenture.com");
    this.sigPhone.set("+60 XXXXXXXX");
    this.sigWeb.set("https://smartutilitiesai.example");
    this.sigLinkedIn.set("https://linkedin.com/in/yourprofile");
    this.sigAddress.set("Malaysia");
    this.sigAccent.set("purple");
    this.sigSep.set("line");
    this.sigDisclaimer.set(true);
    this.buildSignature();
    this.syncDraftFromActive();
  }

  buildSignature() {
    const name = this.sigName().trim();
    const role = this.sigRole().trim();
    const company = this.sigCompany().trim();
    const email = this.sigEmail().trim();
    const phone = this.sigPhone().trim();
    const web = this.sigWeb().trim();
    const li = this.sigLinkedIn().trim();
    const addr = this.sigAddress().trim();
    const logo = this.logoDataUrl();
    const accent = this.sigAccent();

    const accentColor =
      accent === "cyan" ? "#06b6d4" :
      accent === "green" ? "#22c55e" :
      accent === "gray" ? "#6b7280" :
      "#8b5cf6";

    const sepHtml =
      this.sigSep() === "line"
        ? `<div style="height:1px;background:${accentColor};opacity:.35;margin:8px 0;"></div>`
        : this.sigSep() === "dot"
        ? `<div style="color:${accentColor};opacity:.7;margin:8px 0;">• • •</div>`
        : "";

    const plain = [
      name,
      role || "",
      company || "",
      email ? `Email: ${email}` : "",
      phone ? `Phone: ${phone}` : "",
      web ? `Web: ${web}` : "",
      li ? `LinkedIn: ${li}` : "",
      addr ? `Address: ${addr}` : "",
      this.sigDisclaimer() ? "Disclaimer: This email may contain confidential information." : "",
    ].filter(Boolean).join("\n");

    const html = `
<table cellpadding="0" cellspacing="0" border="0" style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.45;color:#111;">
  <tr>
    ${logo ? `<td style="padding-right:12px;vertical-align:top;">
      <img src="${this.escAttr(logo)}" alt="Logo" width="72" style="display:block;border:0;outline:none;"/>
    </td>` : ""}
    <td style="vertical-align:top;">
      <div style="font-size:14px;font-weight:700;color:#111;">${this.esc(name)}</div>
      ${role ? `<div style="color:#374151;">${this.esc(role)}</div>` : ""}
      ${company ? `<div style="color:#374151;">${this.esc(company)}</div>` : ""}
      ${sepHtml}
      <div style="color:#111;">
        ${email ? `📧 <a href="mailto:${this.escAttr(email)}" style="color:${accentColor};text-decoration:none;">${this.esc(email)}</a><br/>` : ""}
        ${phone ? `📞 <span style="color:#111;">${this.esc(phone)}</span><br/>` : ""}
        ${web ? `🌐 <a href="${this.escAttr(web)}" style="color:${accentColor};text-decoration:none;">${this.esc(web)}</a><br/>` : ""}
        ${li ? `🔗 <a href="${this.escAttr(li)}" style="color:${accentColor};text-decoration:none;">LinkedIn</a><br/>` : ""}
        ${addr ? `📍 <span style="color:#6b7280;">${this.esc(addr)}</span><br/>` : ""}
      </div>
      ${this.sigDisclaimer() ? `<div style="margin-top:8px;color:#6b7280;font-size:11.5px;">
        Disclaimer: This email may contain confidential information.
      </div>` : ""}
    </td>
  </tr>
</table>`.trim();

    this.sigPlain.set(plain);
    this.sigHtml.set(html);
  }

  async copySigHtml() { if (this.sigHtml()) await this.copyToClipboard(this.sigHtml()); }
  async copySigPlain() { if (this.sigPlain()) await this.copyToClipboard(this.sigPlain()); }

  // ============ Formatter ============
  fmtInput = signal<string>("");
  fmtTrim = signal<boolean>(true);
  fmtNormalizeNewlines = signal<boolean>(true);
  fmtCollapseSpaces = signal<boolean>(true);
  fmtRemoveBlankLines = signal<boolean>(false);
  fmtFixBullets = signal<boolean>(true);
  fmtSmartQuotes = signal<boolean>(true);
  fmtWrap = signal<number>(72);

  fmtOut = signal<string>("");

  runFormatter() {
    let t = this.fmtInput() || "";

    if (this.fmtNormalizeNewlines()) t = t.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    if (this.fmtSmartQuotes()) {
      t = t.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\u00A0/g, " ");
    }
    if (this.fmtFixBullets()) {
      t = t.replace(/^[\s]*(•|▪|‣|–|—)\s+/gm, "- ");
      t = t.replace(/^\*\s+/gm, "- ");
    }
    if (this.fmtCollapseSpaces()) t = t.replace(/[ \t]+/g, " ");
    if (this.fmtRemoveBlankLines()) t = t.replace(/\n\s*\n+/g, "\n");
    if (this.fmtTrim()) t = t.trim();

    const wrap = this.fmtWrap();
    if (wrap && wrap > 0) t = this.wordWrap(t, wrap);

    this.fmtOut.set(t);
    if (this.tab() === "format") this.syncDraftFromActive();
  }

  private wordWrap(text: string, width: number) {
    return text.split("\n").map((line) => {
      if (!line.trim()) return line;
      if (line.startsWith("- ")) return line;
      let out = "";
      let cur = "";
      for (const w of line.split(" ")) {
        if (!cur) cur = w;
        else if ((cur + " " + w).length <= width) cur += " " + w;
        else { out += (out ? "\n" : "") + cur; cur = w; }
      }
      out += (out ? "\n" : "") + cur;
      return out;
    }).join("\n");
  }

  // ============ Bulk Replace ============
  repInput = signal<string>("");
  repRulesText = signal<string>("foo => bar\n2024 => 2025");
  repCaseSensitive = signal<boolean>(false);
  repUseRegex = signal<boolean>(false);

  repOut = signal<string>("");

  loadReplaceSample() {
    this.repInput.set("Order 2024 is pending. foo should change.\nfoo foo");
    this.repRulesText.set("foo => bar\n2024 => 2025");
    this.repCaseSensitive.set(false);
    this.repUseRegex.set(false);
    this.runReplace();
    this.syncDraftFromActive();
  }

  runReplace() {
    let text = this.repInput() || "";
    const rules = this.parseRules(this.repRulesText() || "");
    const cs = this.repCaseSensitive();
    const useRe = this.repUseRegex();

    for (const r of rules) {
      if (!r.find) continue;
      if (useRe) {
        try {
          const flags = cs ? "g" : "gi";
          text = text.replace(new RegExp(r.find, flags), r.replace);
        } catch {}
      } else {
        text = text.replace(new RegExp(this.escapeRegExp(r.find), cs ? "g" : "gi"), r.replace);
      }
    }
    this.repOut.set(text);
    if (this.tab() === "replace") this.syncDraftFromActive();
  }

  private parseRules(raw: string) {
    const lines = raw.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    return lines.map((line) => {
      const idx = line.indexOf("=>");
      if (idx < 0) return { find: line, replace: "" };
      return { find: line.slice(0, idx).trim(), replace: line.slice(idx + 2).trim() };
    });
  }

  // ============ Output sync ============
  private syncDraftFromActive() {
    const t = this.tab();
    let out = "";

    if (t === "email") out = this.emailOutType() === "html" ? this.emailHtml() : this.emailPlain();
    else if (t === "signature") {
      const plain = this.sigPlain();
      const html = this.sigHtml();
      out = `${plain ? "PLAIN:\n" + plain + "\n\n" : ""}${html ? "HTML:\n" + html : ""}`.trim();
    }
    else if (t === "format") out = this.fmtOut();
    else out = this.repOut();

    this.outputDraft.set(out || "");
  }

  rebuildActive() {
    const t = this.tab();
    if (t === "email") this.buildEmail(false);
    if (t === "signature") this.buildSignature();
    if (t === "format") this.runFormatter();
    if (t === "replace") this.runReplace();
    this.syncDraftFromActive();
  }

  resetAll() {
    this.selectedTemplateId.set("");

    this.emailStyle.set("neutral");
    this.emailTo.set("");
    this.emailFrom.set("");
    this.emailTopic.set("");
    this.emailSubject.set("");
    this.emailAction.set("");
    this.emailDeadline.set("");
    this.emailContext.set("");
    this.emailIncludeBullets.set(true);
    this.emailMentionAttachments.set(false);
    this.emailIncludeSignaturePlaceholder.set(true);
    this.emailOutType.set("plain");

    this.logoName.set("");
    this.logoDataUrl.set("");
    this.sigName.set("Your Name");
    this.sigRole.set("Your Title");
    this.sigCompany.set("Your Company");
    this.sigEmail.set("name@company.com");
    this.sigPhone.set("");
    this.sigWeb.set("");
    this.sigLinkedIn.set("");
    this.sigAddress.set("");
    this.sigAccent.set("purple");
    this.sigSep.set("line");
    this.sigDisclaimer.set(false);
    this.buildSignature();

    this.fmtInput.set("");
    this.runFormatter();

    this.repInput.set("");
    this.repRulesText.set("foo => bar\n2024 => 2025");
    this.runReplace();

    this.outputDraft.set("");
  }

  // ============ Output actions ============
  async copyActiveOutput() {
    const text = (this.outputDraft() || "").trim();
    if (!text) return;
    await this.copyToClipboard(text);
  }

  downloadTxt() {
    const text = (this.outputDraft() || "").trim();
    if (!text) return;
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    this.saveBlob(blob, `email-text-output-${this.tab()}.txt`);
  }

  private saveBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = this.doc.createElement("a");
    a.href = url;
    a.download = filename;
    this.doc.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  private async copyToClipboard(text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = this.doc.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      this.doc.body.appendChild(ta);
      ta.focus();
      ta.select();
      try { this.doc.execCommand("copy"); } finally { this.doc.body.removeChild(ta); }
    }
  }

  private async fileToDataUrl(file: File): Promise<string> {
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  private esc(s: string) {
    return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  private escAttr(s: string) {
    return this.esc(s).replace(/"/g, "&quot;");
  }

  private escapeRegExp(s: string) {
    return String(s || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
}
