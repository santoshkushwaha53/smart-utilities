/* =========================================================
   FILE: src/app/pages/tools/qr/qr-segments.ts
   (FULL REPLACE)
   ========================================================= */

import { QrSlug, QR_CATALOG, QrCatalogItem } from "./qr-catalog";

export type QrSegmentId =
  | "basic"
  | "contact"
  | "event"
  | "location"
  | "payment"
  | "wifi"
  | "business"
  | "education"
  | "healthcare"
  | "advanced";

export type QrSegment = {
  id: QrSegmentId;
  icon: string;
  title: string;
  desc: string;
  slugs: QrSlug[];
};

export const QR_SEGMENTS: QrSegment[] = [
  {
    id: "basic",
    icon: "✨",
    title: "Basic & Most Used",
    desc: "Website, text and popular sharing QR codes.",
    slugs: ["url", "text", "email", "phone"],
  },
  {
    id: "contact",
    icon: "📇",
    title: "Contact & Personal",
    desc: "Visiting card, WhatsApp and contact QR codes.",
    slugs: ["contact", "whatsapp", "phone", "email"],
  },
  {
    id: "event",
    icon: "🎉",
    title: "Events & Wedding",
    desc: "Event invitation QR and related types.",
    slugs: ["event", "location", "whatsapp", "url"],
  },
  {
    id: "location",
    icon: "📍",
    title: "Location & Travel",
    desc: "Map/location QR for shops and events.",
    slugs: ["location", "url"],
  },
  {
    id: "payment",
    icon: "💳",
    title: "Payments",
    desc: "UPI style scan-to-pay QR codes.",
    slugs: ["upi"],
  },
  {
    id: "wifi",
    icon: "📶",
    title: "Wi-Fi & Access",
    desc: "Wi-Fi connect QR (scan to join).",
    slugs: ["wifi"],
  },

  // ✅ NOW ENABLED
  {
    id: "business",
    icon: "🏢",
    title: "Business & Marketing",
    desc: "Reviews, menu, brochures and business links.",
    slugs: ["google-review", "menu", "brochure", "business-website"],
  },
  {
    id: "education",
    icon: "🎓",
    title: "Education",
    desc: "Attendance, assignments, class notes.",
    slugs: ["attendance", "assignment", "class-notes"],
  },
  {
    id: "healthcare",
    icon: "🏥",
    title: "Healthcare",
    desc: "Reports, appointments, emergency.",
    slugs: ["emergency", "appointment", "report"],
  },
  {
    id: "advanced",
    icon: "🧠",
    title: "Advanced / Smart QR",
    desc: "UTM tracking, SMS, app/deep links.",
    slugs: ["utm", "sms", "app-link"],
  },
];

export function segmentNavItems(segId: QrSegmentId): QrCatalogItem[] {
  const seg = QR_SEGMENTS.find((s) => s.id === segId);
  if (!seg || !seg.slugs?.length) return [];
  const set = new Set(seg.slugs);
  return QR_CATALOG.filter((x) => set.has(x.slug));
}

export function inferSegmentFromSlug(slug: QrSlug): QrSegmentId {
  const found = QR_SEGMENTS.find((s) => s.slugs.includes(slug));
  return (found?.id || "basic") as QrSegmentId;
}
