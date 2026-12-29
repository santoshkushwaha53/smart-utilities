import { QrSlug } from "./qr-catalog";

/** What each QR type asks for, and the text that goes into the code. */
export type Field = {
  key: string;
  label: string;
  placeholder?: string;
  type?: "text" | "tel" | "email" | "url" | "datetime-local" | "textarea" | "select";
  options?: [string, string][];
  required?: boolean;
  /** tucked under "More options" */
  extra?: boolean;
};

export type Model = Record<string, string>;

const req = (key: string, label: string, placeholder = "", type: Field["type"] = "text"): Field => ({ key, label, placeholder, type, required: true });
const opt = (key: string, label: string, placeholder = "", type: Field["type"] = "text"): Field => ({ key, label, placeholder, type });
const link = (label: string, placeholder: string): Field[] => [req("url", label, placeholder, "url")];
const phone = (label: string): Field => req("phone", label, "+60 12 345 6789", "tel");

export const FIELDS: Record<QrSlug, Field[]> = {
  url: link("Website address", "example.com"),
  "business-website": link("Business website", "yourshop.com"),
  "google-review": link("Google review link", "g.page/r/your-shop/review"),
  menu: link("Menu link (web page or PDF)", "yourcafe.com/menu"),
  brochure: link("Brochure link", "yoursite.com/brochure.pdf"),
  attendance: link("Attendance form link", "forms.gle/…"),
  assignment: link("Submission link", "yourschool.edu/submit"),
  appointment: link("Booking page link", "yourclinic.com/book"),
  report: link("Report or result link", "yoursite.com/report"),
  "app-link": link("App store or app link", "play.google.com/store/apps/…"),
  wifi: [
    req("ssid", "Wi-Fi name", "MyHomeWiFi"),
    { key: "security", label: "Security", type: "select", options: [["WPA", "WPA / WPA2 / WPA3"], ["WEP", "WEP"], ["nopass", "No password"]] },
    req("password", "Password", "Wi-Fi password"),
  ],
  contact: [
    req("name", "Full name", "Your name"), phone("Phone"), opt("email", "Email", "you@example.com", "email"),
    opt("company", "Company", "Company"), opt("website", "Website", "yoursite.com", "url"),
  ],
  upi: [
    req("payName", "Payee name", "Shop or person"), req("upi", "UPI ID", "name@bank"),
    { ...opt("amount", "Amount in ₹ (leave empty to let them type it)", "99", "tel") },
    { ...opt("note", "Note", "Order 12"), extra: true },
  ],
  whatsapp: [req("phone", "WhatsApp number with country code", "+91 98765 43210", "tel"), opt("message", "Message already typed for them", "Hi, I want to know more", "textarea")],
  phone: [phone("Phone number")],
  emergency: [phone("Emergency contact number")],
  sms: [phone("Phone number"), opt("message", "Message", "Type the text", "textarea")],
  email: [req("email", "Send to", "to@example.com", "email"), opt("subject", "Subject", "Subject"), opt("message", "Message", "Message", "textarea")],
  text: [req("text", "Text", "Write anything", "textarea")],
  "class-notes": [req("text", "Notes or instructions", "Keep it short so it scans fast", "textarea")],
  location: [req("address", "Address or place name", "Petronas Twin Towers, Kuala Lumpur", "textarea")],
  event: [
    req("title", "Event name", "Birthday party"), req("start", "Starts", "", "datetime-local"), opt("end", "Ends", "", "datetime-local"),
    opt("place", "Venue", "Where is it?"), { ...opt("note", "Details", "Short message", "textarea"), extra: true },
  ],
  utm: [
    req("url", "Page address", "example.com/offer", "url"), req("source", "Source", "poster"), req("medium", "Medium", "qr"), req("campaign", "Campaign", "new_year_sale"),
    { ...opt("term", "Term", "keyword"), extra: true }, { ...opt("content", "Content", "version_a"), extra: true },
  ],
};

export const HEADLINES: Record<QrSlug, string> = {
  url: "Scan to visit", "business-website": "Visit our website", "google-review": "Loved it? Review us", menu: "Scan for our menu",
  brochure: "Scan for the brochure", attendance: "Scan to check in", assignment: "Submit your work here", appointment: "Book your slot",
  report: "Scan to view", "app-link": "Get the app", wifi: "Free Wi-Fi", contact: "Save my contact", upi: "Scan and pay",
  whatsapp: "Chat on WhatsApp", phone: "Scan to call", emergency: "In an emergency, call", sms: "Scan to text us", email: "Scan to email us",
  text: "Scan to read", "class-notes": "Class notes", location: "Find us here", event: "You're invited", utm: "Scan to see the offer",
};

/** A printed line under the headline, so people know what they are scanning. Never the Wi-Fi password. */
export function subline(slug: QrSlug, m: Model): string {
  const v = (k: string) => (m[k] ?? "").trim();
  if (slug === "wifi") return v("ssid") && `Network: ${v("ssid")}`;
  if (slug === "upi") return [v("payName"), v("upi")].filter(Boolean).join(" · ");
  if (slug === "contact") return [v("name"), v("company")].filter(Boolean).join(" · ");
  if (slug === "event") return [v("title"), v("start").replace("T", " "), v("place")].filter(Boolean).join(" · ");
  if (["phone", "emergency", "whatsapp", "sms"].includes(slug)) return v("phone");
  return "";
}

const clean = (s: string | undefined) => (s ?? "").trim();
/** keeps the leading + so international numbers dial correctly */
const dial = (s: string) => (clean(s).startsWith("+") ? "+" : "") + clean(s).replace(/\D/g, "");
const web = (s: string) => (!clean(s) ? "" : /^[a-z][a-z0-9+.-]*:/i.test(clean(s)) ? clean(s) : `https://${clean(s)}`);
const wifiEsc = (s: string) => s.replace(/([\\;,:"])/g, "\\$1");
const cardEsc = (s: string) => s.replace(/([\\;,])/g, "\\$1").replace(/\r?\n/g, "\\n");
const query = (pairs: [string, string][]) => pairs.filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
const utc = (s: Date) => s.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** First thing still wrong, in plain words. Empty when the code can be made. */
export function problem(slug: QrSlug, m: Model): string {
  for (const f of FIELDS[slug]) {
    const v = clean(m[f.key]);
    if (f.required && !v && !(f.key === "password" && m["security"] === "nopass")) return `Still needed: ${f.label}`;
    if (!v) continue;
    if (f.type === "url" && (/\s/.test(v) || !/^[a-z][a-z0-9+.-]*:|\./i.test(v))) return "That web address looks incomplete";
    if (f.type === "email" && !/^\S+@\S+\.\S+$/.test(v)) return "Check the email address";
    if (f.key === "phone" && v.replace(/\D/g, "").length < 3) return "Check the phone number";
    if (f.key === "upi" && !/^[\w.-]+@[\w.-]+$/.test(v)) return "A UPI ID looks like name@bank";
    if (f.key === "amount" && !/^\d+(\.\d{1,2})?$/.test(v)) return "Amount should be a number, like 99 or 99.50";
  }
  if (slug === "whatsapp" && /^\s*0/.test(m["phone"] ?? "")) return "Start with the country code, like +60 or +91";
  if (slug === "event" && clean(m["end"]) && m["end"] < m["start"]) return "The end is before the start";
  return "";
}

export function payload(slug: QrSlug, m: Model): string {
  const v = (k: string) => clean(m[k]);
  switch (slug) {
    case "wifi": {
      const sec = v("security") || "WPA";
      return `WIFI:T:${sec};S:${wifiEsc(v("ssid"))};${sec === "nopass" ? "" : `P:${wifiEsc(v("password"))};`};`;
    }
    case "contact": {
      const parts = v("name").split(/\s+/);
      const last = parts.length > 1 ? parts.pop()! : "";
      return [
        "BEGIN:VCARD", "VERSION:3.0", `N:${cardEsc(last)};${cardEsc(parts.join(" "))};;;`, `FN:${cardEsc(v("name"))}`,
        v("phone") && `TEL;TYPE=CELL:${dial(v("phone"))}`, v("email") && `EMAIL:${v("email")}`,
        v("company") && `ORG:${cardEsc(v("company"))}`, v("website") && `URL:${web(v("website"))}`, "END:VCARD",
      ].filter(Boolean).join("\n");
    }
    case "upi":
      return `upi://pay?${query([["pa", v("upi")], ["pn", v("payName")], ["am", v("amount")], ["tn", v("note")], ["cu", "INR"]])}`;
    case "whatsapp": {
      const q = query([["text", v("message")]]);
      return `https://wa.me/${v("phone").replace(/\D/g, "")}${q ? "?" + q : ""}`;
    }
    case "phone":
    case "emergency":
      return `tel:${dial(v("phone"))}`;
    case "sms":
      return `sms:${dial(v("phone"))}${v("message") ? `?&body=${encodeURIComponent(v("message"))}` : ""}`;
    case "email": {
      const q = query([["subject", v("subject")], ["body", v("message")]]);
      return `mailto:${v("email")}${q ? "?" + q : ""}`;
    }
    case "text":
    case "class-notes":
      return v("text");
    case "location":
      return `https://www.google.com/maps?q=${encodeURIComponent(v("address"))}`;
    case "event": {
      const start = new Date(v("start"));
      const end = v("end") ? new Date(v("end")) : new Date(start.getTime() + 3600_000);
      return [
        "BEGIN:VCALENDAR", "VERSION:2.0", "BEGIN:VEVENT", `SUMMARY:${cardEsc(v("title"))}`, `DTSTART:${utc(start)}`, `DTEND:${utc(end)}`,
        v("place") && `LOCATION:${cardEsc(v("place"))}`, v("note") && `DESCRIPTION:${cardEsc(v("note"))}`, "END:VEVENT", "END:VCALENDAR",
      ].filter(Boolean).join("\r\n");
    }
    case "utm": {
      const u = new URL(web(v("url")));
      for (const k of ["source", "medium", "campaign", "term", "content"]) if (v(k)) u.searchParams.set(`utm_${k}`, v(k));
      return u.toString();
    }
    default:
      return web(v("url"));
  }
}
