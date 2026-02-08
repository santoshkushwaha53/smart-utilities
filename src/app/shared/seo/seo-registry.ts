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
  "/": {
    title: "SmartUtilitiesAI — Privacy-first online tools",
    description:
      "Compress, convert, QR tools, metadata helpers, and developer utilities — all running locally in your browser.",
    canonicalPath: "/",
    ogType: "website",
    ogImage: "https://smartutilitiesai.com/assets/og/default.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
  },

  "/tools": {
    title: "All Tools — SmartUtilitiesAI",
    description:
      "Explore all SmartUtilitiesAI tools: image compression, converters, PDF tools, QR generators, and developer helpers — privacy-first and runs locally.",
    canonicalPath: "/tools",
    ogType: "website",
    ogImage: "https://smartutilitiesai.com/assets/og/tools.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
  },

  // ✅ QR hub
  "/tools/qr": {
    title: "QR Code Generator Hub — SmartUtilitiesAI",
    description:
      "Create QR codes for UPI, Wi-Fi, WhatsApp, contact, location, URL, text, email, phone, and events. Runs locally in your browser.",
    canonicalPath: "/tools/qr",
    ogType: "website",
    ogImage: "https://smartutilitiesai.com/assets/og/qr.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
  },

  // ✅ Popular QR pages
  "/tools/qr/upi": {
    title: "UPI QR Code Generator (India) — SmartUtilitiesAI",
    description:
      "Generate UPI payment QR codes locally. Supports popular UPI providers. Download PNG/SVG and share instantly.",
    canonicalPath: "/tools/qr/upi",
    ogType: "website",
    ogImage: "https://smartutilitiesai.com/assets/og/qr-upi.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
  },

  "/tools/qr/wifi": {
    title: "Wi-Fi QR Code Generator — SmartUtilitiesAI",
    description:
      "Create Wi-Fi QR codes (SSID + password) locally and let people connect instantly. Download and share — no uploads.",
    canonicalPath: "/tools/qr/wifi",
    ogType: "website",
    ogImage: "https://smartutilitiesai.com/assets/og/qr-wifi.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
  },

  "/tools/qr/whatsapp": {
    title: "WhatsApp QR Code Generator — SmartUtilitiesAI",
    description:
      "Create WhatsApp QR codes for chat links and messages. Runs locally with instant PNG/SVG downloads.",
    canonicalPath: "/tools/qr/whatsapp",
    ogType: "website",
    ogImage: "https://smartutilitiesai.com/assets/og/qr-whatsapp.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
  },

  "/tools/qr/contact": {
    title: "Contact (vCard) QR Code Generator — SmartUtilitiesAI",
    description:
      "Create a vCard QR code (name, phone, email, address) locally. Easy sharing and instant save to contacts.",
    canonicalPath: "/tools/qr/contact",
    ogType: "website",
    ogImage: "https://smartutilitiesai.com/assets/og/qr-contact.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
  },

  "/tools/qr/location": {
    title: "Location QR Code Generator — SmartUtilitiesAI",
    description:
      "Create a location QR code for Google Maps. Perfect for shops, events, deliveries — runs locally, no uploads.",
    canonicalPath: "/tools/qr/location",
    ogType: "website",
    ogImage: "https://smartutilitiesai.com/assets/og/qr-location.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
  },

  "/tools/qr/url": {
    title: "URL QR Code Generator — SmartUtilitiesAI",
    description:
      "Create a QR code for any link. Customize styling and download PNG/SVG — 100% local processing.",
    canonicalPath: "/tools/qr/url",
    ogType: "website",
    ogImage: "https://smartutilitiesai.com/assets/og/qr-url.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
  },

  // ✅ Pages you mentioned
  "/about": {
    title: "About — SmartUtilitiesAI",
    description:
      "SmartUtilitiesAI is a privacy-first online utility platform — image, PDF, QR and developer tools that run locally in your browser.",
    canonicalPath: "/about",
    ogType: "website",
    ogImage: "https://smartutilitiesai.com/assets/og/about.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
  },

  "/privacy-policy": {
    title: "Privacy Policy — SmartUtilitiesAI",
    description:
      "Privacy-first: files are processed locally in your browser. No uploads. No storage of your personal files.",
    canonicalPath: "/privacy-policy",
    ogType: "website",
    ogImage: "https://smartutilitiesai.com/assets/og/privacy.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
  },

  "/learn-more": {
    title: "Learn More — SmartUtilitiesAI",
    description:
      "Learn how SmartUtilitiesAI works, why it’s privacy-first, and explore tips to get the best results from each tool.",
    canonicalPath: "/learn-more",
    ogType: "website",
    ogImage: "https://smartutilitiesai.com/assets/og/learn-more.png",
    ogImageWidth: 1200,
    ogImageHeight: 630,
    twitterCard: "summary_large_image",
    ogSiteName: "SmartUtilitiesAI",
  },
};
