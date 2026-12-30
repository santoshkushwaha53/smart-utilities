import { CommonModule, DOCUMENT, isPlatformBrowser } from "@angular/common";
import { Component, Inject, PLATFORM_ID } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Meta, Title } from "@angular/platform-browser";
import { RouterModule } from "@angular/router";

import { ShareWidgetComponent, SharePayload } from "../../../shared/share-widget.component";

type Tone = "Professional" | "Cool" | "Funny" | "Motivational" | "Aesthetic";
type Platform = "Instagram" | "Reels" | "YouTube" | "Business";
type Tab =
  | "bio"
  | "hashtags"
  | "captions"
  | "fancy"
  | "whatsapp"
  | "hooks"
  | "utm"
  | "calendar"
  | "preview";

@Component({
  standalone: true,
  selector: "app-social-tools",
  imports: [CommonModule, FormsModule, RouterModule, ShareWidgetComponent],
  templateUrl: "./social-tools.page.html",
  styleUrls: ["./social-tools.page.scss"],
})
export class SocialToolsPage {
    
  // =========================
  // Premium UI / Nav
  // =========================
  activeTab: Tab = "bio";
  copiedToast = "";

  // Scroll progress widget
  visible = false;
  progress = 0; // 0..100
  remainingPct = 100;
  remainingMins = 0;

  // =========================
  // BIO (premium)
  // =========================
  bioName = "";
  bioNiche = "";
  bioKeywords = "";
  bioTone: Tone = "Professional";
  bioWebsite = "";
  bioCTA = "DM for collabs";
  bioResult = "";

  // =========================
  // HASHTAGS (premium)
  // =========================
  hashtagKeyword = "";
  hashtagPlatform: Platform = "Instagram";
  hashtagCount = 20;
  hashtagIncludeBrand = true;
  hashtagBrand = "smartutilitiesai";
  hashtagResult = "";

  // =========================
  // CAPTIONS (premium)
  // =========================
  captionKeyword = "";
  captionTone: Tone = "Cool";
  captionCount = 8;
  captionIncludeCTA = true;
  captionResults: string[] = [];

  // =========================
  // FANCY TEXT (premium)
  // =========================
  fancyInput = "";
  fancyResults: Array<{ label: string; value: string }> = [];

  // =========================
  // WHATSAPP (premium)
  // =========================
  waCountry = "91";
  waNumber = "";
  waMessage = "";
  waLink = "";

  // =========================
  // HOOKS (premium / viral)
  // =========================
  hookTopic = "";
  hookAudience = "";
  hookPlatform: Platform = "Reels";
  hookTone: Tone = "Cool";
  hookCount = 12;
  hookResults: string[] = [];

  // =========================
  // UTM Builder (premium)
  // =========================
  utmBaseUrl = "";
  utmSource = "instagram";
  utmMedium = "social";
  utmCampaign = "";
  utmContent = "";
  utmTerm = "";
  utmUrl = "";
busyAction = false;

// Generic download for items that contain outBlob + outName (or fallback)
downloadOne(it: any) {
  if (!it?.outBlob) return;
  const name = (it.outName || it.filename || "smartutilities-social.txt").toString();

  const blob: Blob = it.outBlob instanceof Blob ? it.outBlob : new Blob([String(it.outBlob)], { type: "text/plain" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();

  setTimeout(() => URL.revokeObjectURL(url), 800);
  this.toast("Downloaded ✅");
}

// Generic share for items that contain outBlob + outType (Web Share API Level 2)
async shareOne(it: any) {
  if (!it?.outBlob) return;

  this.busyAction = true;
  try {
    const blob: Blob = it.outBlob instanceof Blob ? it.outBlob : new Blob([String(it.outBlob)], { type: "text/plain" });
    const type = it.outType || blob.type || "text/plain";
    const name = (it.outName || it.filename || "smartutilities-social.txt").toString();

    // @ts-ignore
    if (navigator?.share && navigator?.canShare) {
      const file = new File([blob], name, { type });
      // @ts-ignore
      if (navigator.canShare({ files: [file] })) {
        // @ts-ignore
        await navigator.share({
          title: "SmartUtilitiesAI",
          text: "Shared from SmartUtilitiesAI Social Tools",
          files: [file],
        });
        this.toast("Shared ✅");
        return;
      }
    }

    // Fallback: copy text + URL
    const textFallback = it.text || (type.startsWith("text/") ? await blob.text() : "");
    await this.copy(textFallback || "Shared from SmartUtilitiesAI");
  } catch {
    this.toast("Share failed ❌");
  } finally {
    this.busyAction = false;
  }
}

  // =========================
  // Content Calendar (premium)
  // =========================
  calNiche = "";
  calGoal = "Engagement";
  calDays = 7;
  calResults: Array<{ day: string; idea: string; caption: string; hashtags: string }> = [];

  // =========================
  // Link preview (OG idea helper)
  // =========================
  prevTitle = "SmartUtilitiesAI";
  prevDesc =
    "Privacy-first tools that run locally in your browser. No uploads. No sign-up.";
  prevImage = "";
  prevUrl = "";
  previewSnippet = "";

  // =========================
  // Sharing (your widget)
  // =========================
  sharePayload: SharePayload = {
    title: "Social Media Tools",
    text: "Create bios, captions, hashtags, hooks and more — privacy-first on SmartUtilitiesAI.",
    url: "",
    file: null,
  };

  constructor(
    private meta: Meta,
    private title: Title,
    @Inject(PLATFORM_ID) private platformId: Object,
    @Inject(DOCUMENT) private doc: Document
  ) {}

  // =========================
  // Lifecycle
  // =========================
  ngOnInit() {
    // SSR-safe URL
    const url = this.safeUrl();
    this.sharePayload = { ...this.sharePayload, url };

    // ✅ SEO (meta + canonical + JSON-LD FAQ)
    this.applySeo(url);

    // ✅ Scroll progress widget
    if (isPlatformBrowser(this.platformId)) {
      this.bindScrollProgress();
    }
  }

  ngOnDestroy() {
    if (isPlatformBrowser(this.platformId)) {
      window.removeEventListener("scroll", this.onScroll, { passive: true } as any);
    }
  }

  // =========================
  // Tab
  // =========================
  setTab(t: Tab) {
    this.activeTab = t;
    // light UX: scroll to top of tool area
    if (isPlatformBrowser(this.platformId)) {
      requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
    }
  }

  // =========================
  // Actions: BIO
  // =========================
  generateBio() {
    const name = (this.bioName || "").trim();
    const niche = (this.bioNiche || "").trim();
    const website = (this.bioWebsite || "").trim();
    const cta = (this.bioCTA || "").trim();

    const kws = (this.bioKeywords || "")
      .split(",")
      .map(s => s.trim())
      .filter(Boolean);

    const kwLine = kws.length ? `• ${kws.slice(0, 5).join(" • ")}` : "";
    const nameLine = name ? `${name}` : "Your Name";
    const nicheLine = niche ? `${niche}` : "Creator • Builder • Learner";
    const webLine = website ? `🔗 ${website}` : "";
    const ctaLine = cta ? `💬 ${cta}` : "";

    const packs: Record<Tone, string[]> = {
      Professional: [
        `${nameLine} | ${nicheLine}\n${kwLine}\n${ctaLine}\n${webLine}`.trim(),
        `${nameLine}\n${nicheLine}\n${kwLine}\n${ctaLine}\n${webLine}`.trim(),
        `${nameLine} — ${nicheLine}\n${kwLine}\n${ctaLine}\n${webLine}`.trim(),
      ],
      Cool: [
        `${nameLine}\n${nicheLine}\n${kwLine}\n✨ Stay curious • Keep shipping\n${ctaLine}\n${webLine}`.trim(),
        `${nameLine}\n${nicheLine}\n${kwLine}\n⚡ Build • Learn • Repeat\n${ctaLine}\n${webLine}`.trim(),
        `${nameLine}\n${nicheLine}\n${kwLine}\n🚀 Small steps, big wins\n${ctaLine}\n${webLine}`.trim(),
      ],
      Funny: [
        `${nameLine}\n${nicheLine}\n${kwLine}\n😂 Powered by coffee & deadlines\n${ctaLine}\n${webLine}`.trim(),
        `${nameLine}\n${nicheLine}\n${kwLine}\n🧠 Brain: 1% • Confidence: 99%\n${ctaLine}\n${webLine}`.trim(),
        `${nameLine}\n${nicheLine}\n${kwLine}\n🤝 Here for memes & progress\n${ctaLine}\n${webLine}`.trim(),
      ],
      Motivational: [
        `${nameLine}\n${nicheLine}\n${kwLine}\n🏁 Discipline beats motivation\n${ctaLine}\n${webLine}`.trim(),
        `${nameLine}\n${nicheLine}\n${kwLine}\n🌱 Grow daily. Don’t quit.\n${ctaLine}\n${webLine}`.trim(),
        `${nameLine}\n${nicheLine}\n${kwLine}\n📈 Improve 1% every day\n${ctaLine}\n${webLine}`.trim(),
      ],
      Aesthetic: [
        `${nameLine}\n${nicheLine}\n${kwLine}\n🌙 soft life • sharp goals\n${ctaLine}\n${webLine}`.trim(),
        `${nameLine}\n${nicheLine}\n${kwLine}\n🕊 minimal mind • maximal dreams\n${ctaLine}\n${webLine}`.trim(),
        `${nameLine}\n${nicheLine}\n${kwLine}\n✨ calm energy • bold moves\n${ctaLine}\n${webLine}`.trim(),
      ],
    };

    this.bioResult = this.pick(packs[this.bioTone]);
    this.updateShareText("Bio generated:\n" + this.bioResult);
  }

  // =========================
  // Actions: HASHTAGS
  // =========================
  generateHashtags() {
    const key = (this.hashtagKeyword || "").trim().toLowerCase();
    const base = this.seedHashtags(key, this.hashtagPlatform);

    let uniq = Array.from(new Set(base));
    if (this.hashtagIncludeBrand && this.hashtagBrand.trim()) {
      uniq = [this.hashtagBrand.trim().replace(/^#/, ""), ...uniq];
    }

    uniq = uniq.slice(0, this.clamp(this.hashtagCount, 5, 30));
    this.hashtagResult = uniq.map(h => (h.startsWith("#") ? h : `#${h}`)).join(" ");

    this.updateShareText("Hashtags:\n" + this.hashtagResult);
  }

  // =========================
  // Actions: CAPTIONS
  // =========================
  generateCaptions() {
    const key = (this.captionKeyword || "").trim();
    const n = this.clamp(this.captionCount, 3, 20);

    const packs: Record<Tone, string[]> = {
      Professional: [
        `Working on ${key || "something useful"} — clarity, speed, results.`,
        `Building systems that scale. ${key ? `Today: ${key}.` : ""}`,
        `Focus on the fundamentals. Consistency wins.`,
        `Progress over perfection.`,
      ],
      Cool: [
        `${key || "New drop"} 🔥 keep it moving.`,
        `Less talk, more ship 🚀`,
        `Energy up. Standards higher.`,
        `Glow up in progress ✨`,
      ],
      Funny: [
        `${key || "Today"}: 10% work, 90% “why is this not working?” 😅`,
        `If you need me, I’m debugging my life.`,
        `Posting this so I look productive.`,
        `Mood: loading… ⏳`,
      ],
      Motivational: [
        `No shortcuts. Just work. 💪`,
        `Future you will thank you.`,
        `Small steps. Big change.`,
        `Show up. Every day.`,
      ],
      Aesthetic: [
        `quiet mornings, loud dreams 🌙`,
        `soft glow, strong goals ✨`,
        `create, breathe, repeat`,
        `let it be simple`,
      ],
    };

    const out: string[] = [];
    for (let i = 0; i < n; i++) out.push(this.pick(packs[this.captionTone]).replace(/\s+/g, " ").trim());

    // Premium: CTA add-on
    if (this.captionIncludeCTA) {
      const ctas = [
        "Save this for later ✅",
        "Follow for more tips ✨",
        "Comment ‘YES’ if you want the template 👇",
        "DM me for details 💬",
      ];
      for (let i = 0; i < out.length; i++) {
        if (Math.random() < 0.55) out[i] = `${out[i]} — ${this.pick(ctas)}`;
      }
    }

    this.captionResults = out;
    this.updateShareText("Captions:\n" + this.captionResults.slice(0, 6).join("\n"));
  }

  // =========================
  // Actions: FANCY TEXT
  // =========================
  generateFancy() {
    const s = this.fancyInput ?? "";
    const clean = s.normalize("NFKD");

    const styles: Array<{ label: string; map?: (x: string) => string }> = [
      { label: "Bold Serif", map: (x) => this.mapAlpha(x, "𝐀", "𝐚", "𝟎") },
      { label: "Italic Serif", map: (x) => this.mapAlpha(x, "𝐴", "𝑎", "𝟢") },
      { label: "Bold Italic", map: (x) => this.mapAlpha(x, "𝑨", "𝒂", "𝟎") },
      { label: "Fullwidth", map: (x) => this.fullWidth(x) },
      { label: "Monospace", map: (x) => this.mapAlpha(x, "𝙰", "𝚊", "𝟶") },
      { label: "Small Caps", map: (x) => this.smallCaps(x) },
      { label: "Bubble", map: (x) => this.bubble(x) },
      { label: "Reverse", map: (x) => x.split("").reverse().join("") },
    ];

    this.fancyResults = styles.map(st => ({ label: st.label, value: st.map ? st.map(clean) : clean }));
    this.updateShareText("Fancy text:\n" + (this.fancyResults[0]?.value || clean));
  }

  // =========================
  // Actions: WHATSAPP
  // =========================
  generateWhatsApp() {
    const cc = (this.waCountry || "").replace(/\D+/g, "");
    const num = (this.waNumber || "").replace(/\D+/g, "");
    const msg = (this.waMessage || "").trim();

    if (!cc || !num) {
      this.waLink = "";
      return;
    }
    const text = msg ? `?text=${encodeURIComponent(msg)}` : "";
    this.waLink = `https://wa.me/${cc}${num}${text}`;
    this.updateShareText("WhatsApp link:\n" + this.waLink);
  }

  // =========================
  // Actions: HOOKS (viral premium)
  // =========================
  generateHooks() {
    const topic = (this.hookTopic || "").trim();
    const aud = (this.hookAudience || "").trim();
    const n = this.clamp(this.hookCount, 5, 25);

    const t = topic || "this";
    const a = aud ? `for ${aud}` : "";

    const base = [
      `Stop scrolling — ${t} will change the way you think ${a}.`,
      `Nobody tells you this about ${t}…`,
      `If you’re struggling with ${t}, do this instead ✅`,
      `I wish I knew this before starting ${t}.`,
      `3 mistakes everyone makes with ${t} (don’t be one of them).`,
      `Here’s the fastest way to improve ${t} — saved you hours.`,
      `The simple checklist I use for ${t} ${a}.`,
      `This is why your ${t} isn’t working (fix in 30 seconds).`,
      `One mindset shift that makes ${t} easy.`,
      `Do you want the template for ${t}? Comment “SEND”.`,
    ];

    const byTone: Record<Tone, string[]> = {
      Professional: [
        `A practical framework for ${t} ${a}.`,
        `Here’s a proven process for ${t} ${a}.`,
        `Avoid these common mistakes in ${t}.`,
      ],
      Cool: [
        `This ${t} hack is underrated 🔥`,
        `Low effort, high impact: ${t}.`,
        `You’re one tweak away from better ${t}.`,
      ],
      Funny: [
        `Me before ${t}: 😎  Me after ${t}: 🤯`,
        `POV: you try ${t} and it actually works 😂`,
        `If ${t} was easy, everyone would do it 😅`,
      ],
      Motivational: [
        `Don’t quit. Fix this one thing in ${t}.`,
        `You’re closer than you think — ${t} ${a}.`,
        `Consistency > motivation. Start ${t} today.`,
      ],
      Aesthetic: [
        `soft steps, strong results — ${t}`,
        `quiet work, loud outcomes — ${t}`,
        `keep it simple, keep it you — ${t}`,
      ],
    };

    const platformBoost: Record<Platform, string[]> = {
      Instagram: ["Save this ✅", "Share with a friend 👇", "Follow for more ✨"],
      Reels: ["Watch till the end 👀", "Save this for later ✅", "Try this today 🔥"],
      YouTube: ["Full breakdown in comments 👇", "Subscribe for more ✅", "Short & useful ⚡"],
      Business: ["DM for details 💬", "Comment 'INFO' 👇", "Book a call 📅"],
    };

    const hooks: string[] = [];
    const extra = [...byTone[this.hookTone], ...platformBoost[this.hookPlatform], ...base];
    for (let i = 0; i < n; i++) hooks.push(this.pick(extra));

    this.hookResults = hooks;
    this.updateShareText("Hooks:\n" + this.hookResults.slice(0, 8).join("\n"));
  }

  // =========================
  // Actions: UTM Builder (premium)
  // =========================
  buildUtm() {
    const base = (this.utmBaseUrl || "").trim();
    if (!base) {
      this.utmUrl = "";
      return;
    }

    const url = new URL(base, this.safeOriginFallback(base));
    const setIf = (k: string, v: string) => {
      const val = (v || "").trim();
      if (val) url.searchParams.set(k, val);
    };

    setIf("utm_source", this.utmSource);
    setIf("utm_medium", this.utmMedium);
    setIf("utm_campaign", this.utmCampaign);
    setIf("utm_content", this.utmContent);
    setIf("utm_term", this.utmTerm);

    this.utmUrl = url.toString();
    this.updateShareText("UTM link:\n" + this.utmUrl);
  }

  // =========================
  // Actions: Content Calendar (premium)
  // =========================
  generateCalendar() {
    const niche = (this.calNiche || "").trim() || "your niche";
    const days = this.clamp(this.calDays, 3, 30);
    const goal = (this.calGoal || "").trim() || "Engagement";

    const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const ideasPool = [
      `My biggest lesson in ${niche}`,
      `3 quick tips for ${niche}`,
      `Before vs After in ${niche}`,
      `Common mistakes in ${niche} (and fixes)`,
      `Tools I use for ${niche}`,
      `Behind the scenes of ${niche}`,
      `A simple checklist for ${niche}`,
      `Q&A: answer 5 questions about ${niche}`,
      `One myth about ${niche} (debunked)`,
      `My routine/workflow for ${niche}`,
    ];

    const ctaPool = [
      "Save this ✅",
      "Share with a friend 👇",
      "Follow for more ✨",
      "Comment 'YES' for part 2 👇",
    ];

    const res: Array<{ day: string; idea: string; caption: string; hashtags: string }> = [];
    for (let i = 0; i < days; i++) {
      const d = dayNames[i % 7] + ` (Day ${i + 1})`;
      const idea = this.pick(ideasPool);
      const caption = `${idea} — goal: ${goal}. ${this.pick(ctaPool)}`;
      const hashtags = this.seedHashtags(niche.replace(/\s+/g, ""), "Instagram")
        .slice(0, 14)
        .map(h => `#${h}`)
        .join(" ");
      res.push({ day: d, idea, caption, hashtags });
    }

    this.calResults = res;
    this.updateShareText("Content plan:\n" + res.slice(0, 4).map(x => `${x.day}: ${x.idea}`).join("\n"));
  }

  // =========================
  // Actions: Link Preview helper (OG copy)
  // =========================
  buildPreviewSnippet() {
    const title = (this.prevTitle || "").trim() || "Title";
    const desc = (this.prevDesc || "").trim() || "Description";
    const url = (this.prevUrl || "").trim() || this.safeUrl();
    const img = (this.prevImage || "").trim();

    this.previewSnippet =
`OG Title: ${title}
OG Description: ${desc}
Canonical/URL: ${url}${img ? `\nOG Image: ${img}` : ""}

Tip: Keep title under ~60 chars, description under ~160 chars.`;

    this.updateShareText("Link preview copy:\n" + this.previewSnippet);
  }

  // =========================
  // Sharing helpers
  // =========================
  async copy(text: string) {
    const t = (text ?? "").toString();
    if (!t) return;
    try {
      await navigator.clipboard.writeText(t);
      this.toast("Copied ✅");
    } catch {
      const ta = this.doc.createElement("textarea");
      ta.value = t;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      this.doc.body.appendChild(ta);
      ta.focus();
      ta.select();
      try {
        this.doc.execCommand("copy");
        this.toast("Copied ✅");
      } finally {
        this.doc.body.removeChild(ta);
      }
    }
  }

  // Quick native share (optional)
  async quickShare(text: string) {
    const payload = { title: "SmartUtilitiesAI", text, url: this.safeUrl() };
    try {
      // @ts-ignore
      if (isPlatformBrowser(this.platformId) && navigator?.share) {
        // @ts-ignore
        await navigator.share(payload);
      } else {
        await this.copy(`${text}\n${payload.url}`);
      }
    } catch {
      await this.copy(`${text}\n${payload.url}`);
    }
  }

  private updateShareText(text: string) {
    this.sharePayload = {
      ...this.sharePayload,
      title: "Social Media Tools",
      text: text.length > 700 ? text.slice(0, 700) + "…" : text,
      url: this.safeUrl(),
      file: null,
    };
  }

  // =========================
  // SEO
  // =========================
  private applySeo(url: string) {
    const pageTitle =
      "Social Media Tools – Bio, Hashtags, Captions, Hooks, WhatsApp Link, UTM Builder";
    const desc =
      "Create social media content fast: bios, captions, hashtags, viral hooks, WhatsApp links, UTM tracking URLs and content plans. Runs locally in your browser — privacy-first.";

    this.title.setTitle(pageTitle);

    this.meta.updateTag({ name: "description", content: desc });
    this.meta.updateTag({ name: "robots", content: "index,follow" });

    // Open Graph
    this.meta.updateTag({ property: "og:type", content: "website" });
    this.meta.updateTag({ property: "og:title", content: pageTitle });
    this.meta.updateTag({ property: "og:description", content: desc });
    this.meta.updateTag({ property: "og:url", content: url });
    this.meta.updateTag({ property: "og:site_name", content: "SmartUtilitiesAI" });

    // Twitter
    this.meta.updateTag({ name: "twitter:card", content: "summary" });
    this.meta.updateTag({ name: "twitter:title", content: pageTitle });
    this.meta.updateTag({ name: "twitter:description", content: desc });

    // Canonical
    this.setCanonical(url);

    // JSON-LD FAQ (safe + SEO)
    const faqJsonLd = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      "mainEntity": [
        {
          "@type": "Question",
          "name": "Is SmartUtilitiesAI Social Media Tools private?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Yes. These tools run locally in your browser. No files or text are uploaded to a server."
          }
        },
        {
          "@type": "Question",
          "name": "What can I generate here?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "You can generate bios, captions, hashtags, fancy text styles, viral hooks, WhatsApp links, UTM tracking URLs and simple content calendar ideas."
          }
        },
        {
          "@type": "Question",
          "name": "Can I use the generated content commercially?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Yes. You can use the output for your posts and business. For best results, personalize it to match your brand voice."
          }
        }
      ]
    };

    this.setJsonLd("jsonld-social-faq", faqJsonLd);
  }

  private setCanonical(url: string) {
    if (!isPlatformBrowser(this.platformId)) return;
    const head = this.doc.head;
    let link = head.querySelector<HTMLLinkElement>("link[rel='canonical']");
    if (!link) {
      link = this.doc.createElement("link");
      link.setAttribute("rel", "canonical");
      head.appendChild(link);
    }
    link.setAttribute("href", url);
  }

  private setJsonLd(id: string, json: any) {
    if (!isPlatformBrowser(this.platformId)) return;
    const head = this.doc.head;
    let script = head.querySelector<HTMLScriptElement>(`script#${id}`);
    if (!script) {
      script = this.doc.createElement("script");
      script.type = "application/ld+json";
      script.id = id;
      head.appendChild(script);
    }
    script.text = JSON.stringify(json);
  }

  private safeUrl(): string {
    try {
      if (isPlatformBrowser(this.platformId)) return location.href;
    } catch {}
    return "https://www.smartutilitiesai.com/tools/social";
  }

  private safeOriginFallback(base: string): string {
    try {
      if (isPlatformBrowser(this.platformId)) return location.origin;
    } catch {}
    // If SSR or invalid base: try common domain
    return "https://www.smartutilitiesai.com";
  }

  // =========================
  // Scroll progress widget (your code idea)
  // =========================
  private bindScrollProgress() {
    window.addEventListener("scroll", this.onScroll, { passive: true });
    this.onScroll();
  }

  private onScroll = () => {
    const docEl = this.doc.documentElement;
    const body = this.doc.body;

    const scrollTop = window.scrollY || docEl.scrollTop || body.scrollTop || 0;
    const scrollHeight = Math.max(docEl.scrollHeight, body.scrollHeight);
    const clientHeight = Math.max(docEl.clientHeight, window.innerHeight || 0);

    const max = Math.max(1, scrollHeight - clientHeight);
    const pct = Math.max(0, Math.min(100, Math.round((scrollTop / max) * 100)));

    this.progress = pct;
    this.remainingPct = 100 - pct;
    this.visible = scrollTop > 240;

    // Estimate remaining reading time by remaining pixels (rough)
    const remainingPx = max - scrollTop;
    const pxPerMin = 2200; // tuned for dense pages
    const mins = Math.round(remainingPx / pxPerMin);
    this.remainingMins = Math.max(0, Math.min(30, mins));
  };

  scrollToTop() {
    if (!isPlatformBrowser(this.platformId)) return;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // =========================
  // Common helpers
  // =========================
  private pick<T>(arr: T[]): T {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  private clamp(n: number, a: number, b: number) {
    const x = Number.isFinite(n) ? n : a;
    return Math.max(a, Math.min(b, x));
  }

  private toast(msg: string) {
    this.copiedToast = msg;
    setTimeout(() => (this.copiedToast = ""), 1400);
  }

  private seedHashtags(keyword: string, platform: Platform): string[] {
    const k = (keyword || "").replace(/\s+/g, "").toLowerCase();
    const common = [
      k,
      `${k}life`,
      `${k}daily`,
      `${k}tips`,
      `${k}love`,
      `${k}community`,
      "trending",
      "viral",
      "creator",
      "contentcreator",
      "instadaily",
      "explorepage",
      "smallbusiness",
      "entrepreneur",
      "motivation",
      "success",
      "reels",
      "shorts",
    ].filter(Boolean);

    const byPlatform: Record<Platform, string[]> = {
      Instagram: ["instagram", "instagood", "insta", "photooftheday", "reelsinstagram", "explore"],
      Reels: ["reels", "reelitfeelit", "reelsvideo", "reelsdaily", "reelsindia", "viralreels"],
      YouTube: ["youtube", "youtuber", "shorts", "ytshorts", "creatorstudio", "subscribe"],
      Business: ["business", "startup", "marketing", "branding", "sales", "leadgeneration"],
    };

    const extras = byPlatform[platform] || [];
    const combos = [
      ...common,
      ...extras,
      `${k}inspiration`,
      `${k}ideas`,
      `${k}2026`,
      "privacyfirst",
      "smartutilitiesai",
    ];

    return combos
      .map(x => x.trim())
      .filter(Boolean)
      .map(x => (x.startsWith("#") ? x.slice(1) : x));
  }

  // Fancy text helpers
  private mapAlpha(s: string, A: string, a: string, zero: string) {
    const A0 = A.codePointAt(0)!;
    const a0 = a.codePointAt(0)!;
    const z0 = zero.codePointAt(0)!;
    let out = "";
    for (const ch of s) {
      const c = ch.codePointAt(0)!;
      if (c >= 65 && c <= 90) out += String.fromCodePoint(A0 + (c - 65));
      else if (c >= 97 && c <= 122) out += String.fromCodePoint(a0 + (c - 97));
      else if (c >= 48 && c <= 57) out += String.fromCodePoint(z0 + (c - 48));
      else out += ch;
    }
    return out;
  }

  private fullWidth(s: string) {
    let out = "";
    for (const ch of s) {
      const c = ch.codePointAt(0)!;
      if (c === 32) out += "　";
      else if (c >= 33 && c <= 126) out += String.fromCodePoint(0xff00 + c - 0x20);
      else out += ch;
    }
    return out;
  }

  private smallCaps(s: string) {
    const map: Record<string, string> = {
      a: "ᴀ",
      b: "ʙ",
      c: "ᴄ",
      d: "ᴅ",
      e: "ᴇ",
      f: "ꜰ",
      g: "ɢ",
      h: "ʜ",
      i: "ɪ",
      j: "ᴊ",
      k: "ᴋ",
      l: "ʟ",
      m: "ᴍ",
      n: "ɴ",
      o: "ᴏ",
      p: "ᴘ",
      q: "ǫ",
      r: "ʀ",
      s: "ꜱ",
      t: "ᴛ",
      u: "ᴜ",
      v: "ᴠ",
      w: "ᴡ",
      x: "x",
      y: "ʏ",
      z: "ᴢ",
    };
    return s
      .split("")
      .map(ch => {
        const low = ch.toLowerCase();
        return map[low] ? map[low] : ch;
      })
      .join("");
  }

  private bubble(s: string) {
    const A = "Ⓐ".codePointAt(0)!;
    const a = "ⓐ".codePointAt(0)!;
    const one = "①".codePointAt(0)!;
    let out = "";
    for (const ch of s) {
      const c = ch.codePointAt(0)!;
      if (c >= 65 && c <= 90) out += String.fromCodePoint(A + (c - 65));
      else if (c >= 97 && c <= 122) out += String.fromCodePoint(a + (c - 97));
      else if (c >= 49 && c <= 57) out += String.fromCodePoint(one + (c - 49));
      else out += ch;
    }
    return out;
  }
}
