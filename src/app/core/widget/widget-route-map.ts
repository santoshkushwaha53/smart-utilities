// FILE: src/app/shared/widgets/widget-route-map.ts
export const WIDGET_MODULE_MAP: Array<{ prefix: string; json: string }> = [
  /* =========================================================
     ✅ Most specific first (important!)
     ========================================================= */

  // ✅ QR Tools
  { prefix: "/tools/qr", json: "assets/content/widgets/qr-tools.json" },
  { prefix: "/tools/qr-code", json: "assets/content/widgets/qr-tools.json" }, // alias

  // ✅ PDF Tools
  { prefix: "/tools/pdf", json: "assets/content/widgets/pdf-tools.json" },

  // ✅ Image Tools
  { prefix: "/tools/image-tools", json: "assets/content/widgets/image-tools.json" },

  // ✅ Social Tools
  { prefix: "/tools/social", json: "assets/content/widgets/social-tools.json" },

  // ✅ File Comparator
  { prefix: "/tools/file-comparator", json: "assets/content/widgets/file-comparator.json" },

  // ✅ Daily Life Calculators (and sub routes)
  { prefix: "/tools/calculators", json: "assets/content/widgets/calculators.json" },

  // ✅ Office Tools (nested routes)
  { prefix: "/tools/office-tools", json: "assets/content/widgets/office-tools.json" },

  // ✅ Dev Tools (you have BOTH styles)
  { prefix: "/tools/dev-tools", json: "assets/content/widgets/dev-tools.json" }, // tools/* style
  { prefix: "/dev-tools", json: "assets/content/widgets/dev-tools.json" },       // root style

  // ✅ Hash Generator (single tool)
  { prefix: "/tools/hash-generator", json: "assets/content/widgets/hash-generator.json" },

  // ✅ Learn / About / Contact (optional, if you want widgets there too)
  // { prefix: "/learn-more", json: "assets/content/widgets/learn-more.json" },
  // { prefix: "/about", json: "assets/content/widgets/about.json" },
  // { prefix: "/contact", json: "assets/content/widgets/contact.json" },
  // { prefix: "/pricing", json: "assets/content/widgets/pricing.json" },
  // { prefix: "/privacy-policy", json: "assets/content/widgets/privacy.json" },
  { prefix: "/terms", json: "assets/content/widgets/terms.json" },

  // ✅ Blog (optional)
  { prefix: "/blog", json: "assets/content/widgets/blog.json" },

  // ✅ Tools Directory (optional)
  { prefix: "/tools", json: "assets/content/widgets/misc.json" }, // fallback for any /tools/*
  { prefix: "/", json: "assets/content/widgets/misc.json" },      // global fallback
];