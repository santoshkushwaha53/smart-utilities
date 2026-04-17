// ============================================================
// FILE: src/app/pages/student-tools/student-tools.data.ts
// Shared data / types for the Student Success Toolkit
// ============================================================

export type ToolTone = "blue" | "purple" | "green" | "orange" | "pink" | "cyan";

export interface StudentTool {
  icon: string;
  title: string;
  desc: string;
  route: string;
  badge?: string;
  tone: ToolTone;
  featured?: boolean;
}

export interface StudentSection {
  id: string;
  icon: string;
  title: string;
  desc: string;
  route: string;
  tone: ToolTone;
  toolCount: number;
}

// ── Section meta ─────────────────────────────────────────────
export const STUDENT_SECTIONS: StudentSection[] = [
  {
    id: "exam-prep",
    icon: "📚",
    title: "Exam Prep",
    desc: "Clean notes, merge chapters, scan & OCR handwritten content",
    route: "/student-tools/exam-prep",
    tone: "purple",
    toolCount: 8,
  },
  {
    id: "assignments",
    icon: "✏️",
    title: "Assignments",
    desc: "Format, convert, compress, and submit polished assignments",
    route: "/student-tools/assignments",
    tone: "blue",
    toolCount: 8,
  },
  {
    id: "applications",
    icon: "🎓",
    title: "Applications",
    desc: "Prepare university, scholarship, and job application documents",
    route: "/student-tools/applications",
    tone: "green",
    toolCount: 8,
  },
  {
    id: "quick-submit",
    icon: "⚡",
    title: "Quick Submit",
    desc: "Compress, merge, rename, and ready documents for portals in seconds",
    route: "/student-tools/quick-submit",
    tone: "orange",
    toolCount: 8,
  },
  {
    id: "calculators",
    icon: "🧮",
    title: "Student Calculators",
    desc: "GPA, attendance, study hours, and budget — track your academic life",
    route: "/student-tools/calculators",
    tone: "cyan",
    toolCount: 4,
  },
];

// ── Most useful (featured strip) ─────────────────────────────
export const MOST_USEFUL: StudentTool[] = [
  { icon: "🗜️", title: "Compress PDF", desc: "Under portal size limits", route: "/tools/pdf/compress", tone: "green", badge: "#1 Used" },
  { icon: "📎", title: "Merge PDFs", desc: "Combine all docs in one click", route: "/tools/pdf/merge", tone: "purple", badge: "Popular" },
  { icon: "📷", title: "Image → PDF", desc: "Scan notes → ready PDF", route: "/tools/pdf/from-images", tone: "blue", badge: "Fast" },
  { icon: "🪪", title: "Passport Photo", desc: "Resize for forms & portals", route: "/tools/image-tools/passport-photo", tone: "orange", badge: "Quick" },
  { icon: "📝", title: "PDF → Word", desc: "Edit any PDF document", route: "/tools/pdf/pdf-to-word", tone: "cyan" },
  { icon: "🎯", title: "GPA Calculator", desc: "Calculate your GPA instantly", route: "/student-tools/calculators", tone: "pink" },
];

// ── Exam Prep tools ───────────────────────────────────────────
export const EXAM_PREP_TOOLS: StudentTool[] = [
  { icon: "📷", title: "Scan Notes → PDF", desc: "Convert handwritten notes into a clean searchable PDF", route: "/tools/pdf/scan-to-pdf", tone: "purple", badge: "Most Used", featured: true },
  { icon: "📎", title: "Merge Chapter PDFs", desc: "Combine multiple chapter PDFs into one revision file", route: "/tools/pdf/merge", tone: "blue", featured: true },
  { icon: "🔍", title: "PDF OCR — Extract Text", desc: "Pull text out of scanned notes for easy searching", route: "/tools/pdf/ocr", tone: "green" },
  { icon: "✂️", title: "Split by Chapter", desc: "Break study material into focused chapter files", route: "/tools/pdf/split", tone: "orange" },
  { icon: "🖼️", title: "Images → PDF Notes", desc: "Bundle screenshot or photo notes into one PDF", route: "/tools/pdf/from-images", tone: "cyan" },
  { icon: "🗜️", title: "Compress Notes PDF", desc: "Reduce size before sharing on WhatsApp or Drive", route: "/tools/pdf/compress", tone: "pink" },
  { icon: "📄", title: "PDF → Images", desc: "Convert slides or notes into images for revision", route: "/tools/pdf/to-images", tone: "purple" },
  { icon: "🔗", title: "QR Study Link", desc: "Generate a QR code for any study resource URL", route: "/tools/qr/url", tone: "blue" },
];

// ── Assignment tools ──────────────────────────────────────────
export const ASSIGNMENT_TOOLS: StudentTool[] = [
  { icon: "📝", title: "PDF → Word", desc: "Edit any teacher-shared PDF assignment easily", route: "/tools/pdf/pdf-to-word", tone: "blue", badge: "Top Pick", featured: true },
  { icon: "📄", title: "Word → PDF", desc: "Submit polished final assignment as PDF", route: "/tools/pdf/word-to-pdf", tone: "purple", featured: true },
  { icon: "🖼️", title: "Compress Images", desc: "Shrink images before embedding in assignment", route: "/tools/image-tools/compress", tone: "green" },
  { icon: "📐", title: "Resize Images", desc: "Fit exact dimensions required by portals", route: "/tools/image-tools/resize", tone: "orange" },
  { icon: "📎", title: "Merge All Pages", desc: "Combine answer sheets into one PDF", route: "/tools/pdf/merge", tone: "cyan" },
  { icon: "🔢", title: "Add Page Numbers", desc: "Number assignment pages professionally", route: "/tools/pdf/page-numbers", tone: "pink" },
  { icon: "💧", title: "Add Name Watermark", desc: "Stamp your name on every page", route: "/tools/pdf/watermark", tone: "purple" },
  { icon: "🔄", title: "Convert Image Format", desc: "JPG ↔ PNG ↔ WebP for any portal", route: "/tools/image-tools/convert", tone: "blue" },
];

// ── Applications tools ────────────────────────────────────────
export const APPLICATION_TOOLS: StudentTool[] = [
  { icon: "🗜️", title: "Compress PDF", desc: "Under 2MB / 5MB submission limits", route: "/tools/pdf/compress", tone: "green", badge: "Essential", featured: true },
  { icon: "📎", title: "Merge Documents", desc: "Bundle all certificates in one PDF", route: "/tools/pdf/merge", tone: "purple", featured: true },
  { icon: "🪪", title: "Passport Photo Resize", desc: "Exact size for visa, admit card, and forms", route: "/tools/image-tools/passport-photo", tone: "orange" },
  { icon: "🎭", title: "Remove Background", desc: "Clean white background for profile photos", route: "/tools/image-tools/remove-background/basic", tone: "cyan" },
  { icon: "📷", title: "Scan → PDF", desc: "Digitise marksheets and certificates", route: "/tools/pdf/scan-to-pdf", tone: "blue" },
  { icon: "📄", title: "Word SOP → PDF", desc: "Submit Statement of Purpose as PDF", route: "/tools/pdf/word-to-pdf", tone: "pink" },
  { icon: "✂️", title: "Extract Certificate Pages", desc: "Pull specific pages from larger PDFs", route: "/tools/pdf/split", tone: "purple" },
  { icon: "🔒", title: "Password Protect PDF", desc: "Secure personal documents before sending", route: "/tools/pdf/protect", tone: "green" },
];

// ── Quick Submit tools ────────────────────────────────────────
export const QUICK_SUBMIT_TOOLS: StudentTool[] = [
  { icon: "🗜️", title: "Compress PDF Fast", desc: "Fit under any portal file size limit instantly", route: "/tools/pdf/compress", tone: "orange", badge: "Fastest", featured: true },
  { icon: "📎", title: "Merge Required Files", desc: "Combine all docs into one upload", route: "/tools/pdf/merge", tone: "purple", featured: true },
  { icon: "📷", title: "Image → PDF", desc: "Phone photos → ready-to-submit PDF", route: "/tools/pdf/from-images", tone: "blue" },
  { icon: "🖼️", title: "Compress Image", desc: "Reduce image size for upload portals", route: "/tools/image-tools/compress", tone: "green" },
  { icon: "📐", title: "Resize to Spec", desc: "Match exact pixel or KB requirements", route: "/tools/image-tools/resize", tone: "cyan" },
  { icon: "📷", title: "Scan to PDF", desc: "Clean scan of handwritten documents", route: "/tools/pdf/scan-to-pdf", tone: "pink" },
  { icon: "🔄", title: "Convert Image Format", desc: "Quick format change — JPG / PNG / WebP", route: "/tools/image-tools/convert", tone: "purple" },
  { icon: "🪪", title: "Resize Passport Photo", desc: "Correct size for any form or portal", route: "/tools/image-tools/passport-photo", tone: "orange" },
];

// ── FAQ data ──────────────────────────────────────────────────
export interface FAQ { q: string; a: string; }

export const HUB_FAQS: FAQ[] = [
  { q: "Is this toolkit free to use?", a: "Yes — all tools are 100% free, browser-based, and require no account or signup." },
  { q: "Are my documents uploaded to any server?", a: "No. All processing happens locally in your browser. Your files never leave your device." },
  { q: "Can I use these tools on mobile?", a: "Absolutely. The toolkit is fully mobile-responsive and works on any modern smartphone or tablet." },
  { q: "Which tool should I use first?", a: "Start with Compress PDF or Merge PDFs — these are the most commonly needed tools for student portals." },
  { q: "Does the GPA calculator support different grading systems?", a: "Yes — you can enter any grade scale (4.0, 10.0, percentage) and it will compute your GPA accordingly." },
];

export const EXAM_FAQS: FAQ[] = [
  { q: "How do I convert my handwritten notes to PDF?", a: "Use Scan Notes → PDF. Take a photo of your notes, upload, and download a clean PDF instantly." },
  { q: "Can I merge multiple chapter PDFs into one file?", a: "Yes — use Merge Chapter PDFs. Drag and drop all chapters and combine them in one click." },
  { q: "How does PDF OCR help for exam prep?", a: "OCR extracts searchable text from scanned PDFs so you can Ctrl+F through all your notes." },
];

export const ASSIGNMENTS_FAQS: FAQ[] = [
  { q: "How do I convert a PDF assignment to Word for editing?", a: "Use PDF → Word. Upload your PDF and get an editable .docx file in seconds." },
  { q: "My portal only accepts files under 5MB — what do I use?", a: "Use Compress PDF or Compress Images to reduce file size without quality loss." },
  { q: "Can I add my name on every page automatically?", a: "Yes — use Add Name Watermark to stamp your name across every page of the document." },
];
