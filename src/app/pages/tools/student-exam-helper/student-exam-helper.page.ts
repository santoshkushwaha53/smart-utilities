import { CommonModule } from "@angular/common";
import { Component, computed, signal } from "@angular/core";
import { RouterModule } from "@angular/router";

type StudentCategory =
  | "All"
  | "Government Jobs"
  | "Entrance Exams"
  | "University Forms"
  | "Scholarships"
  | "Certificates";

type StudentToolCard = {
  title: string;
  desc: string;
  icon: string;
  link: string;
  badge?: string;
  tone?: "saffron" | "green" | "blue" | "purple";
  categories: StudentCategory[];
};

type StudentPreset = {
  id: string;
  label: string;
  desc: string;
  photo: string;
  sign: string;
  docs: string;
};

@Component({
  standalone: true,
  selector: "app-student-exam-helper-page",
  imports: [CommonModule, RouterModule],
  templateUrl: "./student-exam-helper.page.html",
  styleUrls: ["./student-exam-helper.page.scss"],
})
export class StudentExamHelperPage {
  readonly quickActions = [
    { label: "Passport Photo", link: "/tools/image-tools/passport-photo", icon: "📷" },
    { label: "Resize Image", link: "/tools/image-tools/resize", icon: "📏" },
    { label: "Photo KB Reducer", link: "/tools/image-tools/compress", icon: "🪄" },
    { label: "Batch Image Compress", link: "/tools/image-tools/image-compressor", icon: "🖼️" },
    { label: "Crop Photo", link: "/tools/image-tools/crop", icon: "✂️" },
    { label: "Image Convert", link: "/tools/image-tools/convert", icon: "🧰" },
    { label: "Compress PDF", link: "/tools/pdf/compress", icon: "📄" },
    { label: "Merge PDF", link: "/tools/pdf/merge", icon: "🧩" },
    { label: "Images to PDF", link: "/tools/pdf/from-images", icon: "🖼️" },
    { label: "Split PDF", link: "/tools/pdf/split", icon: "📚" },
    { label: "Rotate PDF", link: "/tools/pdf/rotate", icon: "🔄" },
    { label: "PDF OCR", link: "/tools/pdf/ocr", icon: "🔎" },
  ];

  readonly categories: readonly StudentCategory[] = [
    "All",
    "Government Jobs",
    "Entrance Exams",
    "University Forms",
    "Scholarships",
    "Certificates",
  ];

  readonly selectedCategory = signal<StudentCategory>("All");

  readonly presets: StudentPreset[] = [
    {
      id: "gov-jobs",
      label: "Government Jobs",
      desc: "Useful for SSC, Railway, Police, Army, Banking, PSC and other recruitment portals.",
      photo: "Passport photo in JPG/JPEG with correct dimensions and KB size.",
      sign: "Signature in dark ink, clean background, proper crop, required KB limit.",
      docs: "ID proof, certificate, caste/income/EWS, marksheets, and merged PDFs.",
    },
    {
      id: "entrance",
      label: "Entrance Exams",
      desc: "Useful for NEET, JEE, CUET, teaching exams, eligibility tests, and entrance forms.",
      photo: "Recent clear photo with proper face alignment and upload-ready format.",
      sign: "Neat signature image with proper width/height and reduced file size.",
      docs: "Admit card, hall ticket, declaration forms, mark sheets and combined documents.",
    },
    {
      id: "university",
      label: "University Forms",
      desc: "Useful for admissions, transfers, college registrations, hostel and academic submissions.",
      photo: "Student profile photo or passport-size photo in accepted format.",
      sign: "Digital signature or scanned handwritten signature with proper crop.",
      docs: "Mark sheets, transfer certificate, ID card scan, domicile and other attachments.",
    },
    {
      id: "scholarship",
      label: "Scholarships",
      desc: "Useful for scholarship, reimbursement, grant, fellowship, and education support forms.",
      photo: "Student photo optimized for portal size and dimensions.",
      sign: "Signature with clean background and exact upload KB range.",
      docs: "Income certificate, bank proof, caste certificate, academic proof and merged PDFs.",
    },
  ];

  readonly tools: StudentToolCard[] = [
    {
      title: "Passport Photo Resize",
      desc: "Resize student passport photos for exam, admission, and job application forms.",
      icon: "📷",
      link: "/tools/image-tools/passport-photo",
      badge: "Most Used",
      tone: "saffron",
      categories: ["All", "Government Jobs", "Entrance Exams", "University Forms", "Scholarships"],
    },
    {
      title: "Resize Image / Signature",
      desc: "Resize image dimensions for student photos, signature files, and portal upload needs.",
      icon: "📏",
      link: "/tools/image-tools/resize",
      badge: "Exam Ready",
      tone: "green",
      categories: ["All", "Government Jobs", "Entrance Exams", "University Forms", "Scholarships"],
    },
    {
      title: "Photo KB Reducer",
      desc: "Reduce image size to meet strict upload limits like 20KB, 50KB, 100KB, or custom limits.",
      icon: "🪄",
      link: "/tools/image-tools/compress",
      badge: "Fast Fix",
      tone: "blue",
      categories: ["All", "Government Jobs", "Entrance Exams", "University Forms", "Scholarships"],
    },
    {
      title: "Batch Image Compressor",
      desc: "Compress multiple student photos in one go for repeated exam and admission uploads.",
      icon: "🖼️",
      link: "/tools/image-tools/image-compressor",
      badge: "Bulk Use",
      tone: "purple",
      categories: ["All", "Government Jobs", "Entrance Exams", "University Forms", "Scholarships"],
    },
    {
      title: "Crop & Clean Photo",
      desc: "Trim unwanted background and center the face or signature for form portals.",
      icon: "✂️",
      link: "/tools/image-tools/crop",
      badge: "Quick Fix",
      tone: "saffron",
      categories: ["All", "Government Jobs", "Entrance Exams", "University Forms", "Scholarships"],
    },
    {
      title: "JPG / PNG Converter",
      desc: "Switch image format when a portal accepts only JPG, JPEG, or PNG files.",
      icon: "🧰",
      link: "/tools/image-tools/convert",
      badge: "Format Fix",
      tone: "purple",
      categories: ["All", "Government Jobs", "Entrance Exams", "University Forms", "Scholarships", "Certificates"],
    },
    {
      title: "Compress PDF",
      desc: "Compress marksheets, certificates, ID proofs, and application PDFs for upload.",
      icon: "📄",
      link: "/tools/pdf/compress",
      badge: "Upload Safe",
      tone: "purple",
      categories: ["All", "Government Jobs", "Entrance Exams", "University Forms", "Scholarships", "Certificates"],
    },
    {
      title: "Merge Documents",
      desc: "Combine multiple PDFs into a single document for smooth application submission.",
      icon: "🧩",
      link: "/tools/pdf/merge",
      badge: "Popular",
      tone: "blue",
      categories: ["All", "Government Jobs", "University Forms", "Scholarships", "Certificates"],
    },
    {
      title: "Images to PDF",
      desc: "Convert scanned certificates, forms, or photo documents into a clean PDF file.",
      icon: "🖼️",
      link: "/tools/pdf/from-images",
      badge: "Student Use",
      tone: "green",
      categories: ["All", "Entrance Exams", "University Forms", "Scholarships", "Certificates"],
    },
    {
      title: "PDF Split",
      desc: "Extract only the required pages from a large PDF before submitting documents.",
      icon: "📚",
      link: "/tools/pdf/split",
      badge: "Useful",
      tone: "blue",
      categories: ["All", "Government Jobs", "University Forms", "Certificates"],
    },
    {
      title: "Reorder PDF Pages",
      desc: "Arrange document pages in the correct order before upload.",
      icon: "📑",
      link: "/tools/pdf/reorder",
      badge: "Arrange",
      tone: "green",
      categories: ["All", "University Forms", "Scholarships", "Certificates"],
    },
    {
      title: "Delete PDF Pages",
      desc: "Remove extra pages from scanned documents before form submission.",
      icon: "🗑️",
      link: "/tools/pdf/delete-pages",
      badge: "Clean Up",
      tone: "saffron",
      categories: ["All", "University Forms", "Certificates"],
    },
    {
      title: "PDF to Images",
      desc: "Convert document pages into images when a portal accepts image uploads only.",
      icon: "🪟",
      link: "/tools/pdf/to-images",
      badge: "Flexible",
      tone: "green",
      categories: ["All", "Certificates"],
    },
    {
      title: "Rotate PDF Pages",
      desc: "Fix wrongly oriented scanned certificates, forms, or mark sheet pages.",
      icon: "🔄",
      link: "/tools/pdf/rotate",
      badge: "Handy",
      tone: "saffron",
      categories: ["All", "University Forms", "Certificates"],
    },
    {
      title: "PDF OCR",
      desc: "Extract text from scanned PDF pages when you need readable or editable content.",
      icon: "🔎",
      link: "/tools/pdf/ocr",
      badge: "Readable",
      tone: "blue",
      categories: ["All", "University Forms", "Scholarships", "Certificates"],
    },
    {
      title: "PDF to Word",
      desc: "Convert PDF forms or documents into editable Word files.",
      icon: "📝",
      link: "/tools/pdf/pdf-to-word",
      badge: "Editable",
      tone: "purple",
      categories: ["All", "University Forms", "Certificates"],
    },
    {
      title: "Word to PDF",
      desc: "Convert DOCX files into PDF before uploading to a portal.",
      icon: "📘",
      link: "/tools/pdf/word-to-pdf",
      badge: "Useful",
      tone: "green",
      categories: ["All", "Government Jobs", "University Forms", "Scholarships"],
    },
    {
      title: "Protect PDF",
      desc: "Add password protection to sensitive student or certificate PDFs.",
      icon: "🔐",
      link: "/tools/pdf/protect",
      badge: "Secure",
      tone: "purple",
      categories: ["All", "Certificates"],
    },
    {
      title: "Unlock PDF",
      desc: "Remove restrictions from your own PDF before editing or submitting it.",
      icon: "🔓",
      link: "/tools/pdf/unlock",
      badge: "Access",
      tone: "blue",
      categories: ["All", "Certificates"],
    },
  ];

  readonly commonProblems = [
    "Photo file size is too large",
    "Signature upload is rejected",
    "PDF exceeds maximum upload limit",
    "Image dimensions are invalid",
    "Wrong file format selected",
    "Need one combined PDF",
    "Scanned document looks rotated",
    "Photo background is messy",
    "Certificate PDF contains extra pages",
    "Portal accepts only JPG or PDF",
    "Marksheet scan is not clear enough",
    "Need a quick way to prepare all files",
  ];

  readonly useCases = [
    {
      title: "Exam Form Upload",
      desc: "Prepare passport photo, signature, declaration page, and PDF attachments before submission.",
      icon: "📝",
    },
    {
      title: "Admission & College Registration",
      desc: "Resize student profile photos, compress certificates, and merge required documents.",
      icon: "🎓",
    },
    {
      title: "Scholarship Submission",
      desc: "Optimize bank proof, income certificate, marksheets, and ID proof uploads.",
      icon: "🏅",
    },
    {
      title: "Recruitment & Govt Applications",
      desc: "Get job application files ready for SSC, Railway, Banking, Police, Army, and PSC portals.",
      icon: "✅",
    },
  ];

  readonly steps = [
    {
      no: "01",
      title: "Choose the required fix",
      desc: "Start with photo resize, signature resize, PDF compress, merge, convert, or crop tools.",
    },
    {
      no: "02",
      title: "Upload your file locally",
      desc: "Select the student photo, signature, marksheet, certificate, or scanned document you want to fix.",
    },
    {
      no: "03",
      title: "Preview and adjust",
      desc: "Check dimensions, KB size, page order, crop area, and output format before finalizing.",
    },
    {
      no: "04",
      title: "Download ready-to-upload file",
      desc: "Save the final version and use it directly in exam, admission, scholarship, or job application forms.",
    },
  ];

  readonly faqs = [
    {
      q: "Who can use this page?",
      a: "School students, college students, job seekers, scholarship applicants, and competitive exam aspirants across India can use it.",
    },
    {
      q: "What types of files can students fix here?",
      a: "Photos, signatures, scanned certificates, mark sheets, ID proofs, declaration pages, and PDF documents.",
    },
    {
      q: "What are the most common student upload issues?",
      a: "Wrong file size, wrong dimensions, unsupported file type, oversized PDF, unclear scan, or needing multiple files in one PDF.",
    },
    {
      q: "Is it useful for Indian exam forms?",
      a: "Yes. It is designed around common issues faced while filling exam, admission, scholarship, and recruitment forms in India.",
    },
  ];

  readonly filteredTools = computed(() => {
    const category = this.selectedCategory();
    if (category === "All") return this.tools;
    return this.tools.filter((tool) => tool.categories.includes(category));
  });

  setCategory(category: StudentCategory): void {
    this.selectedCategory.set(category);
  }

  trackByTitle(_: number, item: StudentToolCard): string {
    return item.title;
  }

  trackByQuickLabel(_: number, item: { label: string }): string {
    return item.label;
  }

  trackByText(_: number, item: string): string {
    return item;
  }

  trackByPreset(_: number, item: StudentPreset): string {
    return item.id;
  }
  readonly portalChips = [
  "Passport photo resize",
  "Signature size fix",
  "20KB / 50KB photo limit",
  "PDF under upload limit",
  "Marksheet merge",
  "Certificate scan cleanup",
];
}