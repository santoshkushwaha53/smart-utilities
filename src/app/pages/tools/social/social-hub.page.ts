import { CommonModule, DOCUMENT, isPlatformBrowser } from "@angular/common";
import { Component, Inject, PLATFORM_ID } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Meta, Title } from "@angular/platform-browser";
import { RouterModule } from "@angular/router";
import { SOCIAL_TOOLS } from "./social.registry";

type SocialCategory = "All" | "Creator" | "Growth" | "Business" | "Links" | "Branding";

@Component({
  standalone: true,
  selector: "app-social-hub",
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./social-hub.page.html",
  styleUrls: ["./social-hub.page.scss"],
})
export class SocialHubPage {
  search = "";
  activeCategory: SocialCategory = "All";

  // chips
  chips = [
    { label: "← Back to Tools", path: "/tools" },
    { label: "Privacy & Trust", path: "/learn-more" },
    { label: "📣 Social Hub", path: "/tools/social", active: true },
  ];

  // quick pages (left)
  quickPages = [
    { title: "Creator Kit", desc: "bio, captions, hooks", icon: "✨", path: "/tools/social/viral-hook-generator" },
    { title: "Growth Kit", desc: "hashtags, hooks", icon: "📈", path: "/tools/social/hashtag-generator" },
    { title: "Business Kit", desc: "UTM, WhatsApp", icon: "💼", path: "/tools/social/utm-builder" },
  ];

  categories: Array<{ key: SocialCategory; label: string }> = [
    { key: "All", label: "All tools" },
    { key: "Creator", label: "Creator tools" },
    { key: "Growth", label: "Growth tools" },
    { key: "Business", label: "Business tools" },
    { key: "Links", label: "Links & tracking" },
    { key: "Branding", label: "Branding & profile" },
  ];

  dropdownCats = this.categories.map(c => c.key);

  // map to categories quickly (you can tune)
  private catMap(slug: string): SocialCategory {
    if (slug.includes("utm") || slug.includes("link-preview")) return "Links";
    if (slug.includes("whatsapp")) return "Business";
    if (slug.includes("hashtag") || slug.includes("viral-hook")) return "Growth";
    if (slug.includes("bio") || slug.includes("fancy")) return "Branding";
    if (slug.includes("caption") || slug.includes("content-plan")) return "Creator";
    return "All";
  }

  tools = SOCIAL_TOOLS.map(t => ({
    slug: t.slug,
    title: t.title,
    desc: t.shortDesc,
    icon: t.icon,
    category: this.catMap(t.slug),
    keywords: t.keywords,
    badge: t.recommended ? "Recommended" : "",
  }));

  constructor(
    private meta: Meta,
    private title: Title,
    @Inject(PLATFORM_ID) private platformId: Object,
    @Inject(DOCUMENT) private doc: Document
  ) {}

  ngOnInit() {
    const url = "https://www.smartutilitiesai.com/tools/social";

    // SEO for hub
    const pageTitle = "Social Media Tools – Bio, Hashtags, Captions, Hooks, WhatsApp, UTM";
    const desc =
      "Social Media tools to generate bios, captions, hashtags, viral hooks, WhatsApp links and UTM tracking URLs. Runs locally in your browser — privacy-first.";

    this.title.setTitle(pageTitle);
    this.meta.updateTag({ name: "description", content: desc });
    this.meta.updateTag({ name: "robots", content: "index,follow" });

    this.meta.updateTag({ property: "og:type", content: "website" });
    this.meta.updateTag({ property: "og:title", content: pageTitle });
    this.meta.updateTag({ property: "og:description", content: desc });
    this.meta.updateTag({ property: "og:url", content: url });
    this.meta.updateTag({ property: "og:site_name", content: "SmartUtilitiesAI" });

    this.setCanonical(url);

    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: pageTitle,
      description: desc,
      url,
    };
    this.setJsonLd("jsonld-social-hub", jsonLd);
  }

  get filteredTools() {
    const q = (this.search || "").trim().toLowerCase();

    return this.tools.filter(t => {
      const catOk = this.activeCategory === "All" ? true : t.category === this.activeCategory;
      if (!catOk) return false;

      if (!q) return true;
      const hay = `${t.title} ${t.desc} ${(t.keywords || []).join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }

  setCategory(c: SocialCategory) {
    this.activeCategory = c;
  }

  trackBySlug(_: number, t: any) {
    return t.slug;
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
}
