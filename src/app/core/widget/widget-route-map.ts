// FILE: src/app/core/widget/widget-route-map.ts
export const WIDGET_MODULE_MAP: Array<{ prefix: string; json: string }> = [
  /* =========================================================
     Order matters — most specific prefix FIRST
     ========================================================= */

  // ── QR Tools ──────────────────────────────────────────────
  { prefix: "/tools/qr",      json: "assets/content/widgets/qr-tools.json" },
  { prefix: "/tools/qr-code", json: "assets/content/widgets/qr-tools.json" }, // alias

  // ── PDF Tools ─────────────────────────────────────────────
  { prefix: "/tools/pdf", json: "assets/content/widgets/pdf-tools.json" },

  // ── Image Tools ───────────────────────────────────────────
  { prefix: "/tools/image-tools", json: "assets/content/widgets/image-tools.json" },

  // ── Security Tools ────────────────────────────────────────
  { prefix: "/tools/security", json: "assets/content/widgets/security-tools.json" },

  // ── Social Tools ──────────────────────────────────────────
  { prefix: "/tools/social", json: "assets/content/widgets/social-tools.json" },

  // ── File Tools (comparator + conversion + local share) ────
  { prefix: "/tools/file-comparator", json: "assets/content/widgets/file-tools.json" },
  { prefix: "/tools/file-conversion", json: "assets/content/widgets/file-tools.json" },
  { prefix: "/tools/local-share",     json: "assets/content/widgets/file-tools.json" },

  // ── Calculators ───────────────────────────────────────────
  { prefix: "/tools/calculators", json: "assets/content/widgets/calculators.json" },

  // ── Office Tools ──────────────────────────────────────────
  { prefix: "/tools/office-tools", json: "assets/content/widgets/office-tools.json" },

  // ── Audio & Video Studio ──────────────────────────────────
  { prefix: "/tools/audio-video-studio", json: "assets/content/widgets/audio-video-studio.json" },

  // ── Web & Network Trust ───────────────────────────────────
  { prefix: "/tools/web-trust", json: "assets/content/widgets/web-trust.json" },

  // ── Student & Exam Helper ─────────────────────────────────
  { prefix: "/tools/student-exam-helper", json: "assets/content/widgets/student-exam.json" },

  // ── Dev Tools (two route families) ───────────────────────
  { prefix: "/tools/dev-tools", json: "assets/content/widgets/dev-tools.json" },
  { prefix: "/dev-tools",       json: "assets/content/widgets/dev-tools.json" },

  // ── Hash Generator ────────────────────────────────────────
  { prefix: "/tools/hash-generator", json: "assets/content/widgets/hash-generator.json" },

  // ── AI Tools ──────────────────────────────────────────────
  { prefix: "/ai-tools", json: "assets/content/widgets/ai-tools.json" },

  // ── Communication (Private Messenger + Camera Monitor) ───
  { prefix: "/private-messenger",   json: "assets/content/widgets/communication.json" },
  { prefix: "/live-camera-monitor", json: "assets/content/widgets/communication.json" },

  // ── Static pages ──────────────────────────────────────────
  { prefix: "/terms", json: "assets/content/widgets/terms.json" },
  { prefix: "/blog",  json: "assets/content/widgets/blog.json" },

  // ── Generic /tools/* fallback ─────────────────────────────
  { prefix: "/tools", json: "assets/content/widgets/misc.json" },

  // ── Global fallback ───────────────────────────────────────
  { prefix: "/", json: "assets/content/widgets/misc.json" },
];
