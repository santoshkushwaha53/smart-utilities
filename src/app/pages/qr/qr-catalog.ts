export type QrSlug =
  | "wifi" | "contact" | "upi" | "whatsapp" | "location"
  | "url" | "text" | "email" | "phone" | "event";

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
  { slug:"location", icon:"📍", title:"Google Maps Location QR Generator",
    seoTitle:"Location QR Code Generator — Google Maps QR | SmartUtilities",
    desc:"Generate QR codes that open a place in Google Maps. Perfect for shops, weddings, events, deliveries.",
    pill:"QR Codes • Maps • Navigate Now",
    short:"Scan → open Google Maps directions. Popular for weddings & events.",
    keywords:["location qr code", "google maps qr", "wedding location qr india"],
    faq:[{q:"Address or GPS?",a:"You can use full address; GPS support can be added later."}]
  },
  { slug:"url", icon:"🌐", title:"Website / URL QR Code Generator",
    seoTitle:"URL QR Code Generator — Website QR | SmartUtilities",
    desc:"Create QR codes for websites, portfolios, YouTube, product pages and landing pages.",
    pill:"QR Codes • URL • Open Website",
    short:"Fastest QR type — open any URL instantly.",
    keywords:["url qr code generator", "website qr"],
    faq:[{q:"Should I include https?",a:"Yes, always use full https:// link for best compatibility."}]
  },
  { slug:"text", icon:"📝", title:"Text QR Code Generator",
    seoTitle:"Text QR Code Generator — Notes QR | SmartUtilities",
    desc:"Generate QR codes from any text. Great for instructions, coupons, notes, and quick sharing.",
    pill:"QR Codes • Text • Quick Notes",
    short:"Create QR for any text message, instruction or coupon.",
    keywords:["text qr code generator"],
    faq:[{q:"Is there a limit?",a:"Very long text may be harder to scan; keep it short for best results."}]
  },
  { slug:"email", icon:"✉️", title:"Email QR Code Generator",
    seoTitle:"Email QR Code Generator — Mailto QR | SmartUtilities",
    desc:"Create QR codes that open an email draft with recipient, subject and message.",
    pill:"QR Codes • Email • Draft Ready",
    short:"Scan → opens email draft with your subject/message.",
    keywords:["email qr code", "mailto qr generator"],
    faq:[{q:"Will it send email automatically?",a:"No. It only opens draft; user taps send."}]
  },
  { slug:"phone", icon:"📞", title:"Phone Call QR Code Generator",
    seoTitle:"Phone QR Code Generator — Tap to Call | SmartUtilities",
    desc:"Create QR codes that start a phone call when scanned on mobile devices.",
    pill:"QR Codes • Phone • Tap to Call",
    short:"Useful for service businesses: scan → call instantly.",
    keywords:["phone qr code", "tel qr generator"],
    faq:[{q:"Does it work on desktop?",a:"Desktop may show the number; mobile starts call."}]
  },
  { slug:"event", icon:"🎉", title:"Event / Wedding QR Generator",
    seoTitle:"Wedding QR Code Generator (India) — Location + WhatsApp | SmartUtilities",
    desc:"Generate event QR codes for weddings and functions: location link, WhatsApp group link, or event details.",
    pill:"QR Codes • Events • Weddings",
    short:"Very popular in India — add location & RSVP/WhatsApp links.",
    keywords:["wedding qr code india", "event qr generator"],
    faq:[{q:"What should I put in event QR?",a:"Most people put Google Maps location or WhatsApp group link."}]
  },
];
