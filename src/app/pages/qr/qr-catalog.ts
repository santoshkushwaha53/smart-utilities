/* =========================================================
   FILE: src/app/pages/tools/qr/qr-catalog.ts
   (FULL REPLACE)
   ========================================================= */

/**
 * All supported QR pages (slug is used in route: /tools/qr/:slug)
 * Keep this list in sync with QR_SEGMENTS (qr-segments.ts)
 */
export type QrSlug =
  // Existing
  | "wifi"
  | "contact"
  | "upi"
  | "whatsapp"
  | "location"
  | "url"
  | "text"
  | "email"
  | "phone"
  | "event"
  // Business & Marketing (enabled now / planned earlier)
  | "google-review"
  | "menu"
  | "brochure"
  | "business-website"
  // Education (new)
  | "attendance"
  | "assignment"
  | "class-notes"
  // Healthcare (new)
  | "emergency"
  | "appointment"
  | "report"
  // Advanced / Smart (new)
  | "utm"
  | "sms"
  | "app-link";

export type QrCatalogItem = {
  slug: QrSlug;
  title: string;         // H1
  seoTitle: string;      // <title>
  desc: string;          // meta description
  pill: string;          // hero pill text
  icon: string;
  short: string;         // card description
  keywords: string[];    // optional
  faq: { q: string; a: string }[];
};

export const QR_CATALOG: QrCatalogItem[] = [
  // ---------------- Existing ----------------
  {
    slug: "wifi",
    icon: "📶",
    title: "Wi-Fi QR Code Generator",
    seoTitle: "Wi-Fi QR Code Generator (India) — Scan to Connect | SmartUtilities",
    desc: "Generate Wi-Fi QR codes to connect instantly without typing password. Works for home, office, cafés and Airbnb.",
    pill: "QR Codes • Wi-Fi • Scan to Connect",
    short: "Let users join Wi-Fi instantly — perfect for cafés, offices, Airbnb.",
    keywords: ["wifi qr code generator", "scan to connect wifi", "wifi qr india"],
    faq: [
      { q: "Is Wi-Fi password stored?", a: "No. The QR is generated locally in your browser." },
      { q: "Does it work with WPA/WPA2?", a: "Yes. You can choose WPA/WEP/Open." },
    ],
  },
  {
    slug: "contact",
    icon: "👤",
    title: "Contact / Visiting Card QR (vCard)",
    seoTitle: "Visiting Card QR Code Generator — vCard QR | SmartUtilities",
    desc: "Create vCard QR codes for visiting cards. Scan to add contact instantly (name, phone, email, company).",
    pill: "QR Codes • Contact • vCard",
    short: "Make a QR for your visiting card: scan → save contact.",
    keywords: ["vcard qr", "visiting card qr code", "contact qr generator"],
    faq: [
      { q: "Why company shows as name sometimes?", a: "We include both N and FN fields so phones display your name correctly." },
      { q: "Can I include website?", a: "Yes, website URL can be included in the vCard." },
    ],
  },
  {
    slug: "upi",
    icon: "💳",
    title: "UPI Payment QR Code Generator",
    seoTitle: "UPI QR Code Generator — Scan to Pay (India) | SmartUtilities",
    desc: "Generate UPI scan-to-pay QR codes for India. Add payee name, UPI ID, optional amount and note.",
    pill: "QR Codes • UPI • Scan to Pay",
    short: "India’s #1 use case — create UPI QR for payments.",
    keywords: ["upi qr code generator", "scan to pay qr", "payment qr india"],
    faq: [
      { q: "Can I set a fixed amount?", a: "Yes, enable Advanced and add amount." },
      { q: "Does it work for all UPI apps?", a: "Most apps support standard UPI deep links." },
    ],
  },
  {
    slug: "whatsapp",
    icon: "📱",
    title: "WhatsApp Chat QR Code Generator",
    seoTitle: "WhatsApp QR Code Generator — Chat Link QR (India) | SmartUtilities",
    desc: "Create WhatsApp chat QR codes with phone number and optional prefilled message. Perfect for small businesses.",
    pill: "QR Codes • WhatsApp • Click to Chat",
    short: "Super trending in India — scan to open WhatsApp chat instantly.",
    keywords: ["whatsapp qr code generator", "wa.me qr", "whatsapp business qr"],
    faq: [
      { q: "Can I add a default message?", a: "Yes, add a message and it will prefill in WhatsApp." },
      { q: "Do I need country code?", a: "Yes. For India use +91 / 91 prefix." },
    ],
  },
  {
    slug: "location",
    icon: "📍",
    title: "Google Maps Location QR Generator",
    seoTitle: "Location QR Code Generator — Google Maps QR | SmartUtilities",
    desc: "Generate QR codes that open a place in Google Maps. Perfect for shops, weddings, events, deliveries.",
    pill: "QR Codes • Maps • Navigate Now",
    short: "Scan → open Google Maps directions. Popular for weddings & events.",
    keywords: ["location qr code", "google maps qr", "wedding location qr india"],
    faq: [{ q: "Address or GPS?", a: "You can search and pick from map; typed address also works." }],
  },
  {
    slug: "url",
    icon: "🌐",
    title: "Website / URL QR Code Generator",
    seoTitle: "URL QR Code Generator — Website QR | SmartUtilities",
    desc: "Create QR codes for websites, portfolios, YouTube, product pages and landing pages.",
    pill: "QR Codes • URL • Open Website",
    short: "Fastest QR type — open any URL instantly.",
    keywords: ["url qr code generator", "website qr"],
    faq: [{ q: "Should I include https?", a: "Yes, always use full https:// link for best compatibility." }],
  },
  {
    slug: "text",
    icon: "📝",
    title: "Text QR Code Generator",
    seoTitle: "Text QR Code Generator — Notes QR | SmartUtilities",
    desc: "Generate QR codes from any text. Great for instructions, coupons, notes, and quick sharing.",
    pill: "QR Codes • Text • Quick Notes",
    short: "Create QR for any text message, instruction or coupon.",
    keywords: ["text qr code generator"],
    faq: [{ q: "Is there a limit?", a: "Very long text may be harder to scan; keep it short for best results." }],
  },
  {
    slug: "email",
    icon: "✉️",
    title: "Email QR Code Generator",
    seoTitle: "Email QR Code Generator — Mailto QR | SmartUtilities",
    desc: "Create QR codes that open an email draft with recipient, subject and message.",
    pill: "QR Codes • Email • Draft Ready",
    short: "Scan → opens email draft with your subject/message.",
    keywords: ["email qr code", "mailto qr generator"],
    faq: [{ q: "Will it send email automatically?", a: "No. It only opens draft; user taps send." }],
  },
  {
    slug: "phone",
    icon: "📞",
    title: "Phone Call QR Code Generator",
    seoTitle: "Phone QR Code Generator — Tap to Call | SmartUtilities",
    desc: "Create QR codes that start a phone call when scanned on mobile devices.",
    pill: "QR Codes • Phone • Tap to Call",
    short: "Useful for service businesses: scan → call instantly.",
    keywords: ["phone qr code", "tel qr generator"],
    faq: [{ q: "Does it work on desktop?", a: "Desktop may show the number; mobile starts call." }],
  },
  {
    slug: "event",
    icon: "🎉",
    title: "Event / Wedding QR Generator",
    seoTitle: "Wedding QR Code Generator (India) — Location + WhatsApp | SmartUtilities",
    desc: "Generate event QR codes for weddings and functions: location link, WhatsApp group link, or event details.",
    pill: "QR Codes • Events • Weddings",
    short: "Very popular in India — add location & RSVP/WhatsApp links.",
    keywords: ["wedding qr code india", "event qr generator"],
    faq: [{ q: "What should I put in event QR?", a: "Most people put Google Maps location or WhatsApp group link." }],
  },

  // ---------------- Business & Marketing (ENABLED) ----------------
  {
    slug: "google-review",
    icon: "⭐",
    title: "Google Review QR Code Generator",
    seoTitle: "Google Review QR Code Generator — Get More Reviews | SmartUtilities",
    desc: "Create a QR that opens your Google review page. Great for restaurants, salons, services and stores.",
    pill: "QR Codes • Business • Google Reviews",
    short: "Scan → opens review page. Helps you collect reviews fast.",
    keywords: ["google review qr code", "review qr generator", "business qr"],
    faq: [
      { q: "What link should I paste?", a: "Paste your Google Business review link or Google Maps place link." },
      { q: "Does it work for any business?", a: "Yes. If the link opens in browser, QR will work." },
    ],
  },
  {
    slug: "menu",
    icon: "📋",
    title: "Menu QR Code Generator",
    seoTitle: "Menu QR Code Generator — Restaurant & Café | SmartUtilities",
    desc: "Create menu QR codes for restaurants and cafés. Scan to open your menu link instantly.",
    pill: "QR Codes • Business • Menu",
    short: "Scan → open menu. Perfect for tables & counters.",
    keywords: ["menu qr code", "restaurant qr menu", "cafe qr"],
    faq: [
      { q: "Can it link to PDF menu?", a: "Yes. Paste any PDF/Drive/website link." },
      { q: "Should I use https?", a: "Yes, always prefer full https links." },
    ],
  },
  {
    slug: "brochure",
    icon: "📄",
    title: "Brochure / PDF QR Code Generator",
    seoTitle: "Brochure QR Code Generator — PDF/Link QR | SmartUtilities",
    desc: "Generate a QR code that opens your brochure, PDF or product catalog link instantly.",
    pill: "QR Codes • Business • Brochure",
    short: "Scan → open brochure/catlog link. Great for marketing.",
    keywords: ["pdf qr code", "brochure qr generator", "catalog qr"],
    faq: [
      { q: "Will it download automatically?", a: "It depends on user browser settings. Usually it opens first." },
      { q: "Can I use Google Drive link?", a: "Yes, any public link works." },
    ],
  },
  {
    slug: "business-website",
    icon: "🏢",
    title: "Business Website QR Code Generator",
    seoTitle: "Business Website QR Code Generator — Company Link QR | SmartUtilities",
    desc: "Create QR codes for your business website, landing page, booking page, or portfolio link.",
    pill: "QR Codes • Business • Website",
    short: "Scan → open your business website instantly.",
    keywords: ["business website qr", "company qr code", "landing page qr"],
    faq: [
      { q: "Can I add UTM tracking?", a: "Yes, use the Smart UTM QR tool for campaign tracking." },
      { q: "Does it work on any phone?", a: "Yes. Any scanner that opens links will work." },
    ],
  },

  // ---------------- Education (ENABLED) ----------------
  {
    slug: "attendance",
    icon: "✅",
    title: "Attendance QR Code Generator",
    seoTitle: "Attendance QR Code Generator — Class Check-in Link | SmartUtilities",
    desc: "Create attendance QR codes that open your Google Form / Microsoft Form / LMS link for fast check-in.",
    pill: "QR Codes • Education • Attendance",
    short: "Scan → open attendance form link quickly.",
    keywords: ["attendance qr code", "class check in qr", "google form qr"],
    faq: [
      { q: "What link should I use?", a: "Paste Google Form, Microsoft Form, or LMS attendance link." },
      { q: "Does it work offline?", a: "The QR works offline, but the link needs internet to open." },
    ],
  },
  {
    slug: "assignment",
    icon: "📚",
    title: "Assignment Submit QR Generator",
    seoTitle: "Assignment QR Code Generator — Submission Link QR | SmartUtilities",
    desc: "Generate QR codes for assignment submission links (Drive folder, Classroom, LMS). Easy for students to scan.",
    pill: "QR Codes • Education • Assignment",
    short: "Scan → open submission link (Drive/Classroom/LMS).",
    keywords: ["assignment qr", "submission link qr", "classroom qr"],
    faq: [
      { q: "Can it open a Drive folder?", a: "Yes, any public Drive link works." },
      { q: "Can I change link later?", a: "Static QR can’t change. Use a short link you control if you want flexibility." },
    ],
  },
  {
    slug: "class-notes",
    icon: "🗒️",
    title: "Class Notes / Instructions QR Generator",
    seoTitle: "Class Notes QR Generator — Notes & Instructions QR | SmartUtilities",
    desc: "Create QR codes from short notes, homework instructions, or classroom rules. Scan to view instantly.",
    pill: "QR Codes • Education • Notes",
    short: "Convert short notes/instructions into a QR code.",
    keywords: ["notes qr", "instructions qr", "class notes qr"],
    faq: [
      { q: "Is my text uploaded?", a: "No. Text QR is generated locally in your browser." },
      { q: "How much text is safe?", a: "Keep it short for best scanning reliability." },
    ],
  },

  // ---------------- Healthcare (ENABLED) ----------------
  {
    slug: "emergency",
    icon: "🚑",
    title: "Emergency Call QR Code Generator",
    seoTitle: "Emergency Call QR Generator — Tap to Call | SmartUtilities",
    desc: "Create a QR code that starts an emergency phone call when scanned on mobile.",
    pill: "QR Codes • Healthcare • Emergency",
    short: "Scan → call emergency number immediately.",
    keywords: ["emergency qr", "tap to call qr", "tel qr"],
    faq: [
      { q: "Will it call automatically?", a: "No. It opens the dialer with the number; user taps call." },
      { q: "Can I use ambulance/hospital number?", a: "Yes. Any phone number works." },
    ],
  },
  {
    slug: "appointment",
    icon: "📅",
    title: "Appointment Booking QR Code Generator",
    seoTitle: "Appointment QR Generator — Booking Link QR | SmartUtilities",
    desc: "Generate QR codes for appointment booking links (clinic, hospital, telemedicine, WhatsApp booking).",
    pill: "QR Codes • Healthcare • Appointment",
    short: "Scan → open booking page link instantly.",
    keywords: ["appointment qr", "booking qr", "clinic qr"],
    faq: [
      { q: "Can it open WhatsApp booking?", a: "Yes. Paste a WhatsApp chat link or booking URL." },
      { q: "What’s best for printing?", a: "Use SVG download for posters and signage." },
    ],
  },
  {
    slug: "report",
    icon: "🧾",
    title: "Report / Result Link QR Code Generator",
    seoTitle: "Report Link QR Generator — Labs & Reports | SmartUtilities",
    desc: "Create QR codes that open a report/result link. Useful for labs, clinics, and hospitals (share link only).",
    pill: "QR Codes • Healthcare • Reports",
    short: "Scan → open report link (portal/Drive).",
    keywords: ["report qr", "lab report qr", "result link qr"],
    faq: [
      { q: "Does it store my report?", a: "No. QR only contains the link you provide." },
      { q: "Can I link to a PDF?", a: "Yes. Any public PDF link works." },
    ],
  },

  // ---------------- Advanced / Smart (ENABLED) ----------------
  {
    slug: "utm",
    icon: "📈",
    title: "Smart UTM Campaign QR Generator",
    seoTitle: "UTM QR Code Generator — Track Campaigns | SmartUtilities",
    desc: "Generate campaign QR codes with UTM parameters (source, medium, campaign). Perfect for tracking marketing QR scans in analytics.",
    pill: "QR Codes • Smart • UTM Tracking",
    short: "Build UTM tracking URL + QR for campaigns.",
    keywords: ["utm qr", "campaign qr", "track qr scans", "google analytics qr"],
    faq: [
      { q: "Does UTM help tracking?", a: "Yes. UTM tags show campaign attribution in analytics tools." },
      { q: "Will this work without backend?", a: "Yes. It’s a normal URL QR with UTM parameters added." },
    ],
  },
  {
    slug: "sms",
    icon: "💬",
    title: "SMS QR Code Generator",
    seoTitle: "SMS QR Code Generator — Pre-filled Message | SmartUtilities",
    desc: "Create QR codes that open the SMS app with a pre-filled phone number and message.",
    pill: "QR Codes • Smart • SMS",
    short: "Scan → opens SMS composer with message.",
    keywords: ["sms qr code", "smsto qr", "text message qr"],
    faq: [
      { q: "Does it send SMS automatically?", a: "No. It opens the SMS draft; user taps send." },
      { q: "Is it supported on iPhone and Android?", a: "Most devices support sms: links, but behavior may vary by phone/app." },
    ],
  },
  {
    slug: "app-link",
    icon: "📲",
    title: "App / Deep Link QR Generator",
    seoTitle: "App Link QR Generator — Deep Link / Store Link | SmartUtilities",
    desc: "Generate QR codes for app deep links or store links (Play Store / App Store). Useful for app installs or opening a specific screen.",
    pill: "QR Codes • Smart • App Link",
    short: "Scan → open app link or store page.",
    keywords: ["app qr", "deep link qr", "play store qr"],
    faq: [
      { q: "What should I paste?", a: "Paste your deep link or Play Store/App Store URL." },
      { q: "Will it open the app directly?", a: "If the phone supports the deep link and app is installed, yes; otherwise it opens in browser/store." },
    ],
  },
];
