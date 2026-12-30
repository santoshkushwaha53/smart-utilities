// =========================================================
// FILE: src/app/shared/seo/seo-registry.ts
// =========================================================

import type { SeoConfig } from "./seo.service";

/**
 * Central SEO map: route pathname -> SEO config.
 * Keys must match window.location.pathname exactly.
 * Example: "/tools/qr/upi"
 */
export const SEO_REGISTRY: Record<string, SeoConfig> = {

  // ─── Home & Core ──────────────────────────────────────────────────────────

  "/": {
    title: "SmartUtilitiesAI — Free Privacy-First Online Tools",
    description:
      "100+ free browser-based tools: PDF utilities, image compressor, QR generator, AI prompts, calculators, and developer helpers. No uploads. No data collection.",
    canonicalPath: "/",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/default.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebPage",
          "@id": "https://www.smartutilitiesai.com/#webpage",
          "url": "https://www.smartutilitiesai.com/",
          "name": "SmartUtilitiesAI — Free Privacy-First Online Tools",
          "description": "100+ free browser-based tools: PDF utilities, image compressor, QR generator, AI prompts, calculators, and developer helpers. No uploads. No data collection.",
          "isPartOf": { "@id": "https://www.smartutilitiesai.com/#website" },
          "about": { "@id": "https://www.smartutilitiesai.com/#app" },
        },
        {
          "@type": "FAQPage",
          "mainEntity": [
            {
              "@type": "Question",
              "name": "Are SmartUtilitiesAI tools really free?",
              "acceptedAnswer": {
                "@type": "Answer",
                "text": "Yes. All core tools are 100% free to use with no account, no sign-up, and no hidden charges. The tools run entirely in your browser."
              }
            },
            {
              "@type": "Question",
              "name": "Do I need to upload my files to use these tools?",
              "acceptedAnswer": {
                "@type": "Answer",
                "text": "No. Most tools (PDF, image, QR, calculators) run entirely client-side in your browser. Your files never leave your device and are not sent to any server."
              }
            },
            {
              "@type": "Question",
              "name": "Which PDF tools are available?",
              "acceptedAnswer": {
                "@type": "Answer",
                "text": "SmartUtilitiesAI offers 20+ PDF tools: merge, split, compress, rotate, delete pages, convert to/from images, add watermarks, protect with password, unlock, highlight, and more."
              }
            },
            {
              "@type": "Question",
              "name": "Can I use SmartUtilitiesAI on mobile?",
              "acceptedAnswer": {
                "@type": "Answer",
                "text": "Yes. The site is fully responsive and works on all modern mobile browsers. You can also install it as a PWA (Progressive Web App) from your browser's menu for a native app-like experience."
              }
            },
            {
              "@type": "Question",
              "name": "What image formats are supported?",
              "acceptedAnswer": {
                "@type": "Answer",
                "text": "SmartUtilitiesAI supports JPG, PNG, WebP, AVIF, SVG, HEIC, GIF, and RAW image formats across its image tools for conversion, compression, resizing, and editing."
              }
            },
            {
              "@type": "Question",
              "name": "Are there AI tools available?",
              "acceptedAnswer": {
                "@type": "Answer",
                "text": "Yes. SmartUtilitiesAI includes AI-powered tools such as a video prompt generator for Sora/Runway/Pika, an image prompt generator for Midjourney/DALL-E, a social media caption generator, and an AI tool finder."
              }
            }
          ]
        }
      ]
    },
  },

  "/about": {
    title: "About SmartUtilitiesAI — Privacy-First Tools",
    description:
      "SmartUtilitiesAI is a privacy-first utility platform with image, PDF, QR, AI and developer tools that run entirely in your browser. No server uploads.",
    canonicalPath: "/about",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/about.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "AboutPage",
          "@id": "https://www.smartutilitiesai.com/about#webpage",
          "url": "https://www.smartutilitiesai.com/about",
          "name": "About SmartUtilitiesAI — Privacy-First Tools",
          "isPartOf": { "@id": "https://www.smartutilitiesai.com/#website" },
          "breadcrumb": {
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://www.smartutilitiesai.com/" },
              { "@type": "ListItem", "position": 2, "name": "About", "item": "https://www.smartutilitiesai.com/about" }
            ]
          }
        },
        {
          "@type": "Organization",
          "@id": "https://www.smartutilitiesai.com/#organization",
          "name": "SmartUtilitiesAI",
          "url": "https://www.smartutilitiesai.com",
          "description": "Privacy-first suite of 100+ free online tools — PDF utilities, image tools, QR code generators, AI prompt creators, calculators, and developer tools.",
          "logo": {
            "@type": "ImageObject",
            "url": "https://www.smartutilitiesai.com/assets/favicon/android-chrome-192x192.png"
          }
        }
      ]
    },
  },

  "/contact": {
    title: "Contact SmartUtilitiesAI — Get in Touch With Us",
    description:
      "Have a question, feature request, or partnership inquiry? Reach out to the SmartUtilitiesAI team and we'll get back to you as soon as possible.",
    canonicalPath: "/contact",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/contact.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/pricing": {
    title: "Pricing — Free & Pro Plans | SmartUtilitiesAI",
    description:
      "All core tools on SmartUtilitiesAI are free forever. Explore our Pro plans for unlimited usage, priority support, and exclusive premium features.",
    canonicalPath: "/pricing",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/pricing.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/privacy-policy": {
    title: "Privacy Policy — SmartUtilitiesAI Free Tools",
    description:
      "Privacy-first: all files are processed locally in your browser. No uploads, no server-side storage of personal files. Read our full privacy policy.",
    canonicalPath: "/privacy-policy",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/privacy-policy.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/terms": {
    title: "Terms of Service — SmartUtilitiesAI Tools",
    description:
      "Read the Terms of Service for SmartUtilitiesAI. Understand your rights and responsibilities when using our free browser-based tools.",
    canonicalPath: "/terms",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/terms.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/learn-more": {
    title: "Learn More About SmartUtilitiesAI Features",
    description:
      "Discover how SmartUtilitiesAI works, why privacy-first processing matters, and get tips to get the best results from every tool we offer.",
    canonicalPath: "/learn-more",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/learn-more.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools": {
    title: "All Free Online Tools — SmartUtilitiesAI Utilities Hub",
    description:
      "Browse 100+ SmartUtilitiesAI tools: image compression, PDF editors, QR generators, AI tools, calculators, and developer helpers — privacy-first, runs locally.",
    canonicalPath: "/tools",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      "@id": "https://www.smartutilitiesai.com/tools#webpage",
      "url": "https://www.smartutilitiesai.com/tools",
      "name": "All Free Online Tools — SmartUtilitiesAI",
      "description": "100+ free browser-based tools — image compression, PDF editors, QR generators, AI tools, calculators, developer helpers and more.",
      "isPartOf": { "@id": "https://www.smartutilitiesai.com/#website" },
      "breadcrumb": {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://www.smartutilitiesai.com/" },
          { "@type": "ListItem", "position": 2, "name": "Tools", "item": "https://www.smartutilitiesai.com/tools" }
        ]
      }
    },
  },

  "/blog": {
    title: "Blog — Tips, Guides & Updates | SmartUtilitiesAI",
    description:
      "Read the SmartUtilitiesAI blog for how-to guides, productivity tips, tool updates and insights on privacy-first browser-based utilities.",
    canonicalPath: "/blog",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/blog.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "Blog",
      "@id": "https://www.smartutilitiesai.com/blog#blog",
      "url": "https://www.smartutilitiesai.com/blog",
      "name": "SmartUtilitiesAI Blog",
      "description": "How-to guides, productivity tips, and insights on free privacy-first browser-based tools.",
      "publisher": {
        "@type": "Organization",
        "name": "SmartUtilitiesAI",
        "url": "https://www.smartutilitiesai.com",
        "logo": { "@type": "ImageObject", "url": "https://www.smartutilitiesai.com/assets/favicon/android-chrome-192x192.png" }
      },
      "breadcrumb": {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://www.smartutilitiesai.com/" },
          { "@type": "ListItem", "position": 2, "name": "Blog", "item": "https://www.smartutilitiesai.com/blog" }
        ]
      }
    },
  },

  // ─── AI Tools ─────────────────────────────────────────────────────────────

  "/ai-tools": {
    title: "Free AI Tools — Video & Image Prompts, Captions | SmartUtilitiesAI",
    description:
      "Free AI tools: video prompts for Sora and Runway, image prompts for Midjourney, social captions and an AI tool finder. No login required.",
    canonicalPath: "/ai-tools",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/ai-tools.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebApplication",
          "@id": "https://www.smartutilitiesai.com/ai-tools#app",
          "name": "AI Tools Hub — SmartUtilitiesAI",
          "url": "https://www.smartutilitiesai.com/ai-tools",
          "description": "Free AI-powered tools: video prompt generators, image prompts, social media captions, and AI tool finder — no account needed.",
          "applicationCategory": "UtilitiesApplication",
          "operatingSystem": "Any (browser-based)",
          "featureList": ["AI Video Prompt Generator", "AI Image Prompt Generator", "Social Post Caption Generator", "AI Tool Finder"],
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
          "isPartOf": { "@id": "https://www.smartutilitiesai.com/#website" }
        },
        {
          "@type": "BreadcrumbList",
          "itemListElement": [
            { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://www.smartutilitiesai.com/" },
            { "@type": "ListItem", "position": 2, "name": "AI Tools", "item": "https://www.smartutilitiesai.com/ai-tools" }
          ]
        }
      ]
    },
  },

  "/ai-tools/video-prompt-generator": {
    title: "AI Video Prompt Generator — SmartUtilitiesAI",
    description:
      "Generate high-quality AI video prompts for Sora, Runway, Pika and more. Craft cinematic, detailed prompts in seconds — free and no login required.",
    canonicalPath: "/ai-tools/video-prompt-generator",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/ai-tools-video-prompt-generator.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/ai-tools/image-prompt-generator": {
    title: "AI Image Prompt Generator — SmartUtilitiesAI",
    description:
      "Create detailed AI image prompts for Midjourney, DALL-E, Stable Diffusion and more. Generate stunning, style-specific prompts instantly for free.",
    canonicalPath: "/ai-tools/image-prompt-generator",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/ai-tools-image-prompt-generator.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/ai-tools/ai-social-post-caption-generator": {
    title: "AI Social Post Caption Generator — SmartUtilitiesAI",
    description:
      "Generate engaging social media captions for Instagram, Facebook, LinkedIn and Twitter with AI. Save time and boost reach — completely free, no account needed.",
    canonicalPath: "/ai-tools/ai-social-post-caption-generator",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/ai-tools-ai-social-post-caption-generator.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/ai-tools/ai-tool-finder": {
    title: "AI Tool Finder — Discover the Right AI Tool Fast",
    description:
      "Not sure which AI tool to use? Describe your goal and our AI Tool Finder recommends the best AI apps for your task — curated, up-to-date, and free to explore.",
    canonicalPath: "/ai-tools/ai-tool-finder",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/ai-tools-ai-tool-finder.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  // ─── Dev Tools ────────────────────────────────────────────────────────────

  "/dev-tools": {
    title: "Free Developer Tools — JSON, YAML, SQL Formatter & More",
    description:
      "All-in-one developer toolbox: JSON/YAML/XML formatters, code beautifiers, SQL formatters, validators, sitemap generator and more — free and privacy-first.",
    canonicalPath: "/dev-tools",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/dev-tools.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebApplication",
          "@id": "https://www.smartutilitiesai.com/dev-tools#app",
          "name": "Developer Tools Hub — SmartUtilitiesAI",
          "url": "https://www.smartutilitiesai.com/dev-tools",
          "description": "All-in-one developer toolbox: JSON/YAML/XML formatters, code beautifiers, SQL formatters, validators, sitemap generator and more.",
          "applicationCategory": "UtilitiesApplication",
          "operatingSystem": "Any (browser-based)",
          "featureList": ["JSON Formatter", "YAML Formatter", "XML Formatter", "CSV Viewer", "JavaScript Beautifier", "CSS Formatter", "HTML Formatter", "SQL Beautifier", "Sitemap Generator", "Color Lab", "Logo Maker", "Favicon Generator"],
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
          "isPartOf": { "@id": "https://www.smartutilitiesai.com/#website" }
        },
        {
          "@type": "BreadcrumbList",
          "itemListElement": [
            { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://www.smartutilitiesai.com/" },
            { "@type": "ListItem", "position": 2, "name": "Developer Tools", "item": "https://www.smartutilitiesai.com/dev-tools" }
          ]
        }
      ]
    },
  },

  "/dev-tools/data-formatters/json": {
    title: "JSON Formatter & Beautifier Online — SmartUtilitiesAI",
    description:
      "Format, validate, and beautify JSON data online. Syntax highlighting, error detection, and one-click minify or prettify — all processed locally in your browser.",
    canonicalPath: "/dev-tools/data-formatters/json",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/dev-tools-data-formatters-json.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/dev-tools/data-formatters/yaml": {
    title: "YAML Formatter & Validator Online — SmartUtilitiesAI",
    description:
      "Format and validate YAML files online instantly. Catch syntax errors, prettify indentation, and convert YAML to JSON — browser-based, no data sent to servers.",
    canonicalPath: "/dev-tools/data-formatters/yaml",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/dev-tools-data-formatters-yaml.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/dev-tools/data-formatters/xml": {
    title: "XML Formatter & Beautifier Online — SmartUtilitiesAI",
    description:
      "Beautify and validate XML documents online. Highlight structure, detect errors, and format with proper indentation — runs entirely in your browser, no uploads.",
    canonicalPath: "/dev-tools/data-formatters/xml",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/dev-tools-data-formatters-xml.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/dev-tools/data-formatters/csv": {
    title: "CSV Formatter & Viewer Online — SmartUtilitiesAI",
    description:
      "View, format, and clean CSV data in your browser. Preview tables, fix delimiter issues, and export — all locally processed with no server uploads required.",
    canonicalPath: "/dev-tools/data-formatters/csv",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/dev-tools-data-formatters-csv.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/dev-tools/code-beautifiers/js-formatter": {
    title: "JavaScript Formatter & Beautifier — SmartUtilitiesAI",
    description:
      "Format and beautify JavaScript code online instantly. Auto-indent, prettify minified JS, and enforce consistent style — private, browser-based, no uploads.",
    canonicalPath: "/dev-tools/code-beautifiers/js-formatter",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/dev-tools-code-beautifiers-js-formatter.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/dev-tools/code-beautifiers/css-formatter": {
    title: "CSS Formatter & Beautifier Online — SmartUtilitiesAI",
    description:
      "Beautify and format CSS stylesheets online. Fix indentation, sort properties, and clean up minified CSS — runs locally in your browser with full privacy.",
    canonicalPath: "/dev-tools/code-beautifiers/css-formatter",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/dev-tools-code-beautifiers-css-formatter.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/dev-tools/code-beautifiers/html-formatter": {
    title: "HTML Formatter & Beautifier Online — SmartUtilitiesAI",
    description:
      "Format and prettify HTML markup online. Clean up messy code, fix nesting, and apply consistent indentation — privacy-first, fully browser-based.",
    canonicalPath: "/dev-tools/code-beautifiers/html-formatter",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/dev-tools-code-beautifiers-html-formatter.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/dev-tools/db-query/sql-beautifier": {
    title: "SQL Beautifier & Formatter Online — SmartUtilitiesAI",
    description:
      "Format and beautify SQL queries online. Add proper indentation, keyword casing, and line breaks to make your queries readable — browser-based, no uploads.",
    canonicalPath: "/dev-tools/db-query/sql-beautifier",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/dev-tools-db-query-sql-beautifier.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/dev-tools/db-query/postgresql-formatter": {
    title: "PostgreSQL Query Formatter Online — SmartUtilitiesAI",
    description:
      "Format and prettify PostgreSQL queries with proper indentation and keyword casing. Improve readability for complex queries — private and browser-based.",
    canonicalPath: "/dev-tools/db-query/postgresql-formatter",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/dev-tools-db-query-postgresql-formatter.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/dev-tools/validation-lint": {
    title: "Code Validation & Linter Online — SmartUtilitiesAI",
    description:
      "Validate and lint JSON, YAML, XML and more online. Instantly detect syntax errors and formatting issues — fully browser-based with no data sent to servers.",
    canonicalPath: "/dev-tools/validation-lint",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/dev-tools-validation-lint.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/dev-tools/sitemap-generator": {
    title: "Sitemap Generator Online — SmartUtilitiesAI",
    description:
      "Generate XML sitemaps for your website instantly. Enter your URLs, set priorities, and export a complete sitemap.xml for SEO — free and browser-based.",
    canonicalPath: "/dev-tools/sitemap-generator",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/dev-tools-sitemap-generator.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/dev-tools/device-preview": {
    title: "Device Preview: See Your Website on Mobile — SmartUtilitiesAI",
    description:
      "Type a website or localhost address and see it at phone, tablet and desktop screen sizes, side by side. Free responsive design checker for developers.",
    canonicalPath: "/tools/dev-tools/device-preview",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/dev-tools-sitemap-generator.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/dev-tools/emoji-categories-designer": {
    title: "Emoji Categories Designer — SmartUtilitiesAI",
    description:
      "Design and organize custom emoji category sets for your app or website. Browse, search and export emoji collections — free browser-based emoji design tool.",
    canonicalPath: "/dev-tools/emoji-categories-designer",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/dev-tools-emoji-categories-designer.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/dev-tools/favicon": {
    title: "Favicon Generator Online Free — SmartUtilitiesAI",
    description:
      "Create favicons from any image or text online for free. Generate ICO, PNG, and Apple touch icons in all sizes — privacy-first, runs in your browser.",
    canonicalPath: "/tools/dev-tools/favicon",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-dev-tools-favicon.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/dev-tools/logo-maker": {
    title: "Free Logo Maker Online — SmartUtilitiesAI",
    description:
      "Create a professional logo online for free. Choose icons, fonts, and colors to design a unique logo for your brand — no design skills needed, instant download.",
    canonicalPath: "/tools/dev-tools/logo-maker",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-dev-tools-logo-maker.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/dev-tools/color-lab": {
    title: "Color Lab — Palettes, Pickers & Converters Online",
    description:
      "Explore colors with our Color Lab: pick colors, generate palettes, convert between HEX/RGB/HSL, and preview combinations — free browser-based color tool.",
    canonicalPath: "/tools/dev-tools/color-lab",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-dev-tools-color-lab.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/hash-generator/sha256": {
    title: "SHA-256 Hash Generator Online — SmartUtilitiesAI",
    description:
      "Generate SHA-256 hashes from any text or file online instantly. Verify data integrity and create cryptographic checksums — 100% browser-based, private.",
    canonicalPath: "/tools/hash-generator/sha256",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-hash-generator-sha256.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  // ─── Image Tools ──────────────────────────────────────────────────────────

  "/tools/image-tools": {
    title: "Free Online Image Tools: Compress, Resize and Convert | SmartUtilitiesAI",
    description:
      "Free online image tools: compress, resize, crop, convert JPG, PNG and WebP, remove backgrounds and make passport photos in your browser.",
    canonicalPath: "/tools/image-tools",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-image-tools.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Image Tools Hub — SmartUtilitiesAI",
      url: "https://www.smartutilitiesai.com/tools/image-tools",
      description: "18+ free online image tools: compress, resize, crop, convert, remove background, passport photo and more — all browser-based, 100% private.",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any (browser-based)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      isPartOf: { "@type": "WebSite", name: "SmartUtilitiesAI", url: "https://www.smartutilitiesai.com" },
    },
  },

  "/tools/image-tools/compress": {
    title: "Free Image Compressor Online: Reduce File Size | SmartUtilitiesAI",
    description:
      "Compress JPG, PNG, WebP and AVIF images to smaller files for web, WhatsApp and email. Batch compress up to 60 images free, with no uploads.",
    canonicalPath: "/tools/image-tools/compress",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-image-tools-compress.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Image Compressor — SmartUtilitiesAI",
      url: "https://www.smartutilitiesai.com/tools/image-tools/compress",
      description: "Compress JPG, PNG, WebP and AVIF images without noticeable quality loss. Batch compress up to 60 images at once — 100% free, no uploads.",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any (browser-based)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      isPartOf: { "@type": "WebSite", name: "SmartUtilitiesAI", url: "https://www.smartutilitiesai.com" },
    },
  },

  "/tools/image-tools/crop": {
    title: "Free Online Image Cropper: Crop, Rotate, Flip and Blur | SmartUtilitiesAI",
    description:
      "Crop, rotate, flip, blur and add text to images in your browser. Use any size or aspect ratio. Free, with no uploads and no account.",
    canonicalPath: "/tools/image-tools/crop",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-image-tools-crop.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/image-tools/resize": {
    title: "Free Image Resizer Online — Resize Images to Exact Pixels or Percent | SmartUtilitiesAI",
    description:
      "Resize images to exact pixel dimensions or percentage. Supports batch resize with aspect lock, presets for Instagram, A4, LinkedIn, and YouTube. 100% local, no uploads.",
    canonicalPath: "/tools/image-tools/resize",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-image-tools-resize.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/image-tools/convert": {
    title: "Free Image Converter Online — Convert JPG, PNG, WebP, AVIF, ICO & More | SmartUtilitiesAI",
    description:
      "Convert images between JPG, PNG, WebP, AVIF, GIF, BMP, SVG, ICO and more. Batch convert multiple files at once. Supports HEIC from iPhone — all free, runs locally in your browser.",
    canonicalPath: "/tools/image-tools/convert",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-image-tools-convert.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/image-tools/passport-photo": {
    title: "Free Passport Photo Maker Online for Any Country | SmartUtilitiesAI",
    description:
      "Create passport and ID photos for India, the USA, UK, UAE, Malaysia, Singapore and more, with auto-crop and background removal. Free.",
    canonicalPath: "/tools/image-tools/passport-photo",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-image-tools-passport-photo.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Passport Photo Maker — SmartUtilitiesAI",
      url: "https://www.smartutilitiesai.com/tools/image-tools/passport-photo",
      description: "Create passport and ID photos for India, USA, UK, UAE, Saudi Arabia, Malaysia, Singapore and 20+ countries. Auto-crop, background removal — free and 100% local.",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any (browser-based)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      isPartOf: { "@type": "WebSite", name: "SmartUtilitiesAI", url: "https://www.smartutilitiesai.com" },
    },
  },

  "/tools/image-tools/photo-to-painting": {
    title: "Free Photo to Painting Converter — Turn Photos into Digital Art | SmartUtilitiesAI",
    description:
      "Turn your photos into beautiful digital paintings: oil, watercolor, acrylic, sketch, and gallery portrait styles. 6 styles, 11 adjustment sliders, before/after compare — all free in your browser.",
    canonicalPath: "/tools/image-tools/photo-to-painting",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-image-tools-photo-to-painting.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/image-tools/raw-processor": {
    title: "Free RAW Photo Converter: RAW to JPG, PNG, WebP | SmartUtilitiesAI",
    description:
      "Convert CR2, NEF, ARW and other camera RAW photos to JPG, PNG or WebP in your browser, with watermarks, quality control and ZIP export.",
    canonicalPath: "/tools/image-tools/raw-processor",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-image-tools-raw-processor.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/image-tools/image-compressor": {
    title: "Batch Image Compressor for WhatsApp, Instagram, Web | SmartUtilitiesAI",
    description:
      "Batch compress images with presets for WhatsApp, Instagram and the web. Free image compressor that runs in your browser, with no uploads.",
    canonicalPath: "/tools/image-tools/image-compressor",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-image-tools-image-compressor.png",
  },

  "/tools/image-tools/remove-background/remove-bg": {
    title: "Free AI Background Remover for Photos, Online | SmartUtilitiesAI",
    description:
      "Remove the background from a photo with AI for portraits, products and logos. Free, no sign-up, and it runs in your browser with no uploads.",
    canonicalPath: "/tools/image-tools/remove-background/remove-bg",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-image-tools-remove-background-remove-bg.png",
  },

  "/tools/image-tools/remove-background/blur-bg": {
    title: "Free AI Background Blur — Blur Photo Background Online | SmartUtilitiesAI",
    description:
      "Blur the background of any photo using AI — create a professional bokeh effect for portraits and product shots. Free, instant, runs locally in your browser, no uploads.",
    canonicalPath: "/tools/image-tools/remove-background/blur-bg",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-image-tools-remove-background-blur-bg.png",
  },

  "/tools/image-tools/resize-image/custom": {
    title: "Free Custom Image Resizer — Resize to Exact Pixels Online | SmartUtilitiesAI",
    description:
      "Resize images to exact pixel dimensions online for free. Set width and height or lock the aspect ratio. No uploads, so your images stay private.",
    canonicalPath: "/tools/image-tools/resize-image/custom",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-image-tools-resize-image-custom.png",
  },

  "/tools/image-tools/jpg-to-png": {
    title: "Free JPG to PNG Converter Online — Convert JPEG to PNG | SmartUtilitiesAI",
    description:
      "Convert JPG and JPEG images to PNG online for free, one or many at a time. The conversion runs in your browser, so nothing is uploaded.",
    canonicalPath: "/tools/image-tools/jpg-to-png",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-image-tools-jpg-to-png.png",
  },

  "/tools/image-tools/png-to-jpg": {
    title: "Free PNG to JPG Converter Online — Convert PNG to JPEG | SmartUtilitiesAI",
    description:
      "Convert PNG images to JPG/JPEG format online for free. Reduce file size, set quality level, batch convert multiple files — 100% local processing, no uploads.",
    canonicalPath: "/tools/image-tools/png-to-jpg",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-image-tools-png-to-jpg.png",
  },

  "/tools/image-tools/to-webp": {
    title: "Free Image to WebP Converter for JPG and PNG | SmartUtilitiesAI",
    description:
      "Convert JPG, PNG, GIF and other image formats to WebP for faster web loading. Batch convert, control quality, instant download — 100% free, no uploads.",
    canonicalPath: "/tools/image-tools/to-webp",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-image-tools-to-webp.png",
  },

  "/tools/image-tools/heic-to-jpg": {
    title: "Free HEIC to JPG Converter — Convert iPhone Photos Online | SmartUtilitiesAI",
    description:
      "Convert HEIC and HEIF photos from iPhone to JPG/JPEG instantly online for free. Batch convert, preserve quality — runs locally in your browser, no uploads ever.",
    canonicalPath: "/tools/image-tools/heic-to-jpg",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-image-tools-heic-to-jpg.png",
  },

  "/tools/image-tools/enhance": {
    title: "Free Image Sharpener Online — Sharpen Blurry Photos | SmartUtilitiesAI",
    description:
      "Sharpen blurry or soft-focus photos online for free. Adjust sharpness intensity with a live preview — 100% browser-based, no uploads, instant results.",
    canonicalPath: "/tools/image-tools/enhance",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-image-tools-sharpen-image.png",
  },

  "/tools/image-tools/filters/grayscale": {
    title: "Grayscale Converter: Photo to Black and White, Free | SmartUtilitiesAI",
    description:
      "Convert any photo to grayscale or black and white for free. Batch convert, adjust the contrast and download. No uploads, so photos stay private.",
    canonicalPath: "/tools/image-tools/filters/grayscale",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-image-tools-grayscale.png",
  },

  // ─── PDF Tools ────────────────────────────────────────────────────────────

  "/tools/pdf": {
    title: "Free Online PDF Tools: Merge, Split, Compress, Convert — SmartUtilitiesAI",
    description:
      "Free online PDF tools: merge, split, compress, convert, OCR, protect, watermark, crop and redact. Your files are processed in your browser.",
    canonicalPath: "/tools/pdf",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "PDF Tools Hub — SmartUtilitiesAI",
      url: "https://www.smartutilitiesai.com/tools/pdf",
      description: "25+ free online PDF tools — merge, split, compress, convert Word/Excel/PPT to PDF, OCR, watermark, protect, unlock, crop, redact, repair and more. All browser-based, no uploads.",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any (browser-based)",
      featureList: [
        "Merge PDF", "Split PDF", "Compress PDF", "PDF to Word", "Word to PDF",
        "Excel to PDF", "PDF to Excel", "PPT to PDF", "Scan to PDF", "PDF OCR",
        "Add Page Numbers", "Crop PDF", "Rotate PDF", "Reorder Pages", "Delete Pages",
        "Redact PDF", "Repair PDF", "Compare PDF", "Reorganize PDF",
        "Protect PDF", "Unlock PDF", "Watermark PDF", "Remove Watermark",
        "Highlight PDF", "Edit & Sign PDF"
      ],
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      isPartOf: { "@type": "WebSite", name: "SmartUtilitiesAI", url: "https://www.smartutilitiesai.com" },
    },
  },

  "/tools/pdf/compress": {
    title: "PDF Compressor Online Free — SmartUtilitiesAI",
    description:
      "Compress PDF files online for free. Reduce PDF size by up to 80% without losing quality. Fast, browser-based processing — your files never leave your device.",
    canonicalPath: "/tools/pdf/compress",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-compress.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "PDF Compressor — SmartUtilitiesAI",
      url: "https://www.smartutilitiesai.com/tools/pdf/compress",
      description: "Compress PDF files online for free. Reduce PDF size by up to 80% without losing quality — browser-based.",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any (browser-based)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      isPartOf: { "@type": "WebSite", name: "SmartUtilitiesAI", url: "https://www.smartutilitiesai.com" },
    },
  },

  "/tools/pdf/merge": {
    title: "Merge PDF Files Online Free — SmartUtilitiesAI",
    description:
      "Merge multiple PDF files into one online for free. Drag, reorder, and combine PDFs in seconds — browser-based, no uploads to servers, completely private.",
    canonicalPath: "/tools/pdf/merge",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-merge.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "PDF Merger — SmartUtilitiesAI",
      url: "https://www.smartutilitiesai.com/tools/pdf/merge",
      description: "Merge multiple PDF files into one online for free. Drag, reorder, and combine PDFs — browser-based and private.",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any (browser-based)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      isPartOf: { "@type": "WebSite", name: "SmartUtilitiesAI", url: "https://www.smartutilitiesai.com" },
    },
  },

  "/tools/pdf/split": {
    title: "Split PDF Online Free — SmartUtilitiesAI",
    description:
      "Split a PDF into individual pages or custom page ranges online for free. Extract and download specific pages — privacy-first, all processing in your browser.",
    canonicalPath: "/tools/pdf/split",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-split.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "PDF Splitter — SmartUtilitiesAI",
      url: "https://www.smartutilitiesai.com/tools/pdf/split",
      description: "Split a PDF into individual pages or custom ranges online for free — privacy-first browser-based tool.",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any (browser-based)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      isPartOf: { "@type": "WebSite", name: "SmartUtilitiesAI", url: "https://www.smartutilitiesai.com" },
    },
  },

  "/tools/pdf/unlock": {
    title: "PDF Unlock Online Free — Remove PDF Password",
    description:
      "Remove passwords and unlock protected PDF files online for free. Enter the password once and download an unlocked PDF — browser-based, no server uploads.",
    canonicalPath: "/tools/pdf/unlock",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-unlock.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "PDF Unlocker — SmartUtilitiesAI",
      url: "https://www.smartutilitiesai.com/tools/pdf/unlock",
      description: "Remove passwords and unlock protected PDF files online for free — browser-based, no server uploads.",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any (browser-based)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      isPartOf: { "@type": "WebSite", name: "SmartUtilitiesAI", url: "https://www.smartutilitiesai.com" },
    },
  },

  "/tools/pdf/protect": {
    title: "Protect PDF with Password Online — SmartUtilitiesAI",
    description:
      "Add password protection to your PDF files online for free. Set open and edit passwords to secure sensitive documents — browser-based, completely private.",
    canonicalPath: "/tools/pdf/protect",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-protect.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/pdf/rotate": {
    title: "Rotate PDF Pages Online Free — SmartUtilitiesAI",
    description:
      "Rotate individual or all pages in a PDF online for free. Fix page orientation in seconds — browser-based tool with no file uploads to external servers.",
    canonicalPath: "/tools/pdf/rotate",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-rotate.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/pdf/to-images": {
    title: "Convert PDF to Images Online Free — SmartUtilitiesAI",
    description:
      "Convert PDF pages to JPG or PNG images online for free. Extract every page as a high-resolution image — fast, browser-based, no server uploads required.",
    canonicalPath: "/tools/pdf/to-images",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-to-images.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/pdf/from-images": {
    title: "Images to PDF Converter Online Free — SmartUtilitiesAI",
    description:
      "Convert JPG, PNG, and WebP images to PDF online for free. Combine multiple images into a single PDF document — browser-based, privacy-first, no uploads.",
    canonicalPath: "/tools/pdf/from-images",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-from-images.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/pdf/ocr": {
    title: "PDF OCR — Extract Text from Scanned PDFs Online",
    description:
      "Extract text from scanned PDFs and images with OCR online for free. Convert image-based PDFs to searchable, editable text — browser-based, completely private.",
    canonicalPath: "/tools/pdf/ocr",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-ocr.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/pdf/watermark": {
    title: "Add Watermark to PDF Online Free — SmartUtilitiesAI",
    description:
      "Add text or image watermarks to PDF files online for free. Customize opacity, position, and size — fast, browser-based processing, no uploads to servers.",
    canonicalPath: "/tools/pdf/watermark",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-watermark.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/pdf/remove-watermark": {
    title: "Remove Watermark from PDF Online — SmartUtilitiesAI",
    description:
      "Remove unwanted watermarks from PDF files online for free. Clean up your documents quickly and easily — browser-based processing, your files stay private.",
    canonicalPath: "/tools/pdf/remove-watermark",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-remove-watermark.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/pdf/pdf-to-word": {
    title: "PDF to Word Converter Online Free — SmartUtilitiesAI",
    description:
      "Convert PDF files to editable Word documents online for free. Preserve formatting, tables, and images — browser-based conversion with complete privacy.",
    canonicalPath: "/tools/pdf/pdf-to-word",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-pdf-to-word.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/pdf/word-to-pdf": {
    title: "Word to PDF Converter Online Free — SmartUtilitiesAI",
    description:
      "Convert Word documents (DOCX, DOC) to PDF online for free. Preserve layout, fonts, and images — fast browser-based conversion, no server uploads needed.",
    canonicalPath: "/tools/pdf/word-to-pdf",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-word-to-pdf.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/pdf/highlight": {
    title: "Highlight PDF Text Online Free — SmartUtilitiesAI",
    description:
      "Highlight and annotate PDF text online for free. Add color highlights, underlines and notes to documents — browser-based, files stay on your device.",
    canonicalPath: "/tools/pdf/highlight",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-highlight.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/pdf/delete-pages": {
    title: "Delete PDF Pages Online Free — SmartUtilitiesAI",
    description:
      "Delete unwanted pages from a PDF online for free. Select and remove single or multiple pages quickly — browser-based, private, no file uploads to servers.",
    canonicalPath: "/tools/pdf/delete-pages",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-delete-pages.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/pdf/reorder": {
    title: "Reorder PDF Pages Online Free — SmartUtilitiesAI",
    description:
      "Reorder and rearrange PDF pages online for free. Drag and drop pages into any order and save — browser-based PDF organizer with complete privacy.",
    canonicalPath: "/tools/pdf/reorder",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-reorder.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/pdf/excel-to-pdf": {
    title: "Excel to PDF Converter Free — SmartUtilitiesAI",
    description:
      "Convert Excel (.xlsx, .xls) and CSV files to PDF instantly in your browser. All sheets, tables and formatting — 100% local, no uploads, no data sent to any server.",
    canonicalPath: "/tools/pdf/excel-to-pdf",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-excel.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/pdf/scan-to-pdf": {
    title: "Scan to PDF — Camera & Image to PDF | SmartUtilitiesAI",
    description:
      "Turn photos, scans, and camera captures into a multi-page PDF instantly. Upload images or use your device camera — runs entirely in your browser, no uploads required.",
    canonicalPath: "/tools/pdf/scan-to-pdf",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-scan.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/pdf/page-numbers": {
    title: "Add Page Numbers to PDF Free — SmartUtilitiesAI",
    description:
      "Add page numbers to any PDF in seconds. Choose position (header/footer), format (1, Page 1, 1/N), font size and starting number — all local, no uploads.",
    canonicalPath: "/tools/pdf/page-numbers",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-pagenumbers.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/pdf/repair": {
    title: "Repair PDF Online Free — Fix Corrupted PDFs | SmartUtilitiesAI",
    description:
      "Fix corrupted, damaged or broken PDF files instantly in your browser. Our PDF repair tool rebuilds the cross-reference table and re-compresses streams — 100% local.",
    canonicalPath: "/tools/pdf/repair",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-repair.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/pdf/compare": {
    title: "Compare Two PDF Files Side by Side — SmartUtilitiesAI",
    description:
      "Compare two PDF documents side by side in your browser. Spot differences visually, navigate pages independently — 100% private, no uploads, no server processing.",
    canonicalPath: "/tools/pdf/compare",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-compare.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/pdf/crop": {
    title: "Crop PDF Pages Online Free — SmartUtilitiesAI",
    description:
      "Draw a crop box to remove white borders or trim margins from every PDF page. Runs locally in your browser — zero uploads, instant download.",
    canonicalPath: "/tools/pdf/crop",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-crop.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/pdf/reorganize": {
    title: "Reorganize PDF Pages — Merge, Reorder & Combine | SmartUtilitiesAI",
    description:
      "Upload multiple PDFs, drag pages into any order, remove unwanted pages, then export as a single merged PDF. Fully browser-based — no uploads, complete privacy.",
    canonicalPath: "/tools/pdf/reorganize",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-reorganize.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/pdf/redact": {
    title: "Redact PDF Online Free — Remove Sensitive Data | SmartUtilitiesAI",
    description:
      "Permanently redact sensitive text, images and data from PDF files. Draw black boxes over confidential content — applied directly to the PDF in your browser, no uploads.",
    canonicalPath: "/tools/pdf/redact",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-pdf-redact.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  // ─── QR Tools ─────────────────────────────────────────────────────────────

  "/tools/qr": {
    title: "QR Code Generator Hub — SmartUtilitiesAI",
    description:
      "Create QR codes for UPI payments, Wi-Fi, WhatsApp, contact cards, locations, URLs and more. Fully browser-based — no uploads, instant PNG/SVG download.",
    canonicalPath: "/tools/qr",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/qr.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "QR Code Generator Hub — SmartUtilitiesAI",
      url: "https://www.smartutilitiesai.com/tools/qr",
      description: "Create QR codes for UPI, Wi-Fi, WhatsApp, contact, location, URL and more — fully browser-based, instant download.",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any (browser-based)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      isPartOf: { "@type": "WebSite", name: "SmartUtilitiesAI", url: "https://www.smartutilitiesai.com" },
    },
  },

  "/tools/qr/upi": {
    title: "UPI QR Code Generator (India) — SmartUtilitiesAI",
    description:
      "Generate UPI payment QR codes online instantly. Supports all major UPI apps. Download as PNG or SVG and share for instant payments — no uploads needed.",
    canonicalPath: "/tools/qr/upi",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/qr-upi.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "UPI QR Code Generator — SmartUtilitiesAI",
      url: "https://www.smartutilitiesai.com/tools/qr/upi",
      description: "Generate UPI payment QR codes online instantly. Supports all major UPI apps — download PNG or SVG.",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any (browser-based)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      isPartOf: { "@type": "WebSite", name: "SmartUtilitiesAI", url: "https://www.smartutilitiesai.com" },
    },
  },

  "/tools/qr/wifi": {
    title: "Wi-Fi QR Code Generator Free — SmartUtilitiesAI",
    description:
      "Create Wi-Fi QR codes with SSID and password so guests can connect instantly. Download PNG or SVG — runs locally in your browser, no uploads or data sent.",
    canonicalPath: "/tools/qr/wifi",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/qr-wifi.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/qr/whatsapp": {
    title: "WhatsApp QR Code Generator — SmartUtilitiesAI",
    description:
      "Create WhatsApp QR codes for direct chat links and pre-filled messages. Instant PNG/SVG download — browser-based, no data sent to external servers.",
    canonicalPath: "/tools/qr/whatsapp",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/qr-whatsapp.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/qr/contact": {
    title: "Contact vCard QR Code Generator — SmartUtilitiesAI",
    description:
      "Create vCard QR codes with name, phone, email, and address. Scan to save contact instantly — fully browser-based, no uploads, instant PNG/SVG download.",
    canonicalPath: "/tools/qr/contact",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/qr-contact.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/qr/location": {
    title: "Location QR Code Generator — SmartUtilitiesAI",
    description:
      "Create a Google Maps location QR code for shops, events, or deliveries. Scan to navigate instantly — runs locally in your browser with no data uploads.",
    canonicalPath: "/tools/qr/location",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/qr-location.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/qr/url": {
    title: "URL QR Code Generator Free — SmartUtilitiesAI",
    description:
      "Create QR codes for any website URL online for free. Customize styling and download PNG or SVG — 100% local processing, no server uploads required.",
    canonicalPath: "/tools/qr/url",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/qr-url.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  // ─── Calculators ──────────────────────────────────────────────────────────

  "/tools/calculators": {
    title: "Online Calculators — Finance, Tax & Work Tools",
    description:
      "Free online calculators for EMI, home loans, income tax, salary, commute costs, discounts and more. Accurate results instantly — no sign-up required.",
    canonicalPath: "/tools/calculators",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-calculators.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Online Calculators Hub — SmartUtilitiesAI",
      url: "https://www.smartutilitiesai.com/tools/calculators",
      description: "Free online calculators for EMI, home loans, income tax, salary, commute costs and more — accurate, instant results.",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any (browser-based)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      isPartOf: { "@type": "WebSite", name: "SmartUtilitiesAI", url: "https://www.smartutilitiesai.com" },
    },
  },

  "/tools/calculators/finance/emi-calculator": {
    title: "EMI Calculator Online — Loan EMI in Seconds",
    description:
      "Calculate loan EMI online instantly. Enter loan amount, interest rate, and tenure to get monthly instalment, total interest, and full amortization schedule.",
    canonicalPath: "/tools/calculators/finance/emi-calculator",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-calculators-finance-emi-calculator.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "EMI Calculator — SmartUtilitiesAI",
      url: "https://www.smartutilitiesai.com/tools/calculators/finance/emi-calculator",
      description: "Calculate loan EMI online instantly with monthly instalment, total interest, and full amortization schedule.",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any (browser-based)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      isPartOf: { "@type": "WebSite", name: "SmartUtilitiesAI", url: "https://www.smartutilitiesai.com" },
    },
  },

  "/tools/calculators/finance/emi-car-loan": {
    title: "Car Loan EMI Calculator Online — SmartUtilitiesAI",
    description:
      "Calculate car loan EMI online instantly. Enter vehicle price, down payment, interest rate and tenure to see monthly payments and total interest payable.",
    canonicalPath: "/tools/calculators/finance/emi-car-loan",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-calculators-finance-emi-car-loan.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/calculators/finance/emi-home-loan": {
    title: "Home Loan EMI Calculator Online — SmartUtilitiesAI",
    description:
      "Calculate home loan EMI online for free. Enter loan amount, interest rate and tenure to get monthly EMI, total payable amount and a full payment schedule.",
    canonicalPath: "/tools/calculators/finance/emi-home-loan",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-calculators-finance-emi-home-loan.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/calculators/finance/loan-eligibility": {
    title: "Loan Eligibility Calculator Online — SmartUtilitiesAI",
    description:
      "Check your loan eligibility online for free. Enter income, expenses, and existing EMIs to find out how much loan you can qualify for — instant results.",
    canonicalPath: "/tools/calculators/finance/loan-eligibility",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-calculators-finance-loan-eligibility.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/calculators/finance/simple-interest": {
    title: "Simple Interest Calculator Online — SmartUtilitiesAI",
    description:
      "Calculate simple interest online for free. Enter principal, rate and time to get interest earned or payable, total amount, and a clear breakdown instantly.",
    canonicalPath: "/tools/calculators/finance/simple-interest",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-calculators-finance-simple-interest.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/calculators/work/salary": {
    title: "Salary Calculator Online — CTC to Take-Home Pay",
    description:
      "Calculate your take-home salary from CTC online. Break down gross salary, deductions, PF, tax, and net in-hand pay — free, accurate, and instant results.",
    canonicalPath: "/tools/calculators/work/salary",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-calculators-work-salary.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/calculators/work/commute-cost": {
    title: "Commute Cost Calculator Online — SmartUtilitiesAI",
    description:
      "Calculate your daily, monthly, and yearly commute cost online. Enter distance, fuel type, and prices to find out what your work commute really costs you.",
    canonicalPath: "/tools/calculators/work/commute-cost",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-calculators-work-commute-cost.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/calculators/work/income-tax": {
    title: "Income Tax Calculator India Online — SmartUtilitiesAI",
    description:
      "Calculate income tax for India online free. Compare old vs new tax regime, compute tax liability, and plan deductions — updated for the latest tax slabs.",
    canonicalPath: "/tools/calculators/work/income-tax",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-calculators-work-income-tax.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/calculators/work/leave-encashment": {
    title: "Leave Encashment Calculator Online — SmartUtilitiesAI",
    description:
      "Calculate leave encashment payout online for free. Enter basic salary, leaves earned, and applicable rules to get an accurate leave encashment amount instantly.",
    canonicalPath: "/tools/calculators/work/leave-encashment",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-calculators-work-leave-encashment.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/calculators/shopping/discount": {
    title: "Discount Calculator Online Free — SmartUtilitiesAI",
    description:
      "Calculate discounts, sale prices, and savings online instantly. Enter original price and discount percentage to find final price and amount saved — free.",
    canonicalPath: "/tools/calculators/shopping/discount",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-calculators-shopping-discount.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  // ─── Office & Productivity ────────────────────────────────────────────────

  "/tools/office-tools": {
    title: "Office Tools — Convert, Transform & Automate Files",
    description:
      "Free online office tools: CSV to Excel, JSON to CSV, HTML to PDF, Markdown to HTML, invoice generator, file renaming and more — privacy-first, browser-based.",
    canonicalPath: "/tools/office-tools",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-office-tools.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Office Tools Hub — SmartUtilitiesAI",
      url: "https://www.smartutilitiesai.com/tools/office-tools",
      description: "Free online office tools: CSV/JSON/Excel converters, HTML to PDF, invoice generator and more — privacy-first.",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any (browser-based)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      isPartOf: { "@type": "WebSite", name: "SmartUtilitiesAI", url: "https://www.smartutilitiesai.com" },
    },
  },

  "/tools/office-tools/csv-to-excel": {
    title: "CSV to Excel Converter Online Free — SmartUtilitiesAI",
    description:
      "Convert CSV files to Excel (XLSX) online for free. Preserve formatting and multiple sheets — fast, browser-based conversion with no file uploads to servers.",
    canonicalPath: "/tools/office-tools/csv-to-excel",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-office-tools-csv-to-excel.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/office-tools/clean-bank-statement": {
    title: "Clean Bank Statement Excel Online — SmartUtilitiesAI",
    description:
      "Clean bank statement Excel files with debit/credit detection, date normalization, duplicate removal and expense categorization — browser-based and private.",
    canonicalPath: "/tools/office-tools/clean-bank-statement",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-office-tools-clean-bank-statement.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/office-tools/json-to-csv": {
    title: "JSON to CSV Converter Online Free — SmartUtilitiesAI",
    description:
      "Convert JSON data to CSV format online for free. Flatten nested objects, choose columns, and export — browser-based, privacy-first, no server uploads.",
    canonicalPath: "/tools/office-tools/json-to-csv",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-office-tools-json-to-csv.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/office-tools/excel-to-csv": {
    title: "Excel to CSV Converter Online Free — SmartUtilitiesAI",
    description:
      "Convert Excel (XLSX/XLS) files to CSV online for free. Export all sheets or selected data as CSV — fast, browser-based processing with complete privacy.",
    canonicalPath: "/tools/office-tools/excel-to-csv",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-office-tools-excel-to-csv.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/office-tools/csv-to-json": {
    title: "CSV to JSON Converter Online Free — SmartUtilitiesAI",
    description:
      "Convert CSV files to JSON format online for free. Choose output structure, handle headers, and export — browser-based, private, instant results.",
    canonicalPath: "/tools/office-tools/csv-to-json",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-office-tools-csv-to-json.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/office-tools/html-to-pdf": {
    title: "HTML to PDF Converter Online Free — SmartUtilitiesAI",
    description:
      "Convert HTML pages or code to PDF online for free. Paste HTML or enter a URL and download a perfectly rendered PDF — browser-based, no server uploads.",
    canonicalPath: "/tools/office-tools/html-to-pdf",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-office-tools-html-to-pdf.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/office-tools/xml-to-json": {
    title: "XML to JSON Converter Online Free — SmartUtilitiesAI",
    description:
      "Convert XML data to JSON format online for free. Handle namespaces, attributes, and nested elements — browser-based converter, privacy-first, no uploads.",
    canonicalPath: "/tools/office-tools/xml-to-json",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-office-tools-xml-to-json.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/office-tools/markdown-to-html": {
    title: "Markdown to HTML Converter Online — SmartUtilitiesAI",
    description:
      "Convert Markdown to HTML online for free. Preview rendered output and copy clean HTML code instantly — fully browser-based, private, no sign-up needed.",
    canonicalPath: "/tools/office-tools/markdown-to-html",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-office-tools-markdown-to-html.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/office-tools/json-to-xml": {
    title: "JSON to XML Converter Online Free — SmartUtilitiesAI",
    description:
      "Convert JSON data to well-formed XML online for free. Configure element names, attributes, and formatting — browser-based, private, instant conversion.",
    canonicalPath: "/tools/office-tools/json-to-xml",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-office-tools-json-to-xml.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/office-tools/file-renaming": {
    title: "Bulk File Renaming Tool Online — SmartUtilitiesAI",
    description:
      "Rename multiple files in bulk online free. Apply patterns, add prefixes, suffixes, numbering, and date stamps — browser-based, files never leave your device.",
    canonicalPath: "/tools/office-tools/file-renaming",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-office-tools-file-renaming.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/office-tools/invoice-generator": {
    title: "Free Invoice Generator Online — SmartUtilitiesAI",
    description:
      "Create professional invoices online for free. Add items, taxes, client details, and branding — then download as PDF instantly. No account or sign-up needed.",
    canonicalPath: "/tools/office-tools/invoice-generator",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-office-tools-invoice-generator.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Free Invoice Generator — SmartUtilitiesAI",
      url: "https://www.smartutilitiesai.com/tools/office-tools/invoice-generator",
      description: "Create professional invoices online for free. Add items, taxes, branding and download as PDF instantly.",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any (browser-based)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      isPartOf: { "@type": "WebSite", name: "SmartUtilitiesAI", url: "https://www.smartutilitiesai.com" },
    },
  },

  "/tools/office-tools/email-text-utils": {
    title: "Email & Text Utilities Online — SmartUtilitiesAI",
    description:
      "Clean, format, and transform email and text content online. Remove duplicates, extract emails, fix line breaks, and more — browser-based text utility tools.",
    canonicalPath: "/tools/office-tools/email-text-utils",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-office-tools-email-text-utils.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/office-tools/excel-append": {
    title: "Excel Append & Merge Tool Online — SmartUtilitiesAI",
    description:
      "Append and merge Excel files online for free. Combine multiple XLSX sheets into one file — browser-based, private, no data sent to external servers.",
    canonicalPath: "/tools/office-tools/excel-append",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-office-tools-excel-append.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  // ─── Audio & Video ────────────────────────────────────────────────────────

  "/tools/audio-video-studio": {
    title: "Audio & Video Studio — Edit, Convert & Create",
    description:
      "Free online audio and video studio: edit videos, trim clips, convert formats, boost audio, extract audio, make GIFs and record your screen — all browser-based.",
    canonicalPath: "/tools/audio-video-studio",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-audio-video-studio.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Audio & Video Studio — SmartUtilitiesAI",
      url: "https://www.smartutilitiesai.com/tools/audio-video-studio",
      description: "Free online audio and video studio: edit, trim, convert, boost audio, extract audio, make GIFs, record screen — browser-based.",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any (browser-based)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      isPartOf: { "@type": "WebSite", name: "SmartUtilitiesAI", url: "https://www.smartutilitiesai.com" },
    },
  },

  "/tools/audio-video-studio/video-editor": {
    title: "Online Video Editor Free — SmartUtilitiesAI",
    description:
      "Edit videos online free — no software install needed. Trim, cut, add text, filters, and transitions with this browser-based, privacy-first video editor.",
    canonicalPath: "/tools/audio-video-studio/video-editor",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-audio-video-studio-video-editor.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Online Video Editor — SmartUtilitiesAI",
      url: "https://www.smartutilitiesai.com/tools/audio-video-studio/video-editor",
      description: "Edit videos online for free — trim, cut, add text, filters and transitions — browser-based, privacy-first.",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any (browser-based)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      isPartOf: { "@type": "WebSite", name: "SmartUtilitiesAI", url: "https://www.smartutilitiesai.com" },
    },
  },

  "/tools/audio-video-studio/resize-aspect": {
    title: "Free Reel Maker with Auto Captions (Hindi, English) — SmartUtilitiesAI",
    description:
      "Make Reels and Shorts in your browser: join clips, resize to 9:16, add Hindi or English captions and music, and download an MP4 with no watermark.",
    canonicalPath: "/tools/audio-video-studio/resize-aspect",
    robots: "index,follow",
    ogType: "website",
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
  },

  "/tools/audio-video-studio/text-to-voice": {
    title: "Text to Voice in Your Language, Free — SmartUtilitiesAI",
    description:
      "Turn text into speech in Hindi, Tamil, Telugu, Bengali, English and more. The voice runs on your device. Save the audio or share it.",
    canonicalPath: "/tools/audio-video-studio/text-to-voice",
    robots: "index,follow",
    ogType: "website",
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
  },

  "/tools/audio-video-studio/trim-audio": {
    title: "Trim and Split Audio Online Free — SmartUtilitiesAI",
    description:
      "Cut MP3, M4A and WAV files in your browser. Add fades, shorten pauses, split into parts and save as MP3, M4A or WAV. Files stay on your device.",
    canonicalPath: "/tools/audio-video-studio/trim-audio",
    robots: "index,follow",
    ogType: "website",
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
  },

  "/tools/audio-video-studio/video-trim-split": {
    title: "Video Trimmer & Splitter Online Free — SmartUtilitiesAI",
    description:
      "Trim and split video files online for free. Remove unwanted sections, cut clips to size, and download instantly — browser-based, no uploads to servers.",
    canonicalPath: "/tools/audio-video-studio/video-trim-split",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-audio-video-studio-video-trim-split.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/audio-video-studio/video-converter": {
    title: "Video Converter Online Free — SmartUtilitiesAI",
    description:
      "Convert video files between MP4, WebM, AVI, MOV and more online for free. Fast browser-based conversion — your video files never leave your device.",
    canonicalPath: "/tools/audio-video-studio/video-converter",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-audio-video-studio-video-converter.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/audio-video-studio/audio-booster": {
    title: "Audio Booster Online Free — Increase Volume Online",
    description:
      "Boost audio volume for videos and audio files online for free. Normalize, amplify, or custom boost levels without re-encoding — browser-based, fast, private.",
    canonicalPath: "/tools/audio-video-studio/audio-booster",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-audio-video-studio-audio-booster.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/audio-video-studio/extract-audio": {
    title: "Extract Audio from Video Online Free — SmartUtilitiesAI",
    description:
      "Extract audio from video files online for free. Save MP3 or WAV from any MP4, WebM, or AVI — browser-based extraction with no uploads to external servers.",
    canonicalPath: "/tools/audio-video-studio/extract-audio",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-audio-video-studio-extract-audio.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/audio-video-studio/merge-media": {
    title: "Merge Audio & Video Files Online — SmartUtilitiesAI",
    description:
      "Merge multiple audio or video files online for free. Combine clips into a single file in seconds — browser-based media merger, privacy-first, no uploads.",
    canonicalPath: "/tools/audio-video-studio/merge-media",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-audio-video-studio-merge-media.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/audio-video-studio/gif-maker": {
    title: "GIF Maker Online Free — Video to GIF Converter",
    description:
      "Create animated GIFs from videos or images online for free. Set frame rate, size, and loop settings — browser-based GIF maker, instant download, no uploads.",
    canonicalPath: "/tools/audio-video-studio/gif-maker",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-audio-video-studio-gif-maker.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/audio-video-studio/convert-audio": {
    title: "Audio Converter Online Free — SmartUtilitiesAI",
    description:
      "Convert audio files between MP3, WAV, AAC, OGG, FLAC and more online for free. Fast browser-based audio conversion — files stay on your device, fully private.",
    canonicalPath: "/tools/audio-video-studio/convert-audio",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-audio-video-studio-convert-audio.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/audio-video-studio/thumbnail": {
    title: "YouTube Thumbnail Maker Online Free — SmartUtilitiesAI",
    description:
      "Create eye-catching YouTube thumbnails online for free. Use templates, add text, images, and effects — browser-based thumbnail designer, instant download.",
    canonicalPath: "/tools/audio-video-studio/thumbnail",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-audio-video-studio-thumbnail.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/audio-video-studio/screen-recorder": {
    title: "Screen Recorder Online Free — SmartUtilitiesAI",
    description:
      "Record your screen online for free directly in your browser. Capture full screen, window, or tab with optional audio — no software install, instant download.",
    canonicalPath: "/tools/audio-video-studio/screen-recorder",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-audio-video-studio-screen-recorder.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/audio-video-studio/story-audio-reader": {
    title: "Story Audio Reader: Text to Speech for Stories | SmartUtilitiesAI",
    description:
      "Listen to any story, article or script read aloud in your browser, with paragraph navigation and reading modes. No uploads needed.",
    canonicalPath: "/tools/audio-video-studio/story-audio-reader",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-audio-video-studio-story-audio-reader.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Story Audio Reader",
      description: "Browser-based text-to-speech reader for stories, articles, and scripts. Private, no uploads, uses device voices.",
      url: "https://www.smartutilitiesai.com/tools/audio-video-studio/story-audio-reader",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any (browser-based)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      isPartOf: { "@type": "WebSite", name: "SmartUtilitiesAI", url: "https://www.smartutilitiesai.com" },
    },
  },

  "/tools/audio-video-studio/media-download-studio": {
    title: "Media Download Studio — SmartUtilitiesAI",
    description:
      "Download media from popular platforms online. Save videos and audio for offline use — browser-based media downloader with support for multiple formats.",
    canonicalPath: "/tools/audio-video-studio/media-download-studio",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-audio-video-studio-media-download-studio.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  // ─── File Tools ───────────────────────────────────────────────────────────

  "/tools/file-conversion": {
    title: "File Conversion Tools Online Free — SmartUtilitiesAI",
    description:
      "Convert files between dozens of formats online for free. Documents, images, audio, video and more — browser-based file converter with privacy-first processing.",
    canonicalPath: "/tools/file-conversion",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-file-conversion.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/file-comparator/text": {
    title: "Text File Comparator Online Free — SmartUtilitiesAI",
    description:
      "Compare two text files or code snippets online for free. Highlight differences, additions, and deletions side-by-side — browser-based diff tool, fully private.",
    canonicalPath: "/tools/file-comparator/text",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-file-comparator-text.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/local-share": {
    title: "Local File Share — Transfer Files on Your Network",
    description:
      "Share files between devices on your local network without internet. Fast, private peer-to-peer transfer — browser-based local sharing with zero cloud uploads.",
    canonicalPath: "/tools/local-share",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-local-share.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  // ─── Web & Network ────────────────────────────────────────────────────────

  "/tools/web-trust": {
    title: "Web & Network Trust Tools — SmartUtilitiesAI",
    description:
      "Test your internet speed, check website safety, scan for device vulnerabilities, and monitor data usage — free web trust and network security tools online.",
    canonicalPath: "/tools/web-trust",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-web-trust.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebApplication",
          "name": "Web & Network Trust Tools — SmartUtilitiesAI",
          "url": "https://www.smartutilitiesai.com/tools/web-trust",
          "description": "Free web trust and network security tools: internet speed test, website safety checker, device security scan, and more.",
          "applicationCategory": "UtilitiesApplication",
          "operatingSystem": "Any (browser-based)",
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" }
        },
        {
          "@type": "BreadcrumbList",
          "itemListElement": [
            { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://www.smartutilitiesai.com/" },
            { "@type": "ListItem", "position": 2, "name": "Tools", "item": "https://www.smartutilitiesai.com/tools" },
            { "@type": "ListItem", "position": 3, "name": "Web & Network Trust", "item": "https://www.smartutilitiesai.com/tools/web-trust" }
          ]
        }
      ]
    },
  },

  "/tools/web-trust/internet-speed-test": {
    title: "Internet Speed Test Online Free — SmartUtilitiesAI",
    description:
      "Test your internet speed online for free. Measure download, upload, and ping in seconds — accurate, no app install needed, works on any device or browser.",
    canonicalPath: "/tools/web-trust/internet-speed-test",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-web-trust-internet-speed-test.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Internet Speed Test — SmartUtilitiesAI",
      url: "https://www.smartutilitiesai.com/tools/web-trust/internet-speed-test",
      description: "Test internet speed online for free. Measure download, upload, and ping — accurate, no install, works on any browser.",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any (browser-based)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      isPartOf: { "@type": "WebSite", name: "SmartUtilitiesAI", url: "https://www.smartutilitiesai.com" },
    },
  },

  "/tools/web-trust/website-safety-checker": {
    title: "Website Safety Checker Online Free — SmartUtilitiesAI",
    description:
      "Check if a website is safe before you visit. Scan URLs for malware, phishing, and blacklists online for free — protect yourself with our website trust checker.",
    canonicalPath: "/tools/web-trust/website-safety-checker",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-web-trust-website-safety-checker.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Website Safety Checker — SmartUtilitiesAI",
      url: "https://www.smartutilitiesai.com/tools/web-trust/website-safety-checker",
      description: "Check if a website is safe. Scan URLs for malware, phishing, and blacklists online for free.",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any (browser-based)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      isPartOf: { "@type": "WebSite", name: "SmartUtilitiesAI", url: "https://www.smartutilitiesai.com" },
    },
  },

  "/tools/web-trust/device-security-check": {
    title: "Device Security Check Online — SmartUtilitiesAI",
    description:
      "Check your device's security posture online for free. Detect browser vulnerabilities, insecure settings, and privacy risks — no downloads or software installs.",
    canonicalPath: "/tools/web-trust/device-security-check",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-web-trust-device-security-check.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/web-trust/device-system-assistant": {
    title: "Device System Assistant Online — SmartUtilitiesAI",
    description:
      "Get details about your device, browser, OS, screen, network and more online. Instant system diagnostics without any app install — browser-based, fully private.",
    canonicalPath: "/tools/web-trust/device-system-assistant",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-web-trust-device-system-assistant.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/web-trust/data-usage-calculator": {
    title: "Data Usage Calculator Online — SmartUtilitiesAI",
    description:
      "Calculate internet data usage online for free. Estimate how much data streaming, browsing, gaming, or remote work consumes — plan your data pack better.",
    canonicalPath: "/tools/web-trust/data-usage-calculator",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-web-trust-data-usage-calculator.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  // ─── Security ─────────────────────────────────────────────────────────────

  "/tools/security/security-tools-home": {
    title: "Security Tools — Passwords & Data Safety Online",
    description:
      "Free online security tools: password safety lab, hash generators, and encryption helpers. Protect your data with privacy-first browser-based security utilities.",
    canonicalPath: "/tools/security/security-tools-home",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-security-security-tools-home.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/security/password-safety-lab": {
    title: "Password Safety Lab — Test & Generate Passwords",
    description:
      "Test password strength and generate secure passwords online free. Analyze vulnerabilities, check entropy, and create strong random passwords — fully private.",
    canonicalPath: "/tools/security/password-safety-lab",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-security-password-safety-lab.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Password Safety Lab — SmartUtilitiesAI",
      url: "https://www.smartutilitiesai.com/tools/security/password-safety-lab",
      description: "Test password strength and generate secure passwords online for free. Analyze entropy and create strong random passwords — fully private.",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any (browser-based)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      isPartOf: { "@type": "WebSite", name: "SmartUtilitiesAI", url: "https://www.smartutilitiesai.com" },
    },
  },

  // ─── Social Tools ─────────────────────────────────────────────────────────

  "/tools/social": {
    title: "Social Media Tools — Captions & Viral Hooks Online",
    description:
      "Free social media tools: generate captions, viral hooks, and engaging content for Instagram, TikTok, LinkedIn and more — AI-powered, free, no account needed.",
    canonicalPath: "/tools/social",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-social.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/social/caption-generator": {
    title: "Social Media Caption Generator Free — SmartUtilitiesAI",
    description:
      "Generate compelling social media captions for Instagram, Facebook, Twitter, and LinkedIn for free. AI-powered, fast, and tailored to your niche — no sign-up.",
    canonicalPath: "/tools/social/caption-generator",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-social-caption-generator.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  "/tools/social/viral-hook-generator": {
    title: "Viral Hook Generator Online Free — SmartUtilitiesAI",
    description:
      "Generate viral hooks for social media posts, Reels, and TikToks free. AI-crafted opening lines that stop the scroll — instant results, no login needed.",
    canonicalPath: "/tools/social/viral-hook-generator",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-social-viral-hook-generator.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },

  // ─── Communication ────────────────────────────────────────────────────────

  "/private-messenger": {
    title: "Private Messenger — Secure WebRTC Browser Chat",
    description:
      "Free browser-to-browser private chat with QR code room link-up, file transfers, and voice/video calls. No server storage. Powered by WebRTC. Zero signup needed.",
    canonicalPath: "/private-messenger",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/private-messenger.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Private Messenger — SmartUtilitiesAI",
      url: "https://www.smartutilitiesai.com/private-messenger",
      description:
        "Free browser-to-browser private chat with QR code room link-up, file transfers, and voice/video calls. No server-side message storage. Powered by WebRTC. Zero signup.",
      applicationCategory: "CommunicationApplication",
      operatingSystem: "Any (browser-based)",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
      featureList: [
        "Peer-to-peer WebRTC messaging",
        "QR code room invite — scan and join",
        "File transfer with live progress tracking",
        "Voice and video calls",
        "Zero server-side message storage",
        "Custom emoji avatar and display name",
        "No signup or account required",
        "Works on any modern browser",
      ],
      isPartOf: {
        "@type": "WebSite",
        name: "SmartUtilitiesAI",
        url: "https://www.smartutilitiesai.com",
      },
    },
  },

  "/live-camera-monitor": {
    title: "Live Camera Monitor Online Free — SmartUtilitiesAI",
    description:
      "Turn your browser into a live camera monitor free. View your webcam feed, set motion alerts, and record clips — browser-based, no app install required.",
    canonicalPath: "/live-camera-monitor",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/live-camera-monitor.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Live Camera Monitor — SmartUtilitiesAI",
      url: "https://www.smartutilitiesai.com/live-camera-monitor",
      description: "Turn any browser into a live camera monitor for free. View webcam feed, set motion alerts, and record clips — browser-based, no install.",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any (browser-based)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      isPartOf: { "@type": "WebSite", name: "SmartUtilitiesAI", url: "https://www.smartutilitiesai.com" },
    },
  },

  // ─── Student ──────────────────────────────────────────────────────────────

  "/tools/student-exam-helper": {
    title: "Student Exam Helper Online Free — SmartUtilitiesAI",
    description:
      "Free online exam helper for students: summarize notes, generate practice questions, create flashcards, and study smarter — AI-powered, no account needed.",
    canonicalPath: "/tools/student-exam-helper",
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/tools-student-exam-helper.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
    jsonLd: undefined,
  },
};

// ─── Pages that need only a title and description ───────────────────────────
const PLAIN_PAGES: [path: string, title: string, description: string][] = [
  ['/dev-tools/code-beautifiers/csharp-formatter', 'C# Formatter Online Free', 'Format C# code with clean indentation. Paste your code, get the result and copy it. Free online developer tool, no sign-up needed.'],
  ['/dev-tools/code-beautifiers/css-minifier', 'CSS Minifier Online Free', 'Minify CSS to make stylesheets smaller. Paste your code, get the result and copy it. Free online developer tool, no sign-up needed.'],
  ['/dev-tools/code-beautifiers/html-minifier', 'HTML Minifier Online Free', 'Minify HTML by removing spaces and comments. Paste your code, get the result and copy it. Free online developer tool, no sign-up needed.'],
  ['/dev-tools/code-beautifiers/java-formatter', 'Java Formatter Online Free', 'Format Java code so it is easy to read. Paste your code, get the result and copy it. Free online developer tool, no sign-up needed.'],
  ['/dev-tools/code-beautifiers/js-minifier', 'JavaScript Minifier Online Free', 'Minify JavaScript to reduce file size. Paste your code, get the result and copy it. Free online developer tool, no sign-up needed.'],
  ['/dev-tools/code-beautifiers/python-formatter', 'Python Formatter Online Free', 'Tidy Python code layout. Paste your code, get the result and copy it. Free online developer tool, no sign-up needed.'],
  ['/dev-tools/code-beautifiers/sql-formatter', 'SQL Formatter Online Free', 'Format SQL queries with readable line breaks. Paste your code, get the result and copy it. Free online developer tool, no sign-up needed.'],
  ['/dev-tools/code-beautifiers/ts-formatter', 'TypeScript Formatter Online Free', 'Format TypeScript code with consistent indentation. Paste your code, get the result and copy it. Free online developer tool, no sign-up needed.'],
  ['/dev-tools/code-beautifiers/ts-minifier', 'TypeScript Minifier Online Free', 'Minify TypeScript source to make it compact. Paste your code, get the result and copy it. Free online developer tool, no sign-up needed.'],
  ['/dev-tools/data-formatters/clean', 'Text Cleaner Online Free', 'Clean messy text: remove extra spaces, blank lines and unwanted characters, then copy the tidy result. Free, no sign-up.'],
  ['/dev-tools/data-formatters/ini', 'INI and Properties Formatter Online', 'Format and tidy INI and .properties configuration files. Paste, format and copy. Free developer tool, no sign-up.'],
  ['/dev-tools/data-formatters/md', 'Markdown Preview and Formatter Online', 'Write or paste Markdown, preview the formatted result and tidy the source text. Free online Markdown previewer and formatter, no sign-up needed.'],
  ['/dev-tools/db-query/json-to-sql', 'JSON to SQL Converter Online', 'Turn JSON data into SQL INSERT statements you can run in your database. Free online JSON to SQL converter for developers, no sign-up needed.'],
  ['/dev-tools/db-query/sql-explain-helper', 'SQL Explain Plan Helper Online', 'Make sense of a SQL query plan and spot the slow steps before you tune it. Free online SQL EXPLAIN helper for developers, no sign-up needed.'],
  ['/dev-tools/db-query/sqlserver-formatter', 'SQL Server Query Formatter Online', 'Format SQL Server (T-SQL) queries so they are easy to read, review and debug. Free online SQL formatter for developers, no sign-up needed.'],
  ['/tools/audio-video-studio/ai-voice-story-studio', 'AI Voice Story Studio', 'Turn a written story into narrated audio and a video you can share. Free online voice story studio that opens in your browser, no sign-up needed.'],
  ['/tools/audio-video-studio/animation-video-studio', 'Animated Video Maker Online Free', 'Create social-ready animated videos from built-in templates with a call-to-action ending. Free, in your browser.'],
  ['/tools/audio-video-studio/creative-video-maker', 'Creative Video Maker Online Free', 'Build creative videos from your photos and text for reels and shorts. Free video maker that runs in your browser.'],
  ['/tools/calculators/ctc-calculator', 'CTC to In-Hand Salary Calculator (India)', 'See where your CTC goes: in-hand salary, PF, tax and gratuity, with charts. Free CTC calculator for employees in India.'],
  ['/tools/calculators/finance/cc-balance-transfer', 'Credit Card Balance Transfer Calculator', 'Compare the cost of moving a credit card balance with what you pay now, including fees. Free online calculator, no sign-up.'],
  ['/tools/calculators/finance/cc-cash-withdrawal', 'Credit Card Cash Withdrawal Charges Calculator', 'Work out the fee and interest you pay for withdrawing cash on a credit card, before you do it. Free online calculator, no sign-up.'],
  ['/tools/calculators/finance/compound-interest', 'Compound Interest Calculator', 'See how your money grows with compound interest over months or years, and how much is interest. Free online calculator, no sign-up.'],
  ['/tools/calculators/finance/emi', 'EMI Calculator for Home, Car and Other Loans', 'Calculate your monthly EMI, total interest and total payment for a home, car or personal loan. Free online calculator, no sign-up.'],
  ['/tools/calculators/finance/emi-credit-card-loan', 'Credit Card Loan EMI Calculator', 'Find the monthly EMI and total interest for a loan taken on your credit card. Free online calculator, no sign-up.'],
  ['/tools/calculators/finance/emi-personal-loan', 'Personal Loan EMI Calculator', 'Work out the monthly EMI, total interest and total repayment for a personal loan before you apply. Free online calculator, no sign-up.'],
  ['/tools/calculators/finance/fd', 'FD Calculator: Fixed Deposit Maturity', 'Calculate the maturity amount and interest earned on a fixed deposit for your rate and term. Free online calculator, no sign-up.'],
  ['/tools/calculators/finance/gst', 'GST Calculator: Add or Remove GST', 'Add GST to a price or remove it from a total, and see the tax amount and final price clearly. Free online calculator, no sign-up.'],
  ['/tools/calculators/finance/gst-discount', 'GST and Discount Calculator', 'Apply a discount and GST together to see the tax amount and the final price you will pay. Free online calculator, no sign-up.'],
  ['/tools/calculators/finance/loan-transfer', 'Loan Balance Transfer Savings Calculator', 'Check how much you could save by moving your loan to a lender with a lower interest rate. Free online calculator, no sign-up.'],
  ['/tools/calculators/finance/rd', 'RD Calculator: Recurring Deposit Maturity', 'Calculate the maturity value and interest earned on a monthly recurring deposit over your term. Free online calculator, no sign-up.'],
  ['/tools/calculators/finance/sip', 'SIP Calculator: Mutual Fund Returns Estimate', 'Estimate what a monthly SIP could grow to at the return rate and time period you choose. Free online calculator, no sign-up.'],
  ['/tools/calculators/shopping/grocery-budget', 'Grocery Budget Calculator', 'Plan your grocery spending, add up what you expect to buy and see whether it fits your budget. Free online calculator, no sign-up needed.'],
  ['/tools/calculators/shopping/gst', 'GST Calculator for Shopping', 'Check the GST amount and the final price of an item while you shop, so you know what you will pay at the counter. Free online calculator.'],
  ['/tools/calculators/shopping/percentage-off', 'Percentage Off Calculator', 'Find the sale price of an item and how much money you save from a percentage discount. Free online percentage off calculator, no sign-up.'],
  ['/tools/calculators/shopping/price-compare', 'Unit Price Comparison Calculator', 'Compare two or more pack sizes by unit price to find which one is better value for money. Free online price comparison calculator, no sign-up.'],
  ['/tools/calculators/work/gratuity', 'Gratuity Calculator (India)', 'Estimate the gratuity due to you in India, based on your last drawn salary and years of service. Free online gratuity calculator, no sign-up.'],
  ['/tools/calculators/work/hourly-rate', 'Hourly Rate Calculator', 'Turn a monthly or yearly salary into an hourly rate to compare job offers or price your own time. Free online hourly rate calculator.'],
  ['/tools/calculators/work/hra', 'HRA Exemption Calculator (India)', 'Work out how much of your house rent allowance (HRA) is exempt from income tax in India, using salary and rent paid. Free online calculator.'],
  ['/tools/calculators/work/inhand-to-ctc', 'In-Hand Salary to CTC Calculator', 'Estimate the CTC you need to ask for to get the monthly take-home salary you want. Free online in-hand salary to CTC calculator, no sign-up.'],
  ['/tools/calculators/work/notice-period-buyout', 'Notice Period Buyout Calculator', 'Estimate what it costs to buy out the remaining days of your notice period before you join a new job. Free online calculator, no sign-up.'],
  ['/tools/calculators/work/overtime-pay', 'Overtime Pay Calculator', 'Calculate your overtime pay from your wage, extra hours worked and overtime rate. Free online overtime calculator, no sign-up needed.'],
  ['/tools/calculators/work/pf', 'PF Calculator: Provident Fund Estimate', 'Estimate your provident fund (PF) contributions and how the balance could build up over the years. Free online PF calculator, no sign-up.'],
  ['/tools/calculators/work/salary-hike', 'Salary Hike Calculator', 'See your new salary and how much extra you get each month and year from a hike percentage. Free online salary hike calculator, no sign-up.'],
  ['/tools/calculators/work/wfh-cost', 'Work From Home Cost Calculator', 'Add up what working from home costs you each month, such as power, internet and supplies. Free online work from home cost calculator.'],
  ['/barcode/code128', 'Barcode Generator Online Free', 'Create Code 128 and other barcodes, print sticker sheets and export in bulk. Free online barcode generator that works in your browser, no sign-up.'],
  ['/tools/hash-generator/sha256', 'SHA-256 Hash Generator Online', 'Generate SHA-256 and other popular hashes from text. Free online tool, no sign-up.'],
  ['/tools/car', 'Car Tools and Calculators', 'Free car tools in one place: calculators and helpers for people who own a car or are planning to buy one. Works in your browser, no sign-up.'],
  ['/tools/image-tools/batch-convert', 'Batch Image Converter Online Free', 'Convert many images at once to another format such as JPG, PNG or WebP. Free batch image converter that works in your browser, no sign-up.'],
  ['/tools/image-tools/create-gif', 'GIF Maker: Create an Animated GIF', 'Turn a set of photos into an animated GIF and download it. Free online GIF maker that works in your browser, with no sign-up and no install.'],
  ['/tools/image-tools/png-to-webp', 'PNG to WebP Converter Online Free', 'Convert PNG images to WebP in your browser to make smaller files for your website. Choose a file, convert and download. Free, no sign-up.'],
  ['/tools/image-tools/svg-to-png', 'SVG to PNG Converter Online Free', 'Convert SVG vector files to PNG images in your browser. Choose a file, convert and download. Free SVG to PNG converter, no sign-up needed.'],
  ['/tools/image-tools/to-gif', 'Image to GIF Converter Online Free', 'Convert a JPG, PNG or other image to GIF in your browser. Choose a file, convert and download. Free image to GIF converter, no sign-up.'],
  ['/tools/image-tools/webp-to-jpg', 'WebP to JPG Converter Online Free', 'Convert WebP images to JPG so they open in any app or site. Choose a file, convert in your browser and download. Free, no sign-up.'],
  ['/tools/image-tools/webp-to-png', 'WebP to PNG Converter Online Free', 'Convert WebP images to PNG and keep transparency. Choose a file, convert in your browser and download. Free converter, no sign-up needed.'],
  ['/tools/qr/appointment', 'Appointment Booking QR Code Generator Free', 'Make a QR code that opens your booking page, so customers can scan and pick a time. Download it to print or share. Free, no sign-up.'],
  ['/tools/qr/assignment', 'Assignment Submission QR Code Generator Free', 'Make a QR code that opens your assignment submission link. Download it to print or share. Free QR generator, no sign-up.'],
  ['/tools/qr/attendance', 'Attendance QR Code Generator Free', 'Make a QR code that opens your attendance form, so people can scan and check in. Download it to print or share. Free, no sign-up.'],
  ['/tools/qr/brochure', 'Brochure or PDF QR Code Generator Free', 'Make a QR code that opens your brochure or PDF on any phone. Download it to print on flyers or share online. Free QR generator, no sign-up.'],
  ['/tools/qr/business-website', 'Business Website QR Code Generator Free', 'Make a QR code that opens your business website. Download it to print or share. Free QR generator, no sign-up.'],
  ['/tools/qr/class-notes', 'Class Notes QR Code Generator Free', 'Make a QR code that opens class notes or instructions. Download it to print or share. Free QR generator, no sign-up.'],
  ['/tools/qr/email', 'Email QR Code Generator Free', 'Make a QR code that opens a ready-to-send email. Download it to print or share. Free QR generator, no sign-up.'],
  ['/tools/qr/emergency', 'Emergency Call QR Code Generator Free', 'Make a QR code that opens an emergency phone number. Download it to print or share. Free QR generator, no sign-up.'],
  ['/tools/qr/google-review', 'Google Review QR Code Generator Free', 'Make a QR code that opens your Google review page. Download it to print or share. Free QR generator, no sign-up.'],
  ['/tools/qr/menu', 'Restaurant Menu QR Code Generator Free', 'Make a QR code that opens your restaurant menu, so guests can scan it at the table. Download it to print or share. Free, no sign-up.'],
  ['/tools/qr/phone', 'Phone Call QR Code Generator Free', 'Make a QR code that opens your phone number, so people can scan it and call you. Download it to print or share. Free, no sign-up.'],
  ['/tools/qr/report', 'Report or Result QR Code Generator Free', 'Make a QR code that opens a report or result link. Download it to print or share. Free QR generator, no sign-up.'],
];

for (const [path, title, description] of PLAIN_PAGES) {
  SEO_REGISTRY[path] ??= {
    title: `${title} — SmartUtilitiesAI`,
    description,
    canonicalPath: path,
    robots: "index,follow",
    ogType: "website",
    ogImage: "https://www.smartutilitiesai.com/assets/og/default.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
  };
}
