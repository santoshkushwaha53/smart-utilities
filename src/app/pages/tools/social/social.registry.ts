export type SocialToolSlug =
  | "instagram-bio-generator"
  | "hashtag-generator"
  | "caption-generator"
  | "viral-hook-generator"
  | "fancy-text-generator"
  | "whatsapp-link-generator"
  | "utm-builder"
  | "content-plan-generator"
  | "link-preview-helper";

export type SocialToolConfig = {
  slug: SocialToolSlug;
  title: string;
  shortDesc: string;
  seoTitle: string;
  seoDesc: string;
  keywords: string[];
  icon: string; // emoji for now
  recommended?: boolean;
};

export const SOCIAL_TOOLS: SocialToolConfig[] = [
  {
    slug: "instagram-bio-generator",
    title: "Instagram Bio Generator",
    shortDesc: "Premium bios with keywords + CTA and website line.",
    seoTitle: "Instagram Bio Generator – Copy/Paste Bio Ideas (Free)",
    seoDesc: "Generate Instagram bios with niche keywords, CTA and website line. Runs locally in your browser — privacy-first.",
    keywords: ["instagram bio generator", "bio ideas", "creator bio", "business bio"],
    icon: "✨",
    recommended: true,
  },
  {
    slug: "hashtag-generator",
    title: "Hashtag Generator",
    shortDesc: "Platform-wise hashtags + brand hashtag option.",
    seoTitle: "Hashtag Generator – Instagram/Reels/YouTube Hashtags (Free)",
    seoDesc: "Generate relevant hashtags for Instagram, Reels, YouTube and business posts. Runs locally — no uploads.",
    keywords: ["hashtag generator", "instagram hashtags", "reels hashtags", "youtube hashtags"],
    icon: "#️⃣",
    recommended: true,
  },
  {
    slug: "caption-generator",
    title: "Caption Generator",
    shortDesc: "Pro captions with optional CTA to boost engagement.",
    seoTitle: "Caption Generator – Social Captions with CTA (Free)",
    seoDesc: "Generate captions for Instagram/Reels/YouTube with different tones and optional CTA. Privacy-first local tool.",
    keywords: ["caption generator", "instagram captions", "reels captions", "social captions"],
    icon: "📝",
  },
  {
    slug: "viral-hook-generator",
    title: "Viral Hook Generator",
    shortDesc: "Hooks that increase watch time for Reels/Shorts.",
    seoTitle: "Viral Hook Generator – Reels/Shorts Hooks (Free)",
    seoDesc: "Generate viral hooks for Reels and YouTube Shorts to improve watch time. Runs locally in your browser.",
    keywords: ["viral hook generator", "reels hooks", "shorts hooks", "watch time hooks"],
    icon: "🔥",
    recommended: true,
  },
  {
    slug: "fancy-text-generator",
    title: "Fancy Text Generator",
    shortDesc: "Stylish fonts for bio, names and titles.",
    seoTitle: "Fancy Text Generator – Stylish Fonts for Instagram Bio (Free)",
    seoDesc: "Create fancy text styles for bios, names and titles. 100% browser-based and private.",
    keywords: ["fancy text generator", "instagram fonts", "stylish text"],
    icon: "🎨",
  },
  {
    slug: "whatsapp-link-generator",
    title: "WhatsApp Link Generator",
    shortDesc: "Create wa.me link with optional message.",
    seoTitle: "WhatsApp Link Generator – wa.me Link with Message (Free)",
    seoDesc: "Generate WhatsApp wa.me links with prefilled message for bio, QR and business cards. Runs locally.",
    keywords: ["whatsapp link generator", "wa.me", "click to chat", "whatsapp business link"],
    icon: "💬",
  },
  {
    slug: "utm-builder",
    title: "UTM Builder",
    shortDesc: "Tracking links for ads + campaigns.",
    seoTitle: "UTM Builder – Create UTM Tracking URLs (Free)",
    seoDesc: "Create UTM links for Instagram bio, ads and social campaigns. Privacy-first and fast.",
    keywords: ["utm builder", "utm link", "tracking url", "campaign link"],
    icon: "🔗",
  },
  {
    slug: "content-plan-generator",
    title: "Content Plan Generator",
    shortDesc: "Quick posting plan with ideas + captions + hashtags.",
    seoTitle: "Content Plan Generator – Social Media Calendar Ideas (Free)",
    seoDesc: "Generate a simple content plan with daily ideas, sample captions and hashtags. Runs locally.",
    keywords: ["content plan generator", "content calendar", "posting plan", "social calendar"],
    icon: "📅",
  },
  {
    slug: "link-preview-helper",
    title: "Link Preview Helper",
    shortDesc: "Write OG title/desc for better clicks.",
    seoTitle: "Link Preview Helper – OG Title & Description Generator (Free)",
    seoDesc: "Create Open Graph title and description copy for WhatsApp, Facebook, X and LinkedIn.",
    keywords: ["og title generator", "link preview", "open graph", "social preview"],
    icon: "👀",
  },
];

export function findSocialTool(slug: string | null | undefined) {
  if (!slug) return null;
  return SOCIAL_TOOLS.find(t => t.slug === slug) ?? null;
}
