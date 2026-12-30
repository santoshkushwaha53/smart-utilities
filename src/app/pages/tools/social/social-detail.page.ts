/* =========================================================
   FILE: src/app/pages/tools/social/social-detail/social-detail.page.ts
   (FULL REPLACE) — production-safe, no breaking
   - Fixes TrustHero effect (no missing seoTitle/cfg funcs)
   - Makes tool reactive using signal()
   - Updates all tool reads to this.tool()
   ========================================================= */

import { CommonModule, DOCUMENT, isPlatformBrowser } from "@angular/common";
import { Component, Inject, PLATFORM_ID, inject, signal, effect } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Meta, Title } from "@angular/platform-browser";
import { ActivatedRoute, RouterModule } from "@angular/router";

import { findSocialTool } from "./social.registry";

/* ✅ If you have your share widget already, enable it */
import { ShareWidgetComponent, SharePayload } from "../../../shared/share-widget.component";
import { TrustHeroService } from "../../../shared/trust-hero/trust-hero.service";

type Tone = "Professional" | "Cool" | "Funny" | "Motivational" | "Aesthetic";
type Platform = "Instagram" | "Reels" | "YouTube" | "Business";

type SeoDetail = {
  title: string;
  intro: string;
  useCases: string[];
  tips: string[];
  faq: Array<{ q: string; a: string }>;
};

@Component({
  standalone: true,
  selector: "app-social-detail",
  imports: [CommonModule, FormsModule, RouterModule, ShareWidgetComponent],
  templateUrl: "./social-detail.page.html",
  styleUrls: ["./social-detail.page.scss"],
})
export class SocialDetailPage {
  slug = "";

  /** ✅ tool is now reactive (signal) */
  tool = signal(findSocialTool("instagram-bio-generator"));

  copiedToast = "";
  currentUrl = "https://www.smartutilitiesai.com/tools/social/instagram-bio-generator";

  /** ✅ TrustHeroService injected */
  private trustHero = inject(TrustHeroService);

  /* Share widget */
  shareWidgetEnabled = true;
  sharePayload: SharePayload = {
    title: "SmartUtilitiesAI",
    text: "Privacy-first social tools that run locally in your browser.",
    url: this.currentUrl,
    file: null,
  };

  /* SEO content for AdSense + Google */
  detail!: SeoDetail;
ngOnDestroy(): void 
  {
    this.trustHero.clear();
  }
  // bio
  bioName = "";
  bioNiche = "";
  bioKeywords = "";
  bioTone: Tone = "Professional";
  bioWebsite = "";
  bioCTA = "DM for collabs";
  bioResult = "";

  // hashtags
  hashtagKeyword = "";
  hashtagPlatform: Platform = "Instagram";
  hashtagCount = 20;
  hashtagIncludeBrand = true;
  hashtagBrand = "smartutilitiesai";
  hashtagResult = "";

  // captions
  captionKeyword = "";
  captionTone: Tone = "Cool";
  captionCount = 8;
  captionIncludeCTA = true;
  captionResults: string[] = [];

  // hooks
  hookTopic = "";
  hookAudience = "";
  hookPlatform: Platform = "Reels";
  hookTone: Tone = "Cool";
  hookCount = 12;
  hookResults: string[] = [];

  // fancy
  fancyInput = "";
  fancyResults: Array<{ label: string; value: string }> = [];

  // whatsapp
  waCountry = "91";
  waNumber = "";
  waMessage = "";
  waLink = "";

  // utm
  utmBaseUrl = "";
  utmSource = "instagram";
  utmMedium = "social";
  utmCampaign = "";
  utmContent = "";
  utmTerm = "";
  utmUrl = "";

  // link preview
  prevTitle = "";
  prevDesc = "";
  prevImage = "";
  prevUrl = "";
  previewSnippet = "";

  constructor(
    private meta: Meta,
    private title: Title,
    private route: ActivatedRoute,
    @Inject(PLATFORM_ID) private platformId: Object,
    @Inject(DOCUMENT) private doc: Document
  ) {
    /** ✅ HERO TITLE AUTO UPDATE (reacts when tool signal changes) */
    effect(() => {
      const t = this.tool();

      const heroTitle = t?.seoTitle || t?.title || "Social Tool";
      const heroDesc =
        t?.seoDesc || "Privacy-first social tools that run locally in your browser.";

      this.trustHero.set({
        title: heroTitle,
        subtitle: heroDesc,
        enabled: true,
      });
    });
  }

  ngOnInit() {
    const slug = this.route.snapshot.paramMap.get("slug") || "instagram-bio-generator";
    this.slug = slug;

    const found = findSocialTool(slug);
    this.tool.set(found || findSocialTool("instagram-bio-generator"));

    this.currentUrl = `https://www.smartutilitiesai.com/tools/social/${this.slug}`;

    const t = this.tool();

    this.prevTitle = t?.seoTitle || "SmartUtilitiesAI";
    this.prevDesc =
      t?.seoDesc || "Privacy-first tools that run locally in your browser. No uploads.";
    this.prevUrl = this.currentUrl;

    this.detail = this.buildDetails(this.slug);

    // SEO meta + canonical + JSON-LD FAQ
    this.applySeo(
      t?.seoTitle || "Social Tool",
      t?.seoDesc || "",
      this.currentUrl,
      t?.keywords || [],
      this.detail?.faq || []
    );

    // Share payload
    this.sharePayload = {
      title: t?.title || "SmartUtilitiesAI",
      text: t?.seoDesc || "Privacy-first social tools that run locally in your browser.",
      url: this.currentUrl,
      file: null,
    };
  }

  /* ===== SEO ===== */
  private applySeo(
    pageTitle: string,
    desc: string,
    url: string,
    keywords: string[],
    faq: Array<{ q: string; a: string }>
  ) {
    this.title.setTitle(pageTitle);

    this.meta.updateTag({ name: "description", content: desc });
    this.meta.updateTag({ name: "robots", content: "index,follow" });
    if (keywords?.length) this.meta.updateTag({ name: "keywords", content: keywords.join(", ") });

    // Open Graph
    this.meta.updateTag({ property: "og:type", content: "website" });
    this.meta.updateTag({ property: "og:title", content: pageTitle });
    this.meta.updateTag({ property: "og:description", content: desc });
    this.meta.updateTag({ property: "og:url", content: url });
    this.meta.updateTag({ property: "og:site_name", content: "SmartUtilitiesAI" });

    // Twitter
    this.meta.updateTag({ name: "twitter:card", content: "summary_large_image" });
    this.meta.updateTag({ name: "twitter:title", content: pageTitle });
    this.meta.updateTag({ name: "twitter:description", content: desc });

    this.setCanonical(url);

    // JSON-LD: WebPage + FAQPage
    const webPage = {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: pageTitle,
      description: desc,
      url,
    };

    const faqJsonLd = faq?.length
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faq.map((x) => ({
            "@type": "Question",
            name: x.q,
            acceptedAnswer: { "@type": "Answer", text: x.a },
          })),
        }
      : null;

    this.setJsonLd("jsonld-social-detail", webPage);
    if (faqJsonLd) this.setJsonLd("jsonld-social-faq", faqJsonLd);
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

  /* ===== Sharing plugin ===== */
  async sharePage() {
    await this.shareNative(`${this.tool()?.title || "SmartUtilitiesAI"}\n${this.currentUrl}`);
  }

  async shareNative(text: string) {
    const t = (text || "").trim();
    if (!t) return;

    try {
      // @ts-ignore
      if (isPlatformBrowser(this.platformId) && navigator?.share) {
        // @ts-ignore
        await navigator.share({
          title: this.tool()?.title || "SmartUtilitiesAI",
          text: t,
          url: this.currentUrl,
        });
        this.toast("Shared ✅");
        return;
      }
    } catch {}

    // fallback
    await this.copy(`${t}\n${this.currentUrl}`);
  }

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

  private toast(msg: string) {
    this.copiedToast = msg;
    setTimeout(() => (this.copiedToast = ""), 1400);
  }

  /* ===== Tool logic ===== */
  generateBio() {
    const name = (this.bioName || "").trim() || "Your Name";
    const niche = (this.bioNiche || "").trim() || "Creator • Builder • Learner";
    const website = (this.bioWebsite || "").trim();
    const cta = (this.bioCTA || "").trim();

    const kws = (this.bioKeywords || "").split(",").map((s) => s.trim()).filter(Boolean);
    const kwLine = kws.length ? `• ${kws.slice(0, 5).join(" • ")}` : "";
    const webLine = website ? `🔗 ${website}` : "";
    const ctaLine = cta ? `💬 ${cta}` : "";

    const packs: Record<Tone, string[]> = {
      Professional: [`${name} | ${niche}\n${kwLine}\n${ctaLine}\n${webLine}`.trim()],
      Cool: [`${name}\n${niche}\n${kwLine}\n⚡ Build • Learn • Repeat\n${ctaLine}\n${webLine}`.trim()],
      Funny: [`${name}\n${niche}\n${kwLine}\n😂 Powered by coffee & deadlines\n${ctaLine}\n${webLine}`.trim()],
      Motivational: [`${name}\n${niche}\n${kwLine}\n📈 Improve 1% every day\n${ctaLine}\n${webLine}`.trim()],
      Aesthetic: [`${name}\n${niche}\n${kwLine}\n🌙 soft life • sharp goals\n${ctaLine}\n${webLine}`.trim()],
    };

    this.bioResult = packs[this.bioTone][0];
    this.toast("Generated ✅");
  }

  generateHashtags() {
    const key = (this.hashtagKeyword || "").trim().toLowerCase();
    const base = this.seedHashtags(key, this.hashtagPlatform);

    let uniq = Array.from(new Set(base));
    if (this.hashtagIncludeBrand && this.hashtagBrand.trim()) {
      uniq = [this.hashtagBrand.trim().replace(/^#/, ""), ...uniq];
    }

    uniq = uniq.slice(0, this.clamp(this.hashtagCount, 5, 30));
    this.hashtagResult = uniq.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ");
    this.toast("Generated ✅");
  }

  generateCaptions() {
    const key = (this.captionKeyword || "").trim();
    const n = this.clamp(this.captionCount, 3, 20);

    const packs: Record<Tone, string[]> = {
      Professional: [
        `Working on ${key || "something useful"} — clarity, speed, results.`,
        "Progress over perfection.",
      ],
      Cool: [`${key || "New drop"} 🔥 keep it moving.`, "Less talk, more ship 🚀"],
      Funny: [
        `${key || "Today"}: 10% work, 90% “why is this not working?” 😅`,
        "Posting this so I look productive.",
      ],
      Motivational: ["No shortcuts. Just work. 💪", "Small steps. Big change."],
      Aesthetic: ["quiet mornings, loud dreams 🌙", "soft glow, strong goals ✨"],
    };

    const out: string[] = [];
    for (let i = 0; i < n; i++) out.push(this.pick(packs[this.captionTone]).trim());

    if (this.captionIncludeCTA) {
      const ctas = ["Save this ✅", "Follow for more ✨", "Comment 'YES' 👇", "DM me 💬"];
      for (let i = 0; i < out.length; i++) if (Math.random() < 0.6) out[i] = `${out[i]} — ${this.pick(ctas)}`;
    }

    this.captionResults = out;
    this.toast("Generated ✅");
  }

  generateHooks() {
    const topic = (this.hookTopic || "").trim() || "this";
    const aud = (this.hookAudience || "").trim();
    const n = this.clamp(this.hookCount, 5, 25);
    const a = aud ? ` for ${aud}` : "";

    const base = [
      `Stop scrolling — ${topic} will change the way you think${a}.`,
      `Nobody tells you this about ${topic}…`,
      `3 mistakes everyone makes with ${topic} (don’t be one of them).`,
      `If you’re struggling with ${topic}, do this instead ✅`,
      `One tweak that improves ${topic} fast.`,
    ];

    const byTone: Record<Tone, string[]> = {
      Professional: [`A practical framework for ${topic}${a}.`],
      Cool: [`This ${topic} hack is underrated 🔥`],
      Funny: [`Me before ${topic}: 😎  Me after: 🤯`],
      Motivational: [`Don’t quit — fix this one thing in ${topic}.`],
      Aesthetic: [`soft steps, strong results — ${topic}`],
    };

    const pool = [...base, ...byTone[this.hookTone]];
    this.hookResults = Array.from({ length: n }, () => this.pick(pool));
    this.toast("Generated ✅");
  }

  generateFancy() {
    const s = (this.fancyInput ?? "").normalize("NFKD");
    this.fancyResults = [
      { label: "Fullwidth", value: this.fullWidth(s) },
      { label: "Reverse", value: s.split("").reverse().join("") },
    ];
    this.toast("Generated ✅");
  }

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
    this.toast("Generated ✅");
  }

  buildUtm() {
    const base = (this.utmBaseUrl || "").trim();
    if (!base) {
      this.utmUrl = "";
      return;
    }

    const url = new URL(base, "https://www.smartutilitiesai.com");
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
    this.toast("Built ✅");
  }

  buildPreviewSnippet() {
    const title = (this.prevTitle || "").trim() || "Title";
    const desc = (this.prevDesc || "").trim() || "Description";
    const url = (this.prevUrl || "").trim() || this.currentUrl;
    const img = (this.prevImage || "").trim();

    this.previewSnippet =
`OG Title: ${title}
OG Description: ${desc}
URL: ${url}${img ? `\nOG Image: ${img}` : ""}`;

    this.toast("Built ✅");
  }

  /* ===== helpers ===== */
  private pick<T>(arr: T[]) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  private clamp(n: number, a: number, b: number) {
    const x = Number.isFinite(n) ? n : a;
    return Math.max(a, Math.min(b, x));
  }

  private seedHashtags(keyword: string, platform: Platform): string[] {
    const k = (keyword || "").replace(/\s+/g, "").toLowerCase();
    const common = [k, `${k}tips`, `${k}daily`, "trending", "viral", "creator", "reels", "shorts", "privacyfirst", "smartutilitiesai"].filter(Boolean);

    const byPlatform: Record<Platform, string[]> = {
      Instagram: ["instagram", "instagood", "explore", "reelsinstagram"],
      Reels: ["reels", "reelsdaily", "viralreels"],
      YouTube: ["youtube", "shorts", "ytshorts"],
      Business: ["business", "startup", "marketing", "branding"],
    };

    return [...common, ...(byPlatform[platform] || [])]
      .map((x) => x.replace(/^#/, ""))
      .filter(Boolean);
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

  /* ===== SEO content per tool ===== */
  private buildDetails(slug: string): SeoDetail {
    const baseFaq = [
      { q: "Is this tool free?", a: "Yes. SmartUtilitiesAI tools are free to use and run locally in your browser." },
      { q: "Is my input uploaded?", a: "No. Your text stays on your device. These tools are designed privacy-first." },
      { q: "Can I use the output commercially?", a: "Yes. You can use the generated text for your posts and business. Always personalize it to match your brand." },
    ];

    const map: Record<string, SeoDetail> = {
      "instagram-bio-generator": {
        title: "Instagram Bio Generator",
        intro:
          "Create a clean, keyword-rich Instagram bio with niche keywords, a CTA line, and an optional website line — ready to paste.",
        useCases: [
          "Creator and personal brand bios (clear niche + value)",
          "Small business profile bios (offer + CTA)",
          "Portfolio bio for developers/designers",
        ],
        tips: [
          "Keep the first line clear (who you help + what you do).",
          "Add 3–5 keywords related to your niche for discovery.",
          "Use a simple CTA like “DM for collabs” or “Shop below”.",
        ],
        faq: [
          ...baseFaq,
          { q: "What makes a good Instagram bio?", a: "A clear niche, 3–5 keywords, a trust signal (results/skills), and one simple CTA." },
        ],
      },

      "hashtag-generator": {
        title: "Hashtag Generator",
        intro:
          "Generate platform-specific hashtags for Instagram/Reels/YouTube or business posts, including an optional brand hashtag.",
        useCases: [
          "Instagram posts and Reels discovery",
          "YouTube Shorts hashtags",
          "Business posts + local discovery hashtags",
        ],
        tips: [
          "Mix broad + niche hashtags (avoid only mega tags).",
          "Use 10–20 relevant tags instead of random trending ones.",
          "Include a consistent brand hashtag for tracking.",
        ],
        faq: [
          ...baseFaq,
          { q: "How many hashtags should I use?", a: "Usually 10–20 relevant hashtags works well. Focus on relevance over quantity." },
        ],
      },

      "caption-generator": {
        title: "Caption Generator",
        intro:
          "Generate captions in different tones with optional CTA lines to boost comments, saves, and follows.",
        useCases: [
          "Daily posts, reels captions, carousel captions",
          "Product launch posts and announcements",
          "Engagement captions with question/CTA",
        ],
        tips: [
          "Start with a strong first line (hook).",
          "Add 1 CTA only (Save / Comment / Follow).",
          "Keep it on-brand: edit words to match your style.",
        ],
        faq: [
          ...baseFaq,
          { q: "What’s the best CTA for engagement?", a: "Try ‘Save this’, ‘Comment YES’, or ask one short question at the end." },
        ],
      },

      "viral-hook-generator": {
        title: "Viral Hook Generator",
        intro:
          "Generate hooks that increase watch time for Reels and Shorts — the first 1–2 seconds matter most.",
        useCases: [
          "Reels / Shorts openings",
          "Carousel post headlines",
          "Video scripts and talking points",
        ],
        tips: [
          "Use a curiosity hook + promise a clear outcome.",
          "Keep hooks short and specific (avoid generic words).",
          "Test 3 hooks for the same content and compare performance.",
        ],
        faq: [
          ...baseFaq,
          { q: "Why do hooks matter?", a: "Hooks improve retention and watch time, which usually increases reach and distribution." },
        ],
      },

      "fancy-text-generator": {
        title: "Fancy Text Generator",
        intro: "Create stylish text versions for bios, titles, usernames, or highlight covers.",
        useCases: ["Instagram bio styling", "Profile title styling", "Story highlight names"],
        tips: ["Use fancy text only for headings (don’t overuse).", "Keep readability high for your audience."],
        faq: [...baseFaq],
      },

      "whatsapp-link-generator": {
        title: "WhatsApp Link Generator",
        intro:
          "Create a wa.me click-to-chat link with an optional prefilled message — perfect for bio links or QR codes.",
        useCases: ["Business inquiries from Instagram bio", "Customer support link", "Event/booking inquiries"],
        tips: ["Use a short prefilled message for faster replies.", "Add your WhatsApp link to bio + website footer."],
        faq: [...baseFaq],
      },

      "utm-builder": {
        title: "UTM Builder",
        intro:
          "Build UTM tracking links to understand which campaign, reel, or bio link drives clicks in analytics tools.",
        useCases: ["Instagram bio link tracking", "Paid ads tracking", "Campaign tracking for launches"],
        tips: ["Keep naming consistent (e.g., utm_campaign=launch_feb_2026).", "Use utm_content to track specific reels/posts."],
        faq: [
          ...baseFaq,
          { q: "Where do I see UTM results?", a: "In your analytics platform (e.g., Google Analytics) under acquisition/campaign reports." },
        ],
      },

      "link-preview-helper": {
        title: "Link Preview Helper",
        intro:
          "Generate Open Graph title/description copy for better clicks on WhatsApp, Facebook, X, and LinkedIn.",
        useCases: ["Share links with better previews", "Write OG copy for landing pages", "Campaign link sharing"],
        tips: ["Keep OG title under ~60 chars.", "Keep OG description under ~160 chars.", "Use a clear benefit + keyword."],
        faq: [
          ...baseFaq,
          { q: "Why does my link preview look wrong?", a: "Platforms cache previews. Update OG tags and use a debugger tool to refresh cache." },
        ],
      },
    };

    return map[slug] || map["instagram-bio-generator"];
  }
}
