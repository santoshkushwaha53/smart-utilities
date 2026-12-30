export type HeaderToolNode = {
  id: string;
  title: string;
  desc: string;
  path: string;
  icon: string;
  category?: string;
  accent?: string;
  popular?: boolean;
  children?: HeaderToolNode[];
};

export const HEADER_TOOLS_CONFIG: HeaderToolNode[] = [
  {
    id: "pdf-tools",
    title: "PDF Tools",
    desc: "Merge, split, rotate, watermark, protect and convert PDFs locally in your browser.",
    path: "/tools/pdf",
    icon: "📄",
    category: "PDF",
    accent: "orange",
    popular: true,
    children: [
      { id: "pdf-to-images", title: "PDF to Images", desc: "Convert PDF pages to image files locally.", path: "/tools/pdf/to-images", icon: "🖼️" },
      { id: "images-to-pdf", title: "Images to PDF", desc: "Convert images into a PDF locally.", path: "/tools/pdf/from-images", icon: "📷" },
      { id: "merge-pdf", title: "Merge PDF", desc: "Combine multiple PDF files into one.", path: "/tools/pdf/merge", icon: "🧩" },
      { id: "split-pdf", title: "Split PDF", desc: "Split PDF pages into separate files.", path: "/tools/pdf/split", icon: "✂️" },
      { id: "delete-pdf-pages", title: "Delete PDF Pages", desc: "Remove unwanted pages from a PDF.", path: "/tools/pdf/delete-pages", icon: "🗑️" },
      { id: "rotate-pdf", title: "Rotate PDF", desc: "Rotate PDF pages and export locally.", path: "/tools/pdf/rotate", icon: "🔄" },
      { id: "highlight-pdf", title: "Highlight PDF", desc: "Highlight PDF content locally.", path: "/tools/pdf/highlight", icon: "🖍️" },
      { id: "unlock-pdf", title: "Unlock PDF", desc: "Remove PDF restrictions locally.", path: "/tools/pdf/unlock", icon: "🔓" },
      { id: "protect-pdf", title: "Protect PDF", desc: "Add password protection to PDF files.", path: "/tools/pdf/protect", icon: "🔒" },
      { id: "compress-pdf", title: "Compress PDF", desc: "Reduce PDF size locally in your browser.", path: "/tools/pdf/compress", icon: "🗜️" },
      { id: "watermark-pdf", title: "Watermark PDF", desc: "Add text or image watermark to PDF files.", path: "/tools/pdf/watermark", icon: "💧" },
      { id: "excel-to-pdf", title: "Excel to PDF", desc: "Convert Excel spreadsheets to PDF locally in your browser.", path: "/tools/pdf/excel-to-pdf", icon: "📊" },
      { id: "scan-to-pdf", title: "Scan to PDF", desc: "Use your camera or upload images to create a scanned PDF.", path: "/tools/pdf/scan-to-pdf", icon: "📸" },
      { id: "pdf-page-numbers", title: "Add Page Numbers", desc: "Stamp page numbers onto every PDF page locally.", path: "/tools/pdf/page-numbers", icon: "🔢" },
      { id: "repair-pdf", title: "Repair PDF", desc: "Attempt to fix and recover corrupted or broken PDF files.", path: "/tools/pdf/repair", icon: "🔧" },
      { id: "compare-pdf", title: "Compare PDF", desc: "Visually compare two PDF files page by page.", path: "/tools/pdf/compare", icon: "🔍" },
      { id: "crop-pdf", title: "Crop PDF", desc: "Draw a crop box on your PDF and apply it to every page.", path: "/tools/pdf/crop", icon: "✂️" },
      { id: "reorganize-pdf", title: "Reorganize PDF", desc: "Drag and drop to reorder, rotate, or delete PDF pages.", path: "/tools/pdf/reorganize", icon: "🗂️" },
      { id: "redact-pdf", title: "Redact PDF", desc: "Permanently black out sensitive text and regions in a PDF.", path: "/tools/pdf/redact", icon: "🖊️" }
    ]
  },

  {
    id: "image-tools",
    title: "Image Tools",
    desc: "Crop, compress, resize, convert and enhance images locally.",
    path: "/tools/image-tools",
    icon: "🖼️",
    category: "Image",
    accent: "purple",
    popular: true,
    children: [
      { id: "crop-image", title: "Crop Image", desc: "Crop images with precise control.", path: "/tools/image-tools/crop", icon: "✂️" },
      { id: "image-compressor", title: "Image Compressor", desc: "Compress images for web and sharing.", path: "/tools/image-tools/image-compressor", icon: "🗜️" },
      { id: "resize-image-custom", title: "Resize Image", desc: "Resize images with custom dimensions.", path: "/tools/image-tools/resize-image/custom", icon: "📏" },
      { id: "remove-background", title: "Remove Background", desc: "Remove image backgrounds locally.", path: "/tools/image-tools/remove-background/remove-bg", icon: "🪄" },
      { id: "jpg-to-png", title: "JPG to PNG", desc: "Convert JPG images to PNG.", path: "/tools/image-tools/jpg-to-png", icon: "🖼️" },
      { id: "png-to-jpg", title: "PNG to JPG", desc: "Convert PNG images to JPG.", path: "/tools/image-tools/png-to-jpg", icon: "🖼️" },
      { id: "to-webp", title: "Convert to WebP", desc: "Convert images to WebP format.", path: "/tools/image-tools/to-webp", icon: "🌐" },
      { id: "to-gif", title: "Convert to GIF", desc: "Convert images to GIF format.", path: "/tools/image-tools/to-gif", icon: "🎞️" },
      { id: "webp-to-png", title: "WebP to PNG", desc: "Convert WebP images to PNG.", path: "/tools/image-tools/webp-to-png", icon: "🔄" },
      { id: "webp-to-jpg", title: "WebP to JPG", desc: "Convert WebP images to JPG.", path: "/tools/image-tools/webp-to-jpg", icon: "🔄" },
      { id: "svg-to-png", title: "SVG to PNG", desc: "Convert SVG graphics to PNG.", path: "/tools/image-tools/svg-to-png", icon: "🧩" },
      { id: "png-to-webp", title: "PNG to WebP", desc: "Convert PNG images to WebP.", path: "/tools/image-tools/png-to-webp", icon: "🔄" },
      { id: "heic-to-jpg", title: "HEIC to JPG", desc: "Convert HEIC images to JPG.", path: "/tools/image-tools/heic-to-jpg", icon: "📱" },
      { id: "sharpen-image", title: "Sharpen Image", desc: "Enhance sharpness and clarity.", path: "/tools/image-tools/sharpen-image", icon: "✨" },
      { id: "grayscale-image", title: "Grayscale Image", desc: "Convert images to grayscale.", path: "/tools/image-tools/grayscale", icon: "⚫" },
      { id: "passport-photo", title: "Passport Photo", desc: "Create passport and ID photos locally.", path: "/tools/image-tools/passport-photo", icon: "🪪" },
      { id: "raw-processor", title: "RAW Processor", desc: "Process and convert RAW photo files.", path: "/tools/image-tools/raw-processor", icon: "📷" },
      { id: "batch-convert-images", title: "Batch Convert Images", desc: "Convert multiple images in one go.", path: "/tools/image-tools/batch-convert", icon: "📦" }
    ]
  },

  {
    id: "qr-tools",
    title: "QR Tools",
    desc: "Generate QR codes for Wi-Fi, contact, links, payments and more.",
    path: "/tools/qr",
    icon: "🔳",
    category: "QR",
    accent: "cyan",
    popular: true,
    children: [
      { id: "qr-wifi", title: "Wi-Fi QR", desc: "Create QR codes for Wi-Fi access.", path: "/tools/qr/wifi", icon: "📶" },
      { id: "qr-contact", title: "Contact QR", desc: "Create QR codes for contact details.", path: "/tools/qr/contact", icon: "👤" },
      { id: "qr-whatsapp", title: "WhatsApp QR", desc: "Create QR codes for WhatsApp chat links.", path: "/tools/qr/whatsapp", icon: "💬" },
      { id: "qr-email", title: "Email QR", desc: "Create QR codes for email details.", path: "/tools/qr/email", icon: "✉️" },
      { id: "qr-phone", title: "Phone QR", desc: "Create QR codes for phone numbers.", path: "/tools/qr/phone", icon: "📞" },
      { id: "qr-url", title: "URL QR", desc: "Create QR codes for website links.", path: "/tools/qr/url", icon: "🔗" },
      { id: "qr-upi", title: "UPI QR", desc: "Create QR codes for UPI payments.", path: "/tools/qr/upi", icon: "💳" },
      { id: "qr-google-review", title: "Google Review QR", desc: "Create QR codes for review links.", path: "/tools/qr/google-review", icon: "⭐" },
      { id: "qr-menu", title: "Menu QR", desc: "Create QR codes for digital menus.", path: "/tools/qr/menu", icon: "📋" },
      { id: "qr-brochure", title: "Brochure QR", desc: "Create QR codes for brochure links.", path: "/tools/qr/brochure", icon: "📄" },
      { id: "qr-business-website", title: "Business Website QR", desc: "Create QR codes for business websites.", path: "/tools/qr/business-website", icon: "🏢" },
      { id: "qr-emergency", title: "Emergency QR", desc: "Create QR codes for emergency info.", path: "/tools/qr/emergency", icon: "🚨" },
      { id: "qr-appointment", title: "Appointment QR", desc: "Create QR codes for appointment links.", path: "/tools/qr/appointment", icon: "📅" },
      { id: "qr-report", title: "Report QR", desc: "Create QR codes for reports and files.", path: "/tools/qr/report", icon: "📊" },
      { id: "qr-attendance", title: "Attendance QR", desc: "Create QR codes for attendance workflows.", path: "/tools/qr/attendance", icon: "✅" },
      { id: "qr-assignment", title: "Assignment QR", desc: "Create QR codes for assignments.", path: "/tools/qr/assignment", icon: "📝" },
      { id: "qr-class-notes", title: "Class Notes QR", desc: "Create QR codes for class notes sharing.", path: "/tools/qr/class-notes", icon: "📚" }
    ]
  },

  {
    id: "office-tools",
    title: "Office Tools",
    desc: "Convert spreadsheets, documents and data locally for work-ready output.",
    path: "/tools/office-tools",
    icon: "💼",
    category: "Converters",
    accent: "orange",
    children: [
      { id: "csv-to-excel", title: "CSV to Excel", desc: "Convert CSV files to Excel format.", path: "/tools/office-tools/csv-to-excel", icon: "📊" },
      { id: "excel-to-csv", title: "Excel to CSV", desc: "Convert Excel files to CSV.", path: "/tools/office-tools/excel-to-csv", icon: "📉" },
      { id: "excel-tools", title: "Excel Tools Hub", desc: "Open the Excel tools hub for cleaning, converting, and merging spreadsheets.", path: "/tools/office-tools/excel-tools", icon: "🧩" },
      { id: "clean-bank-statement", title: "Clean Bank Statement Excel", desc: "Auto format bank statements and categorize expenses in Excel.", path: "/tools/office-tools/clean-bank-statement", icon: "🏦" },
      { id: "json-to-csv", title: "JSON to CSV", desc: "Convert JSON data to CSV.", path: "/tools/office-tools/json-to-csv", icon: "🔄" },
      { id: "csv-to-json", title: "CSV to JSON", desc: "Convert CSV files to JSON.", path: "/tools/office-tools/csv-to-json", icon: "🔁" },
      { id: "xml-to-json", title: "XML to JSON", desc: "Convert XML content to JSON.", path: "/tools/office-tools/xml-to-json", icon: "🧱" },
      { id: "json-to-xml", title: "JSON to XML", desc: "Convert JSON data to XML.", path: "/tools/office-tools/json-to-xml", icon: "🧩" },
      { id: "markdown-to-html", title: "Markdown to HTML", desc: "Convert Markdown content to HTML.", path: "/tools/office-tools/markdown-to-html", icon: "📝" },
      { id: "html-to-pdf", title: "HTML to PDF", desc: "Convert HTML content to PDF locally.", path: "/tools/office-tools/html-to-pdf", icon: "🌐" },
      { id: "file-renaming", title: "File Renaming", desc: "Rename multiple files locally in batch.", path: "/tools/office-tools/file-renaming", icon: "🏷️" },
      { id: "invoice-generator", title: "Invoice Generator", desc: "Create and export invoices locally.", path: "/tools/office-tools/invoice-generator", icon: "🧾" },
      { id: "email-text-utils", title: "Email & Text Utilities", desc: "Useful formatting and text helpers for office work.", path: "/tools/office-tools/email-text-utils", icon: "✉️" },
      { id: "excel-append", title: "Excel Append", desc: "Append multiple Excel files into one sheet.", path: "/tools/office-tools/excel-append", icon: "📚" }
    ]
  },

  {
    id: "dev-tools",
    title: "Dev Tools",
    desc: "Developer utilities for formatting, beautifying, query helpers and more.",
    path: "/dev-tools",
    icon: "🧩",
    category: "Dev Tools",
    accent: "pink",
    popular: true,
    children: [
      {
        id: "data-formatters",
        title: "Data Formatters",
        desc: "Format structured data and text locally.",
        path: "/dev-tools/data-formatters/json",
        icon: "🧾",
        children: [
          { id: "json-formatter", title: "JSON Formatter", desc: "Format and validate JSON.", path: "/dev-tools/data-formatters/json", icon: "🟫" },
          { id: "xml-formatter", title: "XML Formatter", desc: "Format and validate XML.", path: "/dev-tools/data-formatters/xml", icon: "🧱" },
          { id: "yaml-formatter", title: "YAML Formatter", desc: "Format and validate YAML.", path: "/dev-tools/data-formatters/yaml", icon: "📘" },
          { id: "csv-formatter", title: "CSV Formatter", desc: "Format and clean CSV data.", path: "/dev-tools/data-formatters/csv", icon: "📊" },
          { id: "ini-formatter", title: "INI Formatter", desc: "Format and validate INI files.", path: "/dev-tools/data-formatters/ini", icon: "⚙️" },
          { id: "md-formatter", title: "Markdown Formatter", desc: "Format Markdown content.", path: "/dev-tools/data-formatters/md", icon: "📝" },
          { id: "clean-text", title: "Clean Text", desc: "Clean and normalize text content.", path: "/dev-tools/data-formatters/clean", icon: "🧹" }
        ]
      },
      {
        id: "code-beautifiers",
        title: "Code Beautifiers",
        desc: "Format and minify source code locally.",
        path: "/dev-tools/code-beautifiers/js-formatter",
        icon: "🧹",
        children: [
          { id: "js-formatter", title: "JS Formatter", desc: "Beautify JavaScript code.", path: "/dev-tools/code-beautifiers/js-formatter", icon: "🟨" },
          { id: "js-minifier", title: "JS Minifier", desc: "Minify JavaScript code.", path: "/dev-tools/code-beautifiers/js-minifier", icon: "📦" },
          { id: "ts-formatter", title: "TS Formatter", desc: "Beautify TypeScript code.", path: "/dev-tools/code-beautifiers/ts-formatter", icon: "🔷" },
          { id: "ts-minifier", title: "TS Minifier", desc: "Minify TypeScript code.", path: "/dev-tools/code-beautifiers/ts-minifier", icon: "📦" },
          { id: "html-formatter", title: "HTML Formatter", desc: "Beautify HTML code.", path: "/dev-tools/code-beautifiers/html-formatter", icon: "🌐" },
          { id: "html-minifier", title: "HTML Minifier", desc: "Minify HTML markup.", path: "/dev-tools/code-beautifiers/html-minifier", icon: "📦" },
          { id: "css-formatter", title: "CSS Formatter", desc: "Beautify CSS code.", path: "/dev-tools/code-beautifiers/css-formatter", icon: "🎨" },
          { id: "css-minifier", title: "CSS Minifier", desc: "Minify CSS code.", path: "/dev-tools/code-beautifiers/css-minifier", icon: "📦" },
          { id: "sql-formatter", title: "SQL Formatter", desc: "Beautify SQL queries.", path: "/dev-tools/code-beautifiers/sql-formatter", icon: "🗃️" },
          { id: "csharp-formatter", title: "C# Formatter", desc: "Beautify C# code.", path: "/dev-tools/code-beautifiers/csharp-formatter", icon: "💠" },
          { id: "java-formatter", title: "Java Formatter", desc: "Beautify Java code.", path: "/dev-tools/code-beautifiers/java-formatter", icon: "☕" },
          { id: "python-formatter", title: "Python Formatter", desc: "Beautify Python code.", path: "/dev-tools/code-beautifiers/python-formatter", icon: "🐍" }
        ]
      },
      {
        id: "db-query-tools",
        title: "DB Query Tools",
        desc: "SQL query formatting and helper tools.",
        path: "/dev-tools/db-query/sql-beautifier",
        icon: "🗄️",
        children: [
          { id: "sql-beautifier", title: "SQL Beautifier", desc: "Format SQL queries for readability.", path: "/dev-tools/db-query/sql-beautifier", icon: "🗃️" },
          { id: "postgresql-formatter", title: "PostgreSQL Formatter", desc: "Format PostgreSQL queries.", path: "/dev-tools/db-query/postgresql-formatter", icon: "🐘" },
          { id: "sqlserver-formatter", title: "SQL Server Formatter", desc: "Format SQL Server queries.", path: "/dev-tools/db-query/sqlserver-formatter", icon: "🪟" },
          { id: "sql-explain-helper", title: "SQL Explain Helper", desc: "Understand SQL query structure better.", path: "/dev-tools/db-query/sql-explain-helper", icon: "💡" },
          { id: "json-to-sql", title: "JSON to SQL", desc: "Convert JSON-like data into SQL helpers.", path: "/dev-tools/db-query/json-to-sql", icon: "🔄" }
        ]
      },
      { id: "sitemap-generator", title: "Sitemap Generator", desc: "Generate sitemap.xml and robots.txt locally.", path: "/dev-tools/sitemap-generator", icon: "🗺️" },
      { id: "device-preview", title: "Device Preview", desc: "See your website at phone, tablet and desktop sizes.", path: "/tools/dev-tools/device-preview", icon: "📱" },
      { id: "favicon-generator", title: "Favicon Generator", desc: "Create favicons from images locally.", path: "/tools/dev-tools/favicon", icon: "🟪" },
      { id: "color-lab", title: "Color Lab", desc: "Explore and convert colors for UI and design.", path: "/tools/dev-tools/color-lab", icon: "🌈" }
    ]
  },

  {
    id: "calculators",
    title: "Calculators",
    desc: "Finance, shopping and utility calculators for quick everyday use.",
    path: "/tools/calculators",
    icon: "🧮",
    category: "Calculators",
    accent: "orange",
    popular: true,
    children: [
      { id: "emi-calculator", title: "EMI Calculator", desc: "Calculate monthly EMI quickly.", path: "/tools/calculators/finance/emi", icon: "🏦" },
      { id: "gst-calculator", title: "GST Calculator", desc: "Add or remove GST instantly.", path: "/tools/calculators/finance/gst", icon: "🧾" },
      { id: "discount-calculator", title: "Discount Calculator", desc: "Find final discounted price.", path: "/tools/calculators/shopping/discount", icon: "🏷️" },
      { id: "sip-calculator", title: "SIP Calculator", desc: "Estimate SIP growth and returns.", path: "/tools/calculators/finance/sip", icon: "📈" },
      { id: "fd-calculator", title: "FD Calculator", desc: "Check FD maturity values.", path: "/tools/calculators/finance/fd", icon: "💰" }
    ]
  },

  {
    id: "av-tools",
    title: "Audio & Video Studio",
    desc: "Edit, convert, trim, record and export audio and video locally in your browser.",
    path: "/tools/audio-video-studio",
    icon: "🎬",
    category: "Audio & Video",
    accent: "purple",
    popular: true,
    children: [
      { id: "av-studio-hub", title: "AV Studio Hub", desc: "Open the full audio and video tools hub.", path: "/tools/audio-video-studio", icon: "🎬" },
      { id: "video-editor", title: "Video Editor", desc: "Trim, preview, mute, rotate, speed control, flip, and export video with a premium editing workspace.", path: "/tools/audio-video-studio/video-editor", icon: "🎬" },
      { id: "extract-audio", title: "Video → Audio Extract", desc: "Extract MP3/AAC/M4A/WAV/OGG from MP4/MOV/WebM.", path: "/tools/audio-video-studio/extract-audio", icon: "🎧" },
      { id: "animation-video", title: "Animation Video Studio", desc: "Create animated videos from images, clips, captions, motion effects, and audio locally in your browser.", path: "/tools/audio-video-studio/animation-video-studio", icon: "🎞️" },
      { id: "media-download-studio", title: "Media Download Studio", desc: "Download and organize your own audio/video files, safe direct media URLs, and public-domain media in a premium local-first workflow.", path: "/tools/audio-video-studio/media-download-studio", icon: "⬇️" },
      { id: "video-trim-split", title: "Trim / Split Video", desc: "Cut start/end, split into parts, remove middle section.", path: "/tools/audio-video-studio/video-trim-split", icon: "✂️" },
      { id: "text-to-voice", title: "Text to Voice", desc: "Speech in Indian and world languages, made on your device.", path: "/tools/audio-video-studio/text-to-voice", icon: "🗣️" },
      { id: "trim-audio", title: "Trim / Split Audio", desc: "Trim, fade in/out, basic silence removal.", path: "/tools/audio-video-studio/trim-audio", icon: "🪄" },
      { id: "video-converter", title: "Convert Video", desc: "MP4/WebM/MOV (where possible) + social presets.", path: "/tools/audio-video-studio/video-converter", icon: "🎞️" },
      { id: "convert-audio", title: "Convert Audio", desc: "MP3/WAV/AAC/M4A/OGG + bitrate + mono/stereo.", path: "/tools/audio-video-studio/convert-audio", icon: "🎚️" },
      { id: "resize-aspect", title: "Reel Maker", desc: "Join clips and photos into a 9:16 Reel or Short with automatic captions and music. Saves a ready-to-upload MP4.", path: "/tools/audio-video-studio/resize-aspect", icon: "📐" },
      { id: "audio-booster", title: "Audio Booster", desc: "Boost + limiter, normalize, light noise reduction + voice clarity.", path: "/tools/audio-video-studio/audio-booster", icon: "🔊" },
      { id: "merge-media", title: "Merge", desc: "Merge videos or audios into a single export.", path: "/tools/audio-video-studio/merge-media", icon: "🧩" },
      { id: "gif-maker", title: "GIF Maker", desc: "Video → GIF (FPS, quality, size, trim).", path: "/tools/audio-video-studio/gif-maker", icon: "🖼️" },
      { id: "thumbnail", title: "Thumbnail Maker", desc: "Pick a frame and export PNG/JPG.", path: "/tools/audio-video-studio/thumbnail", icon: "📸" },
      { id: "creative-video-maker", title: "Creative Video Maker", desc: "Turn photos, music, and self-recorded clips into premium social videos with live preview and local export.", path: "/tools/audio-video-studio/creative-video-maker", icon: "🎥" },
      { id: "screen-recorder", title: "Screen Recorder", desc: "Record your screen, microphone, webcam, and supported system audio with live preview, local processing, and instant download.", path: "/tools/audio-video-studio/screen-recorder", icon: "🖥️" }
    ]
  },

  {
    id: "ai-tools",
    title: "AI Tools",
    desc: "Prompt generators for content, images, video, resumes, blogs and more.",
    path: "/ai-tools",
    icon: "🤖",
    category: "AI",
    accent: "blue",
    popular: true,
    children: [
      { id: "video-prompt-generator", title: "Video Prompt Generator", desc: "Prompts for reels, shorts, ads and cinematic scenes.", path: "/ai-tools/video-prompt-generator", icon: "🎬" },
      { id: "image-prompt-generator", title: "Image Prompt Generator", desc: "Prompts for posters, portraits, thumbnails and logos.", path: "/ai-tools/image-prompt-generator", icon: "🖼️" },
      { id: "resume-prompt-generator", title: "Resume Prompt Generator", desc: "ATS resumes, summaries, bullets and cover letters.", path: "/ai-tools/resume-prompt-generator", icon: "📄" },
      { id: "sql-prompt-generator", title: "SQL Prompt Generator", desc: "Prompts for SQL, SPs, joins, fixes and optimization.", path: "/ai-tools/sql-prompt-generator", icon: "🧠" },
      { id: "youtube-script-prompt-generator", title: "YouTube Script Generator", desc: "Titles, hooks, intros, scripts and CTAs.", path: "/ai-tools/youtube-script-prompt-generator", icon: "▶️" },
      { id: "thumbnail-prompt-generator", title: "Thumbnail Prompt Generator", desc: "Prompts for thumbnails, banners and cover art.", path: "/ai-tools/thumbnail-prompt-generator", icon: "📸" },
      { id: "product-description-prompt-generator", title: "Product Description Generator", desc: "Prompts for e-commerce copy and bullets.", path: "/ai-tools/product-description-prompt-generator", icon: "🛍️" },
      { id: "blog-prompt-generator", title: "Blog Prompt Generator", desc: "Prompts for outlines, FAQs and SEO articles.", path: "/ai-tools/blog-prompt-generator", icon: "✍️" },
      { id: "ai-social-post-caption-generator", title: "Social Caption Generator", desc: "Captions, hooks, hashtags and social copy.", path: "/ai-tools/ai-social-post-caption-generator", icon: "💬" },
      { id: "meeting-notes-prompt-generator", title: "Meeting Notes Generator", desc: "Summaries, MOM, actions and cleanup prompts.", path: "/ai-tools/meeting-notes-prompt-generator", icon: "📝" }
    ]
  }
];