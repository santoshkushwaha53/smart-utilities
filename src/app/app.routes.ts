// FILE: src/app/app.routes.ts
import { Routes } from "@angular/router";
import { adminAuthGuard } from "./pages/admin/admin-auth.guard";

export const routes: Routes = [
  // ✅ ADMIN — outside shell (no header/footer/trust-hero)
  {
    path: "admin/login",
    title: "Admin Login — SmartUtilitiesAI",
    loadComponent: () =>
      import("./pages/admin/admin-login/admin-login.page").then((m) => m.AdminLoginPage),
    data: { trustHero: { enabled: false } },
  },
  {
    path: "admin/seo",
    title: "SEO Manager — SmartUtilitiesAI Admin",
    canActivate: [adminAuthGuard],
    loadComponent: () =>
      import("./pages/admin/seo-admin/seo-admin.page").then((m) => m.SeoAdminPage),
    data: { trustHero: { enabled: false } },
  },
  {
    path: "admin/blog",
    title: "Blog Admin — SmartUtilitiesAI Admin",
    canActivate: [adminAuthGuard],
    loadComponent: () =>
      import("./pages/admin/blog-admin/blog-admin.page").then((m) => m.BlogAdminPage),
    data: { trustHero: { enabled: false } },
  },

  // ✅ PRINT OUTSIDE SHELL (standalone)
  {
    path: "tools/office-tools/invoice-generator/print",
    title: "Invoice Print — SmartUtilitiesAI",
    loadComponent: () =>
      import("./pages/tools/office-tools/invoice-generator/invoice-generator.print.page")
        .then((m) => m.InvoiceGeneratorPrintPage),
    data: { trustHero: { enabled: false } },
  },
  {
    
    path: "",
    loadComponent: () => import("./shared/shell/shell").then((m) => m.ShellComponent),

    // ✅ GLOBAL DEFAULT (applies to ALL routes + subroutes)
    data: {
      trustHero: {
        enabled: true,
        title: "SmartUtilitiesAI",
        subtitle: "Privacy-first tools that run locally in your browser — no uploads.",
        showFeatures: true,
      },
    },

    children: [
      {
        path: "",
        pathMatch: "full",
        title: "SmartUtilities — Free Online Tools",
        loadComponent: () => import("./pages/home/home").then((m) => m.HomeComponent),
        data: {
          trustHero: { enabled: false },
          showSubhomeLinks: false,
          showScrollProgress: false,
          showSocialFloat: false,
        },
      },

     {
  path: "tools/hash-generator",
  pathMatch: "full",
  redirectTo: "tools/hash-generator/sha256"
},
{
  path: "tools/hash-generator/:algo",
  title: "Hash Generator, Encoder & Encryption Tool",
  loadComponent: () =>
    import("./pages/hash-generator/hash-generator.page").then(
      (m) => m.HashGeneratorPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Hash Generator — Popular Hashing Algorithms",
      subtitle:
        "Generate SHA-256, SHA-512 and more locally in your browser — nothing is uploaded or stored.",
    },
  },
},

      // ✅ Security Tools
      {
        path: "tools/security",
        title: "Security Tools — Test Hashes, SSL, CORS, Headers & More | SmartUtilities",
        loadComponent: () =>
          import("./pages/tools/security-tools/security-tools.page").then(
            (m) => m.SecurityToolsPage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Security Tools",
            subtitle:
              "Privacy-first tools for developers. Test hashes, validate certificates, analyze headers — all locally in your browser.",
          },
        },
      },

      // ✅ Dev Tools
      {
        path: "dev-tools",
        title: "Dev Tools — SmartUtilities",
        loadComponent: () =>
          import("./pages/dev-tools/dev-tools-home/dev-tools-home.page").then(
            (m) => m.DevToolsHomePage
          ),
        data: {
          showSubhomeLinks: false,
            trustHero: {
            enabled: false,
            title: "Dev Tools — Developer Utilities",
            subtitle:
              "Format, beautify, validate and generate files locally — no uploads, privacy-first.",
          },
        },
      },

      // ✅ Data Formatters (SEO-friendly tool URLs)
{
  path: "dev-tools/data-formatters",
  pathMatch: "full",
  redirectTo: "dev-tools/data-formatters/json",
},
{
  path: "dev-tools/data-formatters/:tool",
  loadComponent: () =>
    import("./pages/dev-tools/data-formatters/data-formatters.page").then(
      (m) => m.DataFormattersPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Data Formatters",
      subtitle:
        "Format JSON, XML, YAML, CSV, INI, Markdown and clean text — 100% private, runs locally in your browser.",
    },
  },
},


      // ✅ Code Beautifiers
      {
        path: "dev-tools/code-beautifiers",
        pathMatch: "full",
        redirectTo: "dev-tools/code-beautifiers/js-formatter",
      },
      {
        path: "dev-tools/code-beautifiers/:toolId",
        title: "Code Beautifiers — JS, TS, HTML, CSS, SQL | SmartUtilities",
        loadComponent: () =>
          import(
            "./pages/dev-tools/data-formatters/code-beautifiers/code-beautifiers.page"
          ).then((m) => m.CodeBeautifiersPage),
        data: {
          trustHero: {
            enabled: true,
            title: "Code Beautifiers",
            subtitle:
              "Format JS/TS/HTML/CSS/SQL locally — clean output, no uploads, privacy-first.",
          },
        },
      },
{
  path: "dev-tools/file-seeker-pro",
  loadComponent: () =>
    import("./pages/dev-tools/file-seeker-pro/file-seeker-pro.page").then(
      (m) => m.FileSeekerProPageComponent
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "FileSeeker Pro",
      subtitle:
        "Search keywords across folders or selected files locally — view match counts, line previews, regex results, and export CSV, 100% private in your browser.",
    },
  },
},
{
  path: "finance/gold-silver-live-rates",
  loadComponent: () =>
    import("./pages/finance/gold-silver-rates/gold-silver-rates.page").then(
      (m) => m.GoldSilverRatesPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Gold & Silver Live Rates",
      subtitle:
        "Track current gold and silver prices with smart conversions, ratio insights, and a premium mobile-friendly dashboard.",
    },
  },
},
      // ✅ Database & Query Tools
      {
        path: "dev-tools/db-query",
        pathMatch: "full",
        redirectTo: "dev-tools/db-query/sql-playground",
      },
      {
        path: "dev-tools/db-query/:toolId",
        title:
          "Database & Query Tools — SQL Formatter, PostgreSQL, SQL Server | SmartUtilities",
        loadComponent: () =>
          import("./pages/dev-tools/db-query/db-query.page").then(
            (m) => m.DbQueryPage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Database & Query Tools",
            subtitle:
              "SQL formatting and query helpers locally — no uploads, work-ready, private.",
          },
        },
      },
{
  path: "dev-tools/validation-lint",
  title:
    "Validation & Lint Tools — JSON, HTML, CSS, XML, YAML Validators | SmartUtilities",
  loadComponent: () =>
    import("./pages/dev-tools/validation-lint/validation-lint.page").then(
      (m) => m.ValidationLintPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Validation & Lint Tools",
      subtitle:
        "Validate, lint, and clean code locally in your browser — private, fast, and work-ready.",
    },
  },
},
{
  path: "dev-tools/validation-lint/:toolId",
  title:
    "Validation & Lint Tools — JSON, HTML, CSS, XML, YAML Validators | SmartUtilities",
  loadComponent: () =>
    import("./pages/dev-tools/validation-lint/validation-lint.page").then(
      (m) => m.ValidationLintPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Validation & Lint Tools",
      subtitle:
        "Validate, lint, and clean code locally in your browser — private, fast, and work-ready.",
    },
  },
},
{
  path: "dev-tools/hash-cracker",
  title: "Hash Cracker — Test Key Strength & Security | SmartUtilities",
  loadComponent: () =>
    import("./pages/dev-tools/hash-cracker/hash-cracker.page").then(
      (m) => m.HashCrackerPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Hash Cracker — Check Key Strength",
      subtitle:
        "Test if your hashes or encrypted keys can be cracked. Privacy-first tool that runs locally in your browser.",
    },
  },
},
{
  path: "dev-tools/emoji-categories-designer",
  title:
    "Emoji Categories Designer — Emoji Picker, Copy, Organize & Style | SmartUtilities",
  loadComponent: () =>
    import("./pages/dev-tools/emoji-categories-designer/emoji-categories-designer.page").then(
      (m) => m.EmojiCategoriesDesignerPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Emoji Categories Designer",
      subtitle:
        "Browse, organize, style, and copy emojis locally in your browser — private, fun, and creator-friendly.",
    },
  },
},
{
  path: "dev-tools/emoji-categories-designer/:toolId",
  title:
    "Emoji Categories Designer — Emoji Picker, Copy, Organize & Style | SmartUtilities",
  loadComponent: () =>
    import("./pages/dev-tools/emoji-categories-designer/emoji-categories-designer.page").then(
      (m) => m.EmojiCategoriesDesignerPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Emoji Categories Designer",
      subtitle:
        "Browse, organize, style, and copy emojis locally in your browser — private, fun, and creator-friendly.",
    },
  },
},  // ✅ SEO / Trust Pages
      {
        path: "contact",
        title: "Contact — SmartUtilities",
        loadComponent: () =>
          import("./pages/contact/contact").then((m) => m.ContactPage),
        data: {
          trustHero: { enabled: false },
        },
      },
      {
        path: "about",
        title: "About — SmartUtilities",
        loadComponent: () =>
          import("./pages/about/about").then((m) => m.AboutPage),
        data: {
          trustHero: { enabled: false },
        },
      },
      {
        path: "pricing",
        title: "Pricing — SmartUtilities",
        loadComponent: () =>
          import("./pages/pricing/pricing").then((m) => m.PricingPage),
        data: {
          trustHero: {
            enabled: true,
            title: "Pricing",
            subtitle:
              "Simple plans for power users — keep using tools locally with privacy-first design.",
          },
        },
      },
      {
        path: "privacy-policy",
        title: "Privacy Policy — SmartUtilities",
        loadComponent: () =>
          import("./pages/privacy-policy/privacy-policy").then(
            (m) => m.PrivacyPolicyPage
          ),
        data: {
          trustHero: { enabled: false },
        },
      },
      {
        path: "terms",
        title: "Terms & Conditions — SmartUtilities",
        loadComponent: () =>
          import("./pages/terms/terms").then((m) => m.TermsPage),
        data: {
          trustHero: {
            enabled: false,
            title: "Terms & Conditions",
            subtitle:
              "Clear rules for using SmartUtilitiesAI — built for safe, privacy-first local tools.",
          },
        },
      },

      // ✅ Image Tools
      {
        path: "tools/image-tools",
        loadComponent: () =>
          import("./pages/image-tools/image-tools.page").then(
            (m) => m.ImageToolsPage
          ),
        data: {
          trustHero: {
            enabled: false,
            title: "Image Tools",
            subtitle:
              "Compress, resize, crop and convert images locally — nothing is uploaded or stored.",
          },
        },
      },
      {
        path: "tools/image-tools/passport-photo",
        title: "Passport & ID Photo Maker — SmartUtilities",
        loadComponent: () =>
          import("./pages/image-tools/passport-photo/passport-photo.page").then(
            (m) => m.PassportPhotoPage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Passport & ID Photo Maker",
            subtitle:
              "Create ID/passport photos locally with correct sizing — private, no uploads.",
          },
        },
      },
      {
  path: "tools/image-tools/photo-to-painting",
  title: "Photo to Painting Portrait — SmartUtilities",
  
  loadComponent: () =>
    import("./pages/image-tools/photo-to-painting/photo-to-painting.page").then(
      (m) => m.PhotoToPaintingPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Photo to Painting Portrait",
      subtitle:
        "Turn your pictures into beautiful painting-style portraits locally — private, secure, and no uploads.",
    },
  },
},
      {
  path: "tools/image-tools/raw-processor",
  title: "RAW Photo Processor — SmartUtilities",
  loadComponent: () =>
    import("./pages/image-tools/raw-processor/raw-processor.page").then(
      (m) => m.RawProcessorPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "RAW Photo Processor",
      subtitle:
        "Convert RAW to JPG/PNG/WebP, add watermark, control quality — 100% local in your browser (no uploads).",
    },
  },
},
      {
        path: "tools/image-tools/compress",
        loadComponent: () =>
          import("./pages/image-tools/compress/image-compress.page").then(
            (m) => m.ImageCompressPage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Image Compressor",
            subtitle:
              "Reduce image size locally with quality control — no uploads, privacy-first.",
          },
        },
      },
      {
        path: "tools/image-tools/image-compressor",
        loadComponent: () =>
          import("./pages/image-tools/image-compressor/image-compressor.page").then(
            (m) => m.ImageCompressorPage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Image Compressor",
            subtitle:
              "RCompress multiple photos in one go for WhatsApp, Instagram, Facebook, X, LinkedIn or Email. No server upload — everything stays on your device.",
          },
        },
      },
      {
        path: "tools/image-tools/crop",
        loadComponent: () =>
          import("./pages/image-tools/crop/image-crop.page").then(
            (m) => m.ImageCropPage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Image Cropper",
            subtitle:
              "Crop images locally with precise control — nothing leaves your browser.",
          },
        },
      },
      {
        path: "tools/image-tools/resize",
        loadComponent: () =>
          import("./pages/image-tools/resize/image-resize.page").then(
            (m) => m.ImageResizePage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Image Resizer",
            subtitle:
              "Resize images locally for web and social — fast, private, no uploads.",
          },
        },
      },

      {
        path: "tools/image-tools/convert",
        title: "Image Converter — SmartUtilities",
        loadComponent: () =>
          import("./pages/image-tools/convert/image-convert.page").then(
            (m) => m.ImageConvertPage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Image Converter",
            subtitle:
              "Convert PNG/JPG/WebP and more locally — quick exports, no uploads.",
          },
        },
      },

      // Old public slugs (indexed by Google); they used to open the JPG to PNG converter.
      { path: "tools/image-tools/sharpen-image", redirectTo: "tools/image-tools/enhance", pathMatch: "full" },
      { path: "tools/image-tools/denoise-image", redirectTo: "tools/image-tools/enhance", pathMatch: "full" },
      { path: "tools/image-tools/brightness-contrast", redirectTo: "tools/image-tools/enhance", pathMatch: "full" },
      { path: "tools/image-tools/adjust-colors", redirectTo: "tools/image-tools/enhance", pathMatch: "full" },
      { path: "tools/image-tools/grayscale", redirectTo: "tools/image-tools/filters/grayscale", pathMatch: "full" },
      { path: "tools/image-tools/sepia-tone", redirectTo: "tools/image-tools/filters/sepia", pathMatch: "full" },
      { path: "tools/image-tools/invert-colors", redirectTo: "tools/image-tools/filters/invert", pathMatch: "full" },
      { path: "tools/image-tools/vignette-effect", redirectTo: "tools/image-tools/filters/vignette", pathMatch: "full" },
      { path: "tools/image-tools/pixelate-image", redirectTo: "tools/image-tools/filters/pixelate", pathMatch: "full" },
      {
        path: "tools/image-tools/enhance",
        loadComponent: () =>
          import("./pages/image-tools/enhance/image-enhance.page").then(
            (m) => m.ImageEnhancePage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Photo Enhancer",
            subtitle:
              "Sharpen, denoise and auto-enhance photos locally — nothing leaves your browser.",
          },
        },
      },
      {
        path: "tools/image-tools/filters/:mode",
        loadComponent: () =>
          import("./pages/image-tools/filters/image-filters.page").then(
            (m) => m.ImageFiltersPage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Filters & Effects",
            subtitle:
              "Grayscale, sepia, invert, pixelate, vignette and more — applied locally, no uploads.",
          },
        },
      },
      {
        path: "tools/image-tools/filters",
        redirectTo: "tools/image-tools/filters/grayscale",
        pathMatch: "full",
      },
      {
        path: "tools/image-tools/batch-convert",
        loadComponent: () =>
          import("./pages/image-tools/bulk/image-bulk.page").then(
            (m) => m.ImageBulkPage
          ),
        data: {
          bulkMode: "convert",
          trustHero: {
            enabled: true,
            title: "Batch Image Convert",
            subtitle:
              "Convert many images to a new format at once, then download them all as a .zip — 100% local.",
          },
        },
      },
      {
        path: "tools/image-tools/create-gif",
        loadComponent: () =>
          import("./pages/image-tools/bulk/image-bulk.page").then(
            (m) => m.ImageBulkPage
          ),
        data: {
          bulkMode: "gif",
          trustHero: {
            enabled: true,
            title: "Create an Animated GIF",
            subtitle:
              "Stitch several images into an animated GIF — set the frame delay and loop, all in your browser.",
          },
        },
      },

      {
  // NOTE: this single-segment wildcard must stay AFTER every other static
  // "tools/image-tools/<name>" route above (resize, convert, compress,
  // crop, passport-photo, enhance, batch-convert, create-gif, etc.) — the
  // Angular router matches routes in array order, so if this came first
  // it would swallow those paths too (e.g. /tools/image-tools/resize
  // would load this Converter page instead of the dedicated Resize page).
  // See fix: moved resize/convert above this block.
  path: "tools/image-tools/:type",
  loadComponent: () =>
    import("./pages/image-tools/image-converter/image-converter.page").then(
      (m) => m.ImageConverterPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Image Converter",
      subtitle:
        "Convert between JPG, PNG, WebP, AVIF and more. 100% private. Runs locally in your browser.",
    },
  },
},
{
  path: "tools/image-tools/remove-background/:type",
  loadComponent: () =>
    import("./pages/image-tools/remove-background/remove-background.page").then(m => m.RemoveBackgroundPage),
  data: {
    trustHero: {
      enabled: true,
      title: "Image Converter",
      subtitle:
        "Convert between JPG, PNG, WebP, AVIF and more. 100% private. Runs locally in your browser.",
    },
  },
}
,
{
  path: "tools/image-tools/resize-image/:type",
  loadComponent: () =>
    import("./pages/image-tools/image-resizer/image-resizer.page").then(
      (m) => m.ImageResizerPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Resize Image",
      subtitle:
        "Resize to exact width/height with aspect lock, presets, and batch export. 100% private — runs locally in your browser.",
    },
  },
},

      // ✅ File Conversion
      {
        path: "tools/file-conversion",
        title: "File Conversion — SmartUtilities",
        loadComponent: () =>
          import("./pages/tools/file-conversion/file-conversion-home.page").then(
            (m) => m.FileConversionHomePage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "File Conversion Tools",
            subtitle:
              "Convert common files locally — fast, private, and work-ready (no uploads).",
          },
        },
      },

      // ✅ PDF Tools Hub
      {
        path: "tools/pdf",
        title: "PDF Tools — SmartUtilities",
        loadComponent: () =>
          import("./pages/tools/pdf/pdf-tools.page").then(
            (m) => m.PdfToolsPage
          ),
        data: {
          trustHero: {
            enabled: false,
            title: "PDF Tools",
            subtitle:
              "Merge, split, rotate and more — process PDFs locally in your browser (no uploads).",
          },
        },
      },
      {
        path: "tools/pdf/unlock",
        title: "Unlock PDF — SmartUtilities",
        loadComponent: () =>
          import("./pages/tools/pdf/unlock/pdf-unlock.page").then(
            (m) => m.PdfUnlockPage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Unlock PDF",
            subtitle:
              "Remove PDF password restrictions locally — private processing, no uploads.",
          },
        },
      },
      {
        path: "tools/pdf/merge",
        title: "Merge PDFs — SmartUtilities",
        loadComponent: () =>
          import("./pages/tools/pdf/merge/pdf-merge.page").then(
            (m) => m.PdfMergePage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Merge PDFs",
            subtitle:
              "Combine multiple PDFs locally into one — fast, private, no uploads.",
          },
        },
      },
      {
  path: "tools/pdf/ocr",
  title: "PDF OCR — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/pdf/ocr/pdf-ocr.page").then(m => m.PdfOcrPage),
  data: {
    trustHero: {
      enabled: true,
      title: "PDF OCR",
      subtitle: "Extract text from PDF pages locally in your browser — no uploads, privacy-first.",
    },
  },
},
      {
        path: "tools/pdf/protect",
        title: "Protect PDF — SmartUtilities",
        loadComponent: () =>
          import("./pages/tools/pdf/protect/pdf-protect.page").then(
            (m) => m.PdfProtectPage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Protect PDF",
            subtitle:
              "Add password protection locally — your file stays on your device.",
          },
        },
      },
      {
        path: "tools/pdf/split",
        title: "Split PDF — SmartUtilities",
        loadComponent: () =>
          import("./pages/tools/pdf/split/pdf-split.page").then(
            (m) => m.PdfSplitPage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Split PDF",
            subtitle:
              "Split pages locally into separate PDFs — quick and private (no uploads).",
          },
        },
      },
      {
        path: "tools/pdf/reorder",
        title: "Reorder PDF Pages — SmartUtilities",
        loadComponent: () =>
          import("./pages/tools/pdf/reorder/pdf-reorder.page").then(
            (m) => m.PdfReorderPage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Reorder PDF Pages",
            subtitle:
              "Rearrange PDF pages locally with drag-and-drop — no uploads, privacy-first.",
          },
        },
      },
      {
        path: "tools/pdf/delete-pages",
        title: "Delete PDF Pages — SmartUtilities",
        loadComponent: () =>
          import(
            "./pages/tools/pdf/delete-pages/pdf-delete-pages.page"
          ).then((m) => m.PdfDeletePagesPage),
        data: {
          trustHero: {
            enabled: true,
            title: "Delete PDF Pages",
            subtitle:
              "Remove unwanted pages locally — clean your PDF privately in-browser.",
          },
        },
      },
      {
        path: "tools/pdf/to-images",
        title: "PDF to Images — SmartUtilities",
        loadComponent: () =>
          import("./pages/tools/pdf/to-images/pdf-to-images.page").then(
            (m) => m.PdfToImagesPage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "PDF to Images",
            subtitle:
              "Convert PDF pages to PNG/JPG locally — fast exports, no uploads.",
          },
        },
      },
      {
        path: "tools/pdf/to-video",
        title: "PDF to Video (MP4) — SmartUtilities",
        loadComponent: () =>
          import("./pages/tools/pdf/to-video/pdf-to-video.page").then(
            (m) => m.PdfToVideoPage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "PDF to Video",
            subtitle:
              "Turn a PDF into an MP4 slideshow locally — pick Shorts, YouTube or Square size, set the speed, add music, no uploads.",
          },
        },
      },

      {
        path: "tools/pdf/rotate",
        title: "Rotate PDF — SmartUtilities",
        loadComponent: () =>
          import("./pages/tools/pdf/rotate/pdf-rotate.page").then(
            (m) => m.PdfRotatePage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Rotate PDF",
            subtitle:
              "Rotate pages locally and export instantly — private, no uploads.",
          },
        },
      },
      {
        path: "tools/pdf/highlight",
        title: "Highlight PDF — SmartUtilities",
        loadComponent: () =>
          import(
            "./pages/tools/pdf/highlight/pdf-highlight.page"
          ).then((m) => m.PdfHighlightPage),
        data: {
          trustHero: {
            enabled: true,
            title: "Highlight PDF",
            subtitle:
              "Highlight text locally in your PDF — quick markup, no uploads.",
          },
        },
      },
      {
        path: "tools/pdf/from-images",
        title: "Images → PDF | SmartUtilities",
        loadComponent: () =>
          import(
            "./pages/tools/pdf/from-images/images-to-pdf.page"
          ).then((m) => m.ImagesToPdfPage),
        data: {
          trustHero: {
            enabled: true,
            title: "Images to PDF",
            subtitle:
              "Convert images into a single PDF locally — fast, private, no uploads.",
          },
        },
      },
{
  path: "tools/pdf/pdf-to-word",
   title: "Images → PDF | SmartUtilities",
  loadComponent: () =>
    import("./pages/tools/pdf/pdf-to-word/pdf-to-word.page").then(m => m.PdfToWordPage),
  data: {
    trustHero: {
      enabled: true,
      title: "PDF to Word",
      subtitle: "Convert PDF to editable DOCX locally — privacy-first, no uploads.",
    },
  },
},
{
  path: "tools/pdf/word-to-pdf",
  title: "Word → PDF | SmartUtilities",
  loadComponent: () =>
    import("./pages/tools/pdf/word-to-pdf/word-to-pdf.page").then(m => m.WordToPdfPage),
  data: {
    trustHero: {
      enabled: true,
      title: "Word to PDF",
      subtitle: "Convert DOCX to PDF locally — privacy-first, no uploads.",
    },
  },
},

    {
  path: "tools/pdf/pdf-to-excel",
  title: "PDF to Excel | SmartUtilities",
  loadComponent: () =>
    import("./pages/tools/pdf/to-excel/pdf-to-excel.page").then(m => m.PdfToExcelPage),
  data: { trustHero: { enabled: true, title: "PDF to Excel", subtitle: "Extract tables from PDF to Excel locally." } },
},
{
  path: "tools/pdf/edit-sign",
  title: "Edit & Sign PDF | SmartUtilities",
  loadComponent: () =>
    import("./pages/tools/pdf/edit-sign/pdf-edit-sign.page").then(m => m.PdfEditSignPage),
  data: { trustHero: { enabled: true, title: "Edit & Sign PDF", subtitle: "Annotate, draw, highlight and sign PDFs in your browser." } },
},
    {
  path: "tools/pdf/ppt-to-pdf",
  title: "PPT to PDF | SmartUtilities",
  loadComponent: () =>
    import("./pages/tools/pdf/ppt-to-pdf/ppt-to-pdf.page").then(m => m.PptToPdfPage),
  data: {
    trustHero: {
      enabled: true,
      title: "PPT to PDF",
      subtitle: "Convert PowerPoint presentations to PDF locally — privacy-first, no uploads.",
    },
  },
},

    {
  path: "tools/pdf/watermark",
  title: "Watermark PDF — SmartUtilities",
  loadComponent: () =>
    import("./pages/tools/pdf/watermark/pdf-watermark.page").then(
      (m) => m.PdfWatermarkPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Watermark PDF",
      subtitle:
        "Add text or image watermark to your PDF locally — private, fast, and no uploads.",
    },
  },
},
{
  path: "tools/pdf/compress",
  title: "Compress PDF — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/pdf/compress/pdf-compress.page").then((m) => m.PdfCompressPage),
  data: {
    trustHero: {
      enabled: true,
      title: "Compress PDF",
      subtitle: "Reduce PDF size locally — no uploads, privacy-first.",
    },
  },
  
}, 
{
  path: "tools/pdf/remove-watermark",
  title: "Remove Watermark — SmartUtilitiesAI",
  loadComponent: () =>
    import('./pages/tools/pdf/remove-watermark/pdf-remove-watermark.page')
      .then(m => m.PdfRemoveWatermarkPage),
  data: {
    trustHero: {
      enabled: true,
      title: "Remove PDF Watermark ",
      subtitle: "Remove PDF watermark locally — no uploads, privacy-first.",
    },
  },
  
}, 
{

  path: "tools/pdf/reorder-pdf",
  title: "Reorder PDF — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/pdf/reorder/pdf-reorder.page").then(
      (m) => m.PdfReorderPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Reorder PDF Pages",
      subtitle: "Reorder PDF pages locally in your browser — no uploads, privacy-first.",
    },
  },

}, 
// ─── New PDF tools ──────────────────────────────────────────────────────────
{
  path: "tools/pdf/excel-to-pdf",
  title: "Excel to PDF — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/pdf/excel-to-pdf/excel-to-pdf.page").then(m => m.ExcelToPdfPage),
  data: {
    trustHero: {
      enabled: true,
      title: "Excel to PDF",
      subtitle: "Convert Excel & CSV files to PDF locally — no uploads, privacy-first.",
    },
  },
},
{
  path: "tools/pdf/scan-to-pdf",
  title: "Scan to PDF — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/pdf/scan-to-pdf/scan-to-pdf.page").then(m => m.ScanToPdfPage),
  data: {
    trustHero: {
      enabled: true,
      title: "Scan to PDF",
      subtitle: "Turn photos or camera captures into a PDF locally — no uploads.",
    },
  },
},
{
  path: "tools/pdf/page-numbers",
  title: "Add Page Numbers to PDF — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/pdf/page-numbers/pdf-page-numbers.page").then(m => m.PdfPageNumbersPage),
  data: {
    trustHero: {
      enabled: true,
      title: "Add Page Numbers",
      subtitle: "Stamp customisable page numbers onto your PDF — 100% local.",
    },
  },
},
{
  path: "tools/pdf/repair",
  title: "Repair PDF — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/pdf/repair/pdf-repair.page").then(m => m.PdfRepairPage),
  data: {
    trustHero: {
      enabled: true,
      title: "Repair PDF",
      subtitle: "Recover and rebuild damaged PDFs locally — no uploads.",
    },
  },
},
{
  path: "tools/pdf/compare",
  title: "Compare PDF — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/pdf/compare/pdf-compare.page").then(m => m.PdfComparePage),
  data: {
    trustHero: {
      enabled: true,
      title: "Compare PDF",
      subtitle: "Side-by-side PDF page viewer — spot differences locally.",
    },
  },
},
{
  path: "tools/pdf/crop",
  title: "Crop PDF — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/pdf/crop/pdf-crop.page").then(m => m.PdfCropPage),
  data: {
    trustHero: {
      enabled: true,
      title: "Crop PDF",
      subtitle: "Draw a crop box and apply it to all pages — 100% local.",
    },
  },
},
{
  path: "tools/pdf/reorganize",
  title: "Reorganize PDF — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/pdf/reorganize/pdf-reorganize.page").then(m => m.PdfReorganizePage),
  data: {
    trustHero: {
      enabled: true,
      title: "Reorganize PDF",
      subtitle: "Drag and reorder pages from multiple PDFs — 100% local.",
    },
  },
},
{
  path: "tools/pdf/redact",
  title: "Redact PDF — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/pdf/redact/pdf-redact.page").then(m => m.PdfRedactPage),
  data: {
    trustHero: {
      enabled: true,
      title: "Redact PDF",
      subtitle: "Permanently black-out sensitive content — no uploads.",
    },
  },
},
// ✅ QR
      {
        path: "tools/qr",
        title: "QR Code Generator — SmartUtilities",
        loadComponent: () => import("./pages/qr/qr.page").then((m) => m.QrHubPage),
        data: {
          trustHero: {
            enabled: true,
            title: "QR Code Generator",
            subtitle:
              "Create QR codes locally and download PNG/SVG — no uploads, privacy-first.",
          },
        },
      },
      {
        path: "tools/qr/:slug",
        title: "QR Code — SmartUtilities",
        loadComponent: () =>
          import("./pages/qr/qr-detail.page").then((m) => m.QrDetailPage),
        data: {
          trustHero: {
            enabled: true,
            title: "QR Code Tool",
            subtitle:
              "Generate and download QR codes locally — your data stays in your browser.",
          },
        },
      },
      {
        path: "tools/qr-code",
        pathMatch: "full",
        redirectTo: "tools/qr",
      },
      {
        path: "tools/qr-code/:slug",
        redirectTo: "tools/qr/:slug",
      },

      // ✅ Learn more + Tools Directory
      {
        path: "learn-more",
        loadComponent: () =>
          import("./pages/learn-more/learn-more.page").then((m) => m.LearnMorePage),
        data: {
          trustHero: {
            enabled: true,
            title: "About SmartUtilitiesAI",
            subtitle:
              "SmartUtilities is a modern, lightweight toolbox built to solve everyday “small but painful” tasks — formatting data, cleaning text, beautifying code, generating QR codes, and working with images — without uploading your content to a server.",
          },
        },
      },
      {
        path: "tools",
        loadComponent: () =>
          import("./pages/tools/tools.page").then((m) => m.ToolsDirectoryPage),
        data: {
          trustHero: {
            enabled: true,
            title: "Explore All SmartUtilitiesAI Tools",
            subtitle:
              "BFind PDF tools, image utilities, QR generators, converters, developer helpers, calculators, AI tools, and important site pages — all in one clean directory..",
          },
        },
      },

      // ✅ File Comparator
      {
        path: "tools/file-comparator",
        pathMatch: "full",
        redirectTo: "tools/file-comparator/text",
      },
      {
        path: "tools/file-comparator/:type",
        title: "File Comparator — SmartUtilitiesAI",
        loadComponent: () =>
          import("./pages/tools/file-comparator/file-comparator.page").then(
            (m) => m.FileComparatorPage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "File Comparator",
            subtitle:
              "Compare text/files locally with clear diffs — no uploads, privacy-first.",
          },
        },
      },

      { path: "tools/calculators/combo/:slug", redirectTo: "tools/calculators/shopping/:slug" },
      { path: "tools/calculators/profit-margin", redirectTo: "tools/calculators/shopping/profit-margin" },
      { path: "dev-tools/converters", pathMatch: "full", redirectTo: "dev-tools" },
      { path: "dev-tools/validation", pathMatch: "full", redirectTo: "dev-tools/validation-lint" },

      // ✅ Daily Life Calculators
      {
        path: "tools/calculators",
        title:
          "Daily Calculators — EMI, GST, Discount, Fuel, Salary | SmartUtilitiesAI",
        loadComponent: () =>
          import("./pages/tools/calculators/calc-home.page").then(
            (m) => m.CalcHomePage
          ),
        data: {
          showSubhomeLinks: false,
            trustHero: {
            enabled: false,
            title: "Daily Calculators",
            subtitle:
              "EMI, GST, salary, discount and more — calculate locally (no uploads).",
          },
        },
      },

      {
        path: "tools/calculators/finance",
        pathMatch: "full",
        redirectTo: "tools/calculators/finance/emi",
      },
      {
        path: "tools/calculators/finance/:slug",
        loadComponent: () =>
          import("./pages/tools/calculators/calc-finance/calc-finance.page").then(
            (m) => m.CalcFinancePage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Finance Calculators",
            subtitle:
              "EMI, SIP and finance planning tools — local calculations, privacy-first.",
          },
        },
      },

      {
        path: "tools/calculators/work",
        pathMatch: "full",
        redirectTo: "tools/calculators/work/salary",
      },
      {
        path: "tools/calculators/work/:slug",
        loadComponent: () =>
          import("./pages/tools/calculators/calc-work/calc-work.page").then(
            (m) => m.CalcWorkPage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Work & Salary Calculators",
            subtitle:
              "Salary, taxes and work calculators locally — quick results, no uploads.",
          },
        },
      },

      {
        path: "tools/calculators/shopping",
        pathMatch: "full",
        redirectTo: "tools/calculators/shopping/discount",
      },
      {
        path: "tools/calculators/shopping/:slug",
        loadComponent: () =>
          import("./pages/tools/calculators/calc-shopping/calc-shopping.page").then(
            (m) => m.CalcShoppingPage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Shopping Calculators",
            subtitle:
              "Discounts, budgets and smart shopping tools — runs locally, no uploads.",
          },
        },
      },

      // ✅ Dev tools (tools/*)
      {
        path: "tools/dev-tools/favicon",
        loadComponent: () =>
          import("./pages/dev-tools/favicon/favicon.page").then(
            (m) => m.FaviconGeneratorPage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Favicon, App Icon & PWA Pack Generator",
            subtitle:
              "Upload one square logo and generate a complete production-ready favicon pack for your website or web app. You’ll get favicon.ico, PNG favicons, Apple touch icon, Android launcher icons, maskable icons, site.webmanifest, browserconfig.xml, and ready-to-copy install code — all in one place.",
          },
        },
      },
      {
        path: "tools/dev-tools/logo-maker",
        loadComponent: () =>
          import("./pages/dev-tools/logo-maker/logo-maker.page").then(
            (m) => m.LogoMakerPage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Logo Designer",
            subtitle:
              "Create a logo like a pro: upload an image or build a custom icon, add brand + domain, and export. Drag Icon / Brand / Domain in preview. Scroll on icon to resize. No uploads..",
          },
        },
      },
      {
        path: "tools/dev-tools/color-lab",
        loadComponent: () =>
          import("./pages/dev-tools/colors/color-lab.page").then(
            (m) => m.ColorLabPage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Color Lab",
            subtitle:
              "Pick, convert and test colors locally — perfect for UI/branding (no uploads).",
          },
        },
      },

      // ✅ Social
      {
        path: "tools/social",
        loadComponent: () =>
          import("./pages/tools/social/social-hub.page").then(
            (m) => m.SocialHubPage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Social Media Tools",
            subtitle:
              "Creator kit for captions, hashtags and links — runs locally, privacy-first.",
          },
        },
      },
      {
        path: "tools/social/:slug",
        loadComponent: () =>
          import("./pages/tools/social/social-detail.page").then(
            (m) => m.SocialDetailPage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Social Tool",
            subtitle:
              "Create social content locally — fast, clean output, no uploads.",
          },
        },
      },

      // ✅ Sitemap generator
      {
        path: "dev-tools/sitemap-generator",
        loadComponent: () =>
          import("./pages/dev-tools/sitemap-generator/sitemap-generator.page").then(
            (m) => m.SitemapGeneratorPage
          ),
        data: {
          trustHero: {
            enabled: true,
            title: "Sitemap Generator",
            subtitle:
              "Generate sitemap.xml and robots.txt locally — SEO-ready, no uploads.",
          },
        },
      },

      // ✅ Office Tools (nested)
      {
        path: "tools/office-tools",
        title: "Office & Productivity Conversions – SmartUtilitiesAI",

        // ✅ Parent override applies automatically to all subroutes (csv-to-excel, excel-to-csv, etc.)
        data: {
          trustHero: {
            enabled: true,
            title: "Office & Productivity Tools",
            subtitle: "Convert spreadsheets and documents locally — fast, private, and work-readyConvert CSV, Excel, JSON, XML, Markdown and PDF — fast, local, and privacy-first. Great for reporting, sharing, analysis, and integrations..",
          },
        },

        children: [
          {
            path: "",
            loadComponent: () =>
              import("./pages/tools/office-tools/office-tools.page").then(
                (m) => m.OfficeToolsPage
              ),
            data: {
              showSubhomeLinks: false,
            trustHero: {
                enabled: false,
                title: "Office & Productivity Conversions",
                subtitle:
                  "Convert common office formats locally — quick, private, and work-ready.",
              },
            },
          },
          {
            path: "csv-to-excel",
            loadComponent: () =>
              import("./pages/tools/excel-tools/csv-to-excel/csv-to-excel.page").then(
                (m) => m.CsvToExcelPage
              ),
            data: {
              trustHero: {
                enabled: true,
                title: "CSV to Excel Converter",
                subtitle:
                  "Convert CSV files into clean XLSX spreadsheets locally in your browser.",
                showFeatures: true,
              },
            },
          },
          {
            path: "excel-to-csv",
            loadComponent: () =>
              import("./pages/tools/excel-tools/excel-to-csv/excel-to-csv.page").then(
                (m) => m.ExcelToCsvPage
              ),
            data: {
              trustHero: {
                enabled: true,
                title: "Excel to CSV Converter",
                subtitle:
                  "Export Excel sheets to CSV locally with clean rows and simple options.",
                showFeatures: true,
              },
            },
          },
          
          {
  path: "json-to-csv",
  loadComponent: () =>
    import("./pages/tools/office-tools/json-to-csv/json-to-csv.page").then(m => m.JsonToCsvPage),
  data: {
    trustHero: {
      enabled: true,
      title: "JSON to CSV Converter",
      subtitle: "Convert JSON to CSV locally — flatten nested keys, choose columns, export safely.",
      showFeatures: true,
    },
  },
}
,
        
          {
            path: "excel-tools",
            loadComponent: () =>
              import("./pages/tools/excel-tools/excel-tools.page").then(
                (m) => m.ExcelToolsPage
              ),
            data: {
              trustHero: {
                enabled: true,
                title: "Excel Tools Hub",
                subtitle:
                  "Manage Excel workflows with clean, convert, and merge tools — private and local.",
                showFeatures: true,
              },
            },
          },
          {
            path: "clean-excel",
            loadComponent: () =>
              import("./pages/tools/excel-tools/clean-excel/clean-excel.page").then(
                (m) => m.CleanExcelPage
              ),
            data: {
              trustHero: {
                enabled: true,
                title: "Clean My Excel Sheet Online",
                subtitle:
                  "Remove duplicates, fix headers, trim spaces and clean your Excel sheet locally — private and fast.",
                showFeatures: true,
              },
            },
          },
          {
            path: "clean-bank-statement",
            loadComponent: () =>
              import("./pages/tools/excel-tools/clean-bank-statement/clean-bank-statement.page").then(
                (m) => m.CleanBankStatementPage
              ),
            data: {
              trustHero: {
                enabled: true,
                title: "Clean Bank Statement Excel",
                subtitle:
                  "Auto-format bank statement dates, detect debit/credit entries, remove duplicates and categorize expenses locally.",
                showFeatures: true,
              },
            },
          },
         {
  path: "excel-beautifier",
  loadComponent: () =>
    import("./pages/tools/excel-tools/excel-beautifier/excel-beautifier.page").then(
      (m) => m.ExcelBeautifierPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Excel Beautifier Online",
      subtitle:
        "Make messy spreadsheets clean, polished, and professional with smart formatting, table styling, borders, theme presets, and before-after preview locally in your browser.",
      showFeatures: true,
    },
  },
},      {
            path: "csv-to-json",
            loadComponent: () =>
              import("./pages/tools/office-tools/csv-to-json/csv-to-json.page").then(m => m.CsvToJsonPage),
            data: {
              trustHero: {
                enabled: true,
                title: "CSV to JSON Converter",
                subtitle: "Convert CSV to JSON locally — auto delimiter, headers, type inference, and NDJSON export.",
                showFeatures: true,
              },
            },
          },
          {
            path: "html-to-pdf",
            loadComponent: () =>
              import("./pages/tools/office-tools/html-to-pdf/html-to-pdf.page").then(m => m.HtmlToPdfPage),
            data: {
              trustHero: {
                enabled: true,
                title: "HTML to PDF — Print-ready in your browser",
                subtitle: "Convert HTML to PDF locally (no uploads). Choose page size, margins, and scale.",
                showFeatures: true,
              },
            },
          },
          {
            path: "xml-to-json",
            loadComponent: () =>
              import("./pages/tools/office-tools/xml-to-json/xml-to-json.page").then(m => m.XmlToJsonPage),
            data: {
              trustHero: {
                enabled: true,
                title: "XML to JSON — Converter",
                subtitle: "Convert XML to JSON locally in your browser — no uploads.",
                showFeatures: true,
              },
            },
          },
          {
            path: "markdown-to-html",
            loadComponent: () =>
              import("./pages/tools/office-tools/markdown-to-html/markdown-to-html.page").then(m => m.MarkdownToHtmlPage),
            data: {
              trustHero: {
                enabled: true,
                title: "Markdown to HTML — Clean, local conversion",
                subtitle: "Convert Markdown to HTML locally in your browser (no uploads).",
                showFeatures: true,
              },
            },
          },
          {
            path: "json-to-xml",
            loadComponent: () =>
              import("./pages/tools/office-tools/json-to-xml/json-to-xml.page").then(m => m.JsonToXmlPage),
            data: {
              trustHero: {
                enabled: true,
                title: "JSON to XML — Converter",
                subtitle: "Convert JSON to XML locally in your browser — no uploads.",
                showFeatures: true,
              },
            },
          },
{
  path: "file-renaming",
  loadComponent: () =>
    import("./pages/tools/office-tools/file-renaming/file-renaming.page")
      .then(m => m.FileRenamingPage),
  data: {
    trustHero: {
      enabled: true,
      title: "File Renaming — Batch rename locally",
      subtitle: "Rename multiple files in your browser (no uploads) and download as ZIP.",
      showFeatures: true,
    },
  },
},
{
  path: "invoice-generator",
  loadComponent: () =>
    import("./pages/tools/office-tools/invoice-generator/invoice-generator.page")
      .then(m => m.InvoiceGeneratorPage),
  data: {
    trustHero: {
      enabled: true,
      title: "Invoice Generator",
      subtitle: "Create professional invoices in seconds — edit, preview, export JSON backup, and print / save as PDF.",
      showFeatures: true,
    },
  },
},
        
    
      {
  path: "email-text-utils",
  loadComponent: () =>
    import("./pages/tools/office-tools/email-text-utils/email-text-utils.page")
      .then(m => m.EmailTextUtilsPage),
  data: {
    trustHero: {
      enabled: true,
      title: "Email & Text Utilities — Templates, signatures, formatting",
      subtitle: "Copy-ready outputs, runs locally in your browser (no uploads).",
      showFeatures: true,
    },
  },
},

   {
  path: "excel-append",
  loadComponent: () => import("./pages/tools/excel-tools/excel-append/excel-append.page").then(m => m.ExcelAppendPage),
  data: {
    trustHero: {
      enabled: true,
      title: "Excel Sheet Appending",
      subtitle: "Append multiple Excel files into one combined sheet — runs locally (no uploads).",
      showFeatures: true,
    },
  },
}
,       { path: "**", redirectTo: "" },
        ],
      },
      {
        path: "tools/excel-tools",
        title: "Excel Tools — SmartUtilitiesAI",
        data: {
          trustHero: {
            enabled: true,
            title: "Excel Tools",
            subtitle:
              "Clean, convert, beautify, and merge spreadsheets locally in your browser.",
          },
        },
        children: [
          {
            path: "",
            loadComponent: () =>
              import("./pages/tools/excel-tools/excel-tools.page").then(
                (m) => m.ExcelToolsPage
              ),
            data: {
              trustHero: {
                enabled: true,
                title: "Excel Tools Hub",
                subtitle:
                  "Open every Excel workflow tool from one focused, mobile-friendly hub.",
                showFeatures: true,
              },
            },
          },
          {
            path: "csv-to-excel",
            loadComponent: () =>
              import("./pages/tools/excel-tools/csv-to-excel/csv-to-excel.page").then(
                (m) => m.CsvToExcelPage
              ),
            data: {
              trustHero: {
                enabled: true,
                title: "CSV to Excel Converter",
                subtitle:
                  "Convert CSV files into clean XLSX spreadsheets locally in your browser.",
                showFeatures: true,
              },
            },
          },
          {
            path: "excel-to-csv",
            loadComponent: () =>
              import("./pages/tools/excel-tools/excel-to-csv/excel-to-csv.page").then(
                (m) => m.ExcelToCsvPage
              ),
            data: {
              trustHero: {
                enabled: true,
                title: "Excel to CSV Converter",
                subtitle:
                  "Export Excel sheets to CSV locally with clean rows and simple options.",
                showFeatures: true,
              },
            },
          },
          {
            path: "clean-excel",
            loadComponent: () =>
              import("./pages/tools/excel-tools/clean-excel/clean-excel.page").then(
                (m) => m.CleanExcelPage
              ),
            data: {
              trustHero: {
                enabled: true,
                title: "Clean My Excel Sheet Online",
                subtitle:
                  "Remove duplicates, fix headers, trim spaces and clean your Excel sheet locally — private and fast.",
                showFeatures: true,
              },
            },
          },
          {
            path: "clean-bank-statement",
            loadComponent: () =>
              import("./pages/tools/excel-tools/clean-bank-statement/clean-bank-statement.page").then(
                (m) => m.CleanBankStatementPage
              ),
            data: {
              trustHero: {
                enabled: true,
                title: "Statement to Excel",
                subtitle:
                  "Extract bank, credit card, and debit card statements into a review-ready Excel workbook locally.",
                showFeatures: true,
              },
            },
          },
          {
            path: "excel-beautifier",
            loadComponent: () =>
              import("./pages/tools/excel-tools/excel-beautifier/excel-beautifier.page").then(
                (m) => m.ExcelBeautifierPage
              ),
            data: {
              trustHero: {
                enabled: true,
                title: "Excel Beautifier Online",
                subtitle:
                  "Make messy spreadsheets clean, polished, and professional with smart formatting and preview.",
                showFeatures: true,
              },
            },
          },
          {
            path: "excel-append",
            loadComponent: () =>
              import("./pages/tools/excel-tools/excel-append/excel-append.page").then(
                (m) => m.ExcelAppendPage
              ),
            data: {
              trustHero: {
                enabled: true,
                title: "Excel Sheet Appending",
                subtitle:
                  "Append multiple Excel files into one combined sheet — runs locally with no uploads.",
                showFeatures: true,
              },
            },
          },
          { path: "**", redirectTo: "" },
        ],
      },
{
  path: "blog",
  loadComponent: () =>
    import("./pages/blog/blog.page").then((m) => m.BlogPage),
  data: { trustHero: { enabled: false } },
},
{
  path: "blog/:slug",
  loadComponent: () =>
    import("./pages/blog/blog-post.page").then((m) => m.BlogPostPage),
  data: { trustHero: { enabled: false } },
},{
  path: "ai-tools",
  title: "AI Tools Hub — Prompt, Creative & Productivity AI Tools | SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/ai-tools/ai-tools-home.page").then(
      (m) => m.AiToolsHomePage
    ),
  data: {
    seo: {
      title: "AI Tools Hub — Prompt, Creative & Productivity AI Tools | SmartUtilitiesAI",
      description:
        "Explore AI tools for prompts, writing, video ideas, image prompts, captions, creativity, productivity, and workflow support. Fast, practical, and easy to use.",
      keywords:
        "AI tools, prompt generator, AI productivity tools, AI creative tools, AI writing tools, SmartUtilitiesAI",
    },
    trustHero: {
      enabled: true,
      title: "AI Tools",
      subtitle:
        "Explore smart AI-powered tools for prompts, creativity, productivity, writing, visuals, and everyday workflow support.",
    },
  },
},
{
  path: "ai-tools/ats-resume-builder",
  title: "ATS Resume Builder — Create, Analyze, Export PDF & Word Resumes | SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/ai-tools/ats-resume-builder/ats-resume-builder.component").then(
      (m) => m.AtsResumeBuilderComponent
    ),
  data: {
    seo: {
      title: "ATS Resume Builder — Create, Analyze, Export PDF & Word Resumes | SmartUtilitiesAI",
      description:
        "Build ATS-friendly resumes online, choose professional templates, analyze existing resumes, improve weak sections, and download resume PDF or Word files in a privacy-first browser workflow.",
      keywords:
        "ATS resume builder, resume maker, ATS resume template, resume analysis tool, resume PDF download, resume Word download, job seeker resume builder, fresher resume builder, professional resume maker",
    },
    trustHero: {
      enabled: true,
      title: "Build a stronger ATS-ready resume",
      subtitle:
        "Create a polished resume, analyze your existing one, and export PDF or Word with a privacy-first browser experience.",
      features: [
        "Browser-first private workflow",
        "ATS-friendly templates",
        "Resume analysis and improvement tips",
        "PDF and Word export",
      ],
    },
  },
},
{
  path: "ai-tools/resume-prompt-generator",
  title: "AI Resume Prompt Generator — ATS Resume, Cover Letter, LinkedIn & Interview Prompts | SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/ai-tools/resume-prompt-generator/resume-prompt-generator.component").then(
      (m) => m.ResumePromptGeneratorComponent
    ),
  data: {
    seo: {
      title: "AI Resume Prompt Generator — ATS Resume, Cover Letter, LinkedIn & Interview Prompts | SmartUtilitiesAI",
      description:
        "Generate ATS-focused resume prompts, cover letter prompts, LinkedIn headline prompts, LinkedIn About prompts, interview prep prompts, fresher resume prompts, career switch prompts, and executive resume prompts.",
      keywords:
        "resume prompt generator, ATS resume prompt, cover letter prompt generator, LinkedIn summary prompt, AI resume prompt, fresher resume prompt, student CV prompt, executive resume prompt, interview prep prompt",
    },
    trustHero: {
      enabled: true,
      title: "Build smarter resume prompts in seconds",
      subtitle:
        "Generate ATS-focused prompts for resumes, cover letters, LinkedIn, and interview prep with a privacy-first browser experience.",
      features: [
        "Privacy-first browser workflow",
        "Mobile-friendly prompt generation",
        "ATS and recruiter-focused outputs",
        "Useful for students to senior professionals",
      ],
    },
  },
},
{
  path: "ai-tools/video-prompt-generator",
  title: "AI Video Prompt Generator — Runway, Veo, Reel, Ad & Cinematic Video Prompts | SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/ai-tools/videoprompt/video-prompt-generator.page").then(
      (m) => m.VideoPromptGeneratorPageComponent
    ),
  data: {
    seo: {
      title: "AI Video Prompt Generator — Runway, Veo, Reel, Ad & Cinematic Video Prompts | SmartUtilitiesAI",
      description:
        "Generate high-quality AI video prompts for Runway, Veo, Kling, Pika, reels, cinematic scenes, ads, storytelling, shorts, camera directions, motion notes, and scene planning.",
      keywords:
        "AI video prompt generator, Runway prompt generator, Veo prompt generator, Kling prompt generator, cinematic video prompt generator, reel prompt generator, text to video prompt, video AI prompts, storytelling video prompts, camera prompt generator",
    },
    trustHero: {
      enabled: true,
      title: "AI Video Prompt Generator",
      subtitle:
        "Create cinematic, reel, ad, storytelling, and motion-focused AI video prompts with scene direction, camera notes, and rich creative controls.",
    },
  },
},
{
  path: "ai-tools/image-prompt-generator",
  title: "AI Image Prompt Generator — Poster, Portrait, Thumbnail & Design Prompts | SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/ai-tools/image-prompt/image-prompt-generator.page").then(
      (m) => m.ImagePromptGeneratorPage
    ),
  data: {
    seo: {
      title: "AI Image Prompt Generator — Poster, Portrait, Thumbnail & Design Prompts | SmartUtilitiesAI",
      description:
        "Create polished AI image prompts for posters, portraits, thumbnails, logos, social media graphics, festive visuals, branding, and creative design ideas.",
      keywords:
        "AI image prompt generator, poster prompt generator, portrait AI prompts, thumbnail prompt generator, logo prompt generator, design prompt tool",
    },
    trustHero: {
      enabled: true,
      title: "AI Image Prompt Generator",
      subtitle:
        "Create polished prompts for posters, thumbnails, portraits, logos, social visuals, and festive designs — fast, smart, and studio-ready.",
    },
  },
},
{
  path: "ai-tools/ai-social-post-caption-generator",
  title: "AI Social Caption Generator — Captions, Hooks, Hashtags & Social Copy | SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/ai-tools/social-caption/social-caption-generator-page.component")
      .then((m) => m.SocialCaptionGeneratorPageComponent),
  data: {
    seo: {
      title: "AI Social Caption Generator — Captions, Hooks, Hashtags & Social Copy | SmartUtilitiesAI",
      description:
        "Generate social captions, festive messages, post hooks, hashtags, LinkedIn copy, Instagram text, and creator-ready social media prompts in seconds.",
      keywords:
        "AI social caption generator, caption prompt generator, hashtag generator, LinkedIn post generator, Instagram caption generator, social media AI tool",
    },
    trustHero: {
      enabled: true,
      title: "AI Social Caption Prompt Generator",
      subtitle:
        "Create polished prompts for social captions, festive messages, hooks, hashtags, LinkedIn posts, and multi-platform social copy — fast, smart, and creator-ready.",
    },
  },
},
{
  path: "ai-tools/ai-tool-finder",
  title: "AI Tool Finder — Choose the Best AI for Writing, Coding, Images & More | SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/ai-tools/ai-tool-finder/ai-tool-finder.page").then(
      (m) => m.AiToolFinderPageComponent
    ),
  data: {
    seo: {
      title: "AI Tool Finder — Choose the Best AI for Writing, Coding, Images & More | SmartUtilitiesAI",
      description:
        "Compare and discover the best AI tools for writing, coding, images, video, research, study, business, and productivity based on your needs and budget.",
      keywords:
        "AI tool finder, best AI tool, which AI should I use, best AI for writing, best AI for coding, best AI for images, AI comparison tool",
    },
    trustHero: {
      enabled: true,
      title: "AI Tool Finder",
      subtitle:
        "Help users choose the best AI tool for writing, coding, images, video, research, study, and business tasks.",
    },
  },
},
{
  path: "tools/audio-video-studio",
  pathMatch: "full",
  title: "Audio + Video Studio — Browser-Based Media Utilities | SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/audio-video-studio/audio-video-studio.page").then(
      (m) => m.AudioVideoStudioPage
    ),
  data: {
    seo: {
      title: "Audio + Video Studio — Browser-Based Media Utilities | SmartUtilitiesAI",
      description:
        "Trim, convert, extract audio, resize for social, merge clips, and use privacy-first browser-based media tools locally.",
      keywords:
        "audio video studio, video editor, browser video tools, browser audio tools, local media tools, SmartUtilitiesAI",
    },
    trustHero: {
      enabled: false,
      title: "Audio + Video Studio",
      subtitle:
        "Trim, convert, extract, resize, and edit media locally in your browser.",
    },
  },
},
{
  path: "tools/audio-video-studio/video-editor",
  title: "Video Editor — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/audio-video-studio/video-editor/video-editor.page").then(
      (m) => m.VideoEditorPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Video Editor",
      subtitle:
        "Trim, preview, mute, rotate, flip, control speed, and export video locally — privacy-first, no uploads.",
    },
  },
},
{
  // Slug kept from the hub card; this is the Reel Maker.
  path: "tools/audio-video-studio/resize-aspect",
  title: "Reel Maker — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/audio-video-studio/reel-maker/reel-maker.page").then((m) => m.ReelMakerPage),
  data: {
    trustHero: {
      enabled: true,
      title: "Reel Maker",
      subtitle: "Turn clips and photos into a 9:16 video with automatic captions and music, ready for Instagram and Shorts.",
    },
  },
},
{ path: "tools/audio-video-studio/reel-maker", redirectTo: "tools/audio-video-studio/resize-aspect", pathMatch: "full" },
{
  path: "tools/audio-video-studio/trim-audio",
  title: "Trim Audio — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/audio-video-studio/trim-audio/trim-audio.page").then((m) => m.TrimAudioPage),
  data: {
    trustHero: {
      enabled: true,
      title: "Trim / Split Audio",
      subtitle: "Cut, fade and split audio, then save it as MP3, M4A or WAV.",
    },
  },
},
{
  path: "tools/audio-video-studio/video-trim-split",
  title: "Video Trim & Split — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/audio-video-studio/video-trim-split/video-trim-split.page").then(
      (m) => m.VideoTrimSplitPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Video Trim & Split",
      subtitle:
        "Trim videos, split into equal parts, or cut by time intervals locally in your browser — privacy-first, no uploads.",
    },
  },
},
{
  path: "tools/audio-video-studio/video-converter",
  title: "Video Converter — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/audio-video-studio/video-converter/video-converter.page").then(
      (m) => m.VideoConverterPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Video Converter",
      subtitle:
        "Convert videos to MP4, WEBM, or GIF locally in your browser — privacy-first, no uploads.",
    },
  },
},
{
  path: "tools/audio-video-studio/audio-booster",
  title: "Audio Booster — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/audio-video-studio/audio-booster/audio-booster.page").then(
      (m) => m.AudioBoosterPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Audio Booster",
      subtitle:
        "Boost quiet audio, improve clarity, and export louder clean sound locally in your browser — privacy-first, no uploads.",
    },
  },
},
{
  path: "tools/audio-video-studio/media-download-studio",
  title: "Media Download Studio — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/audio-video-studio/media-download-studio/media-download-studio.page").then(
      (m) => m.MediaDownloadStudioPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Media Download Studio",
      subtitle:
        "Add your own audio and video files, safe direct media URLs, and public-domain content in a premium local-first workflow.",
    },
  },
},
{
  path: "tools/audio-video-studio/extract-audio",
  title: "Extract Audio — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/audio-video-studio/extract-audio/extract-audio.page").then(
      (m) => m.ExtractAudioPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Extract Audio",
      subtitle:
        "Upload your own video files and extract MP3, WAV, AAC, or M4A audio in a premium local-first workflow.",
    },
  },
},
{
  path: "tools/audio-video-studio/merge-media",
  title: "Merge Videos & Audio — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/audio-video-studio/merge-media/merge-media.page").then(
      (m) => m.MergeMediaPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Merge Videos & Audio",
      subtitle:
        "Upload multiple video clips or audio tracks, merge them locally in a premium browser-first workflow, apply smooth transitions between clips, and download the final file.",
    },
  },
},
{
  path: "tools/audio-video-studio/gif-maker",
  title: "GIF Maker — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/audio-video-studio/gif-maker/gif-maker.page").then(
      (m) => m.GifMakerPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "GIF Maker",
      subtitle:
        "Upload a video, trim the clip, adjust FPS, quality, and output size, then convert it into a GIF locally in a premium browser-first workflow.",
    },
  },
},
{
  path: "tools/audio-video-studio/convert-audio",
  title: "Audio Converter — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/audio-video-studio/audio-converter/audio-converter.page").then(
      (m) => m.AudioConverterPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Audio Converter",
      subtitle:
        "Upload audio, trim the clip, choose format, bitrate, sample rate, and mono/stereo settings, then convert it locally in a premium browser-first workflow.",
    },
  },
},
{
  path: "tools/audio-video-studio/thumbnail",
  title: "Thumbnail Maker | SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/audio-video-studio/thumbnail/thumbnail.page").then(
      (m) => m.ThumbnailPage
    ),
  data: {
    seo: {
      title: "Thumbnail Maker | SmartUtilitiesAI",
      description:
        "Upload a video, choose the best frame, and export thumbnail images as PNG or JPG directly in your browser.",
      keywords:
        "thumbnail maker, video thumbnail creator, export video frame, youtube thumbnail maker, browser thumbnail tool",
    },
  },
},
{
  path: "tools/local-share",
  title: "Direct Device Share — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/local-share/local-share.page").then(
      (m) => m.LocalSharePage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Direct Device Share",
      subtitle:
        "Pair devices with a QR code, establish a secure WebRTC connection, and transfer files, photos, and videos directly in the browser without uploading file data to the server.",
    },
  },
},
{
  path: "tools/audio-video-studio/animation-video-studio",
  title: "Animation Video Studio — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/audio-video-studio/animation-video/animation-video-studio.page").then(
      (m) => m.AnimationVideoStudioPage
    ),
},
{
  path: 'tools/audio-video-studio/ai-voice-story-studio',
  title: 'AI Voice Story Studio | SmartUtilitiesAI',
  loadComponent: () =>
    import('./pages/tools/audio-video-studio/ai-voice-story-studio/ai-voice-story-studio.page').then(
      (m) => m.AiVoiceStoryStudioPage,
    ),
},
{
  path: 'tools/audio-video-studio/story-audio-reader',
  title: 'Story Audio Reader — Browser Text-to-Speech Reader | SmartUtilitiesAI',
  loadComponent: () =>
    import('./pages/tools/audio-video-studio/story-audio-reader/story-audio-reader.page').then(
      (m) => m.StoryAudioReaderPage,
    ),
  data: {
    trustHero: {
      enabled: true,
      title: 'Story Audio Reader',
      subtitle: 'Listen to any story, article, or script aloud. Private, browser-based, and comfortable for long reading sessions.',
      showFeatures: false,
      features: [
        { icon: 'shield', text: 'Privacy-first', accent: 'blue' },
        { icon: 'sparkles', text: 'No uploads', accent: 'violet' },
        { icon: 'check', text: 'Browser voices', accent: 'green' },
      ],
    },
  },
},
{
  path: 'tools/car',
  title: 'Car Tools | SmartUtilitiesAI',
  loadComponent: () =>
    import('./pages/tools/car/car-tools-home.page').then(
      m => m.CarToolsHomePage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: 'Car Tools',
      subtitle:
        'Open SmartUtilitiesAI car tools for parking help, private car contact stickers, and everyday driving support.',
    },
  },
},
{
  path: 'tools/car/find-my-parked-car',
  loadComponent: () =>
    import('./pages/tools/car/find-my-parked-car/find-my-parked-car.page').then(
      m => m.FindMyParkedCarPage
    )
},
{
  path: 'tools/car/car-connect',
  loadComponent: () =>
    import('./pages/tools/car/car-connect/car-connect.page').then(
      m => m.CarConnectPage
    )
},
{
  path: 'tools/car/car-connect/signal',
  title: 'Car Connect Signal | SmartUtilitiesAI',
  loadComponent: () =>
    import('./pages/tools/car/car-connect/car-connect-signal.page').then(
      m => m.CarConnectSignalPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: 'Car Connect Signal',
      subtitle:
        'Open a dedicated SmartUtilitiesAI WebRTC room for private car-owner contact with secure chat plus audio or video calling.',
    },
  },
},
{
  path: 'tools/car/car-fuel-calculator',
  title: 'Car Fuel & Journey Cost Calculator | SmartUtilitiesAI',
  loadComponent: () =>
    import('./pages/tools/car/car-fuel-calculator/car-fuel-calculator.page').then(
      m => m.CarFuelCalculatorPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: 'Car Fuel & Journey Cost Calculator',
      subtitle:
        'Estimate route distance, fuel consumption, tolls, oil allocation, maintenance spend, and total trip cost with OpenStreetMap route planning.',
    },
  },
},
{
  path: "tools/audio-video-studio/creative-video-maker",
  loadComponent: () =>
    import("./pages/tools/audio-video-studio/creative-video-maker/creative-video-maker.page").then(
      (m) => m.CreativeVideoMakerPage
    ),
},

{
  path: 'tools/audio-video-studio/screen-recorder',
  title: 'Screen Recorder | SmartUtilitiesAI',
  loadComponent: () =>
    import('./pages/tools/audio-video-studio/screen-recorder/screen-recorder.page').then(
      (m) => m.ScreenRecorderPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: 'Screen Recorder',
      subtitle: 'Record screen, microphone, and webcam locally with a premium browser-based workflow.',
      showFeatures: false,
      features: [
        { icon: 'shield', text: 'Privacy-first', accent: 'blue' },
        { icon: 'sparkles', text: 'Live preview', accent: 'violet' },
        { icon: 'check', text: 'Local download', accent: 'green' },
      ]
    }
  }
},
{
  path: "tools/audio-video-studio/:slug",
  pathMatch: "full",
  redirectTo: "tools/audio-video-studio",
},
{
  path: "tools/web-trust",
  title: "Web Trust & Network Tools — Website Trust, Domain Checks & Internet Utilities | SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/web-trust/web-trust-home.page").then(
      (m) => m.WebTrustHomePage
    ),
  data: {
    seo: {
      title: "Web Trust & Network Tools — Website Trust, Domain Checks & Internet Utilities | SmartUtilitiesAI",
      description:
        "Check website trust signals, domain origin, website history, internet speed, and data usage with privacy-friendly and easy-to-understand web tools.",
      keywords:
        "website trust checker, domain checker, internet speed tool, website history tool, data usage calculator, web trust tools",
    },
    trustHero: {
      enabled: true,
      title: "Web Trust & Network",
      subtitle:
        "Check website trust signals, domain origin, website history, internet speed, and data usage with privacy-friendly, easy-to-understand tools.",
    },
  },
},
{
  path: 'tools/security/security-tools-home',
  redirectTo: '/tools/security',
  pathMatch: 'full'
},
{
  path: 'tools/security/',
  redirectTo: '/tools/security',
  pathMatch: 'full'
},
{
  path: 'tools/security/password-safety-lab',
  loadComponent: () =>
    import('./pages/tools/security/password-safety-lab/password-safety-lab.page').then(
      (m) => m.PasswordSafetyLabPage
    )
},
{
  path: 'tools/security/password-generator',
  loadComponent: () =>
    import('./pages/tools/security/password-generator/password-generator.page').then(
      (m) => m.PasswordGeneratorPage
    )
},
{
  path: 'tools/security/ssl-checker',
  loadComponent: () =>
    import('./pages/tools/security/ssl-checker/ssl-checker.page').then(
      (m) => m.SSLCheckerPage
    )
},
{
  path: 'tools/security/headers-analyzer',
  loadComponent: () =>
    import('./pages/tools/security/headers-analyzer/headers-analyzer.page').then(
      (m) => m.SecurityHeadersPage
    )
},
{
  path: 'tools/security/cors-validator',
  loadComponent: () =>
    import('./pages/tools/security/cors-validator/cors-validator.page').then(
      (m) => m.CorsValidatorPageComponent
    )
},
{
  path: 'tools/security/website-safety-checker',
  loadComponent: () =>
    import('./pages/tools/security/website-safety-checker/website-safety-checker.page').then(
      (m) => m.WebsiteSafetyCheckerPageComponent
    )
},
{
  path: "tools/web-trust/device-security-check",
  title: "Device Security & Browser Risk Check | SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/web-trust/device-security-check/device-security-check.page").then(
      (m) => m.DeviceSecurityCheckPage
    ),
  data: {
    seo: {
      title: "Device Security & Browser Risk Check | SmartUtilitiesAI",
      description:
        "Check real browser permissions, storage pressure, browser security context, suspicious selected files, and privacy-safe device risk signals.",
      keywords:
        "device security check, browser security check, suspicious file scanner, permission audit, browser risk scanner, smartutilitiesai",
    },
    pageInfo: {
      title: "Device Security & Browser Risk Check",
      description:
        "Privacy-friendly browser-based security health check using real browser-visible signals only.",
    },
  },
},
{
  path: "tools/web-trust/device-system-assistant",
  title: "Device System Assistant — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/web-trust/device-system-assistant/device-system-assistant.page").then(
      (m) => m.DeviceSystemAssistantPage
    ),
  data: {
    seo: {
      title:
        "Device System Assistant — Check Device, CPU, GPU, Memory, Network & Battery | SmartUtilitiesAI",
      description:
        "Inspect browser-visible device details such as CPU, memory, GPU, battery, storage quota, screen, network quality, and helpful optimization tips for desktop and mobile.",
      keywords:
        "device system assistant, device info checker, browser device details, cpu memory gpu checker, battery status checker, network quality checker, mobile device info, desktop device info",
    },
    trustHero: {
      enabled: true,
      title: "Device System Assistant",
      subtitle:
        "See device, CPU, memory, GPU, battery, storage signals, network quality, and browser capability details in a friendly dashboard.",
    },
  },
},
{
  path: "tools/web-trust/internet-speed-test",
  title: "Internet Speed Test | SmartUtilities",
  loadComponent: () =>
    import("./pages/network-speed-test/internet-speed-test.page").then(
      (m) => m.InternetSpeedTestPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Internet Speed Test",
      subtitle:
        "Measure live download speed, upload speed, ping, jitter, and connection quality in a premium real-time dashboard with speedometer, chart analytics, and exportable results.",
    },
  },
},
{
  path: "tools/web-trust/website-safety-checker",
  title: "Website Safety Checker | SmartUtilities",
  loadComponent: () =>
    import("./pages/web-trust/website-safety-checker/website-safety-checker.page").then(
      (m) => m.WebsiteSafetyCheckerPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Website Safety Checker",
      subtitle:
        "Check whether a website looks safe, risky, or suspicious with live trust signals like HTTPS, domain age, redirects, policy pages, contact details, and warning patterns in a premium trust dashboard.",
    },
  },
},
{
  path: "tools/web-trust/data-usage-calculator",
  title: "Data Usage Calculator | SmartUtilities",
  loadComponent: () =>
    import("./pages/web-trust/data-usage-calculator/data-usage-calculator.page").then(
      (m) => m.DataUsageCalculatorPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Data Usage Calculator",
      subtitle:
        "Estimate how much internet data browsing, streaming, meetings, gaming, downloads, updates, and cloud backups can consume with a premium usage planner and household-friendly calculator.",
    },
  },
},
{
  path: "tools/web-trust/:slug",
  title:
    "Web Trust & Network Tools — Website Trust, Domain Info, Speed Test & Data Usage | SmartUtilities",
  loadComponent: () =>
    import("./pages/web-trust/web-trust-detail.page").then(
      (m) => m.WebTrustDetailPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "Web Trust & Network",
      subtitle:
        "Check website trust signals, domain origin, website history, internet speed, and data usage with privacy-friendly, easy-to-understand tools.",
    },
  },
},
{
  path: "tools/student-exam-helper",
  title: "All India Student Form & Exam Helper — SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/student-exam-helper/student-exam-helper.page").then(
      (m) => m.StudentExamHelperPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: "All India Student Form & Exam Helper",
      subtitle:
        "Resize passport photos, fix signatures, compress PDFs, merge certificates, and prepare upload-ready exam, admission, scholarship, and recruitment documents in a premium local-first workflow.",
    },
  },
},
{
  path: 'private-messenger',
  title: 'Private Messenger | SmartUtilitiesAI',
  loadComponent: () =>
    import('./pages/private-messenger/private-messenger.page').then(
      (m) => m.PrivateMessengerPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: 'Private Messenger',
      subtitle:
        'Pick your name, choose your vibe, scan the QR, and start a secure real-time browser chat with zero server-side message storage.',
      showFeatures: false,
      features: [
        { icon: 'shield', text: 'Private by default', accent: 'blue' },
        { icon: 'sparkles', text: 'Pick your vibe', accent: 'violet' },
        { icon: 'check', text: 'Live browser chat', accent: 'green' },
      ]
    }
  }
},
{
  path: 'live-camera-monitor',
  title: 'Live Camera Monitor | SmartUtilitiesAI',
  loadComponent: () =>
    import('./pages/live-camera-monitor/live-camera-monitor.page').then(
      (m) => m.LiveCameraMonitorPage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: 'Live Camera Monitor',
      subtitle:
        'Turn your phone, laptop, or webcam into a private live camera, share the session with QR or code, and watch securely in real time from another browser.',
      showFeatures: false,
      features: [
        { icon: 'shield', text: 'Private by default', accent: 'blue' },
        { icon: 'check', text: 'Real-time live view', accent: 'green' },
        { icon: 'sparkles', text: 'QR quick connect', accent: 'violet' },
      ]
    }
  }
},
{
  path: 'screen-share',
  title: 'Screen Share | SmartUtilitiesAI',
  loadComponent: () =>
    import('./pages/screen-share/screen-share.page').then(
      (m) => m.ScreenSharePage
    ),
  data: {
    trustHero: {
      enabled: true,
      title: 'Screen Share',
      subtitle:
        'Share your full screen, browser tab, or app window securely in the browser, connect instantly with QR or code, and let another user watch in real time.',
      showFeatures: false,
      features: [
        { icon: 'shield', text: 'Private by default', accent: 'blue' },
        { icon: 'monitor', text: 'Live screen streaming', accent: 'green' },
        { icon: 'sparkles', text: 'QR quick connect', accent: 'violet' },
      ]
    }
  }
},
 {
    path: "tools/calculators/currency-converter-forecast",
    loadComponent: () =>
      import("./pages/tools/calculators/currency-converter-forecast/currency-converter.page").then(
        (m) => m.CurrencyConverterPage
      ),
    data: {
      trustHero: {
        enabled: true,
        title: "Currency Converter & Forecast",
        subtitle:
          "Latest reference rates, historical trends, and smart forecast estimates.",
        showFeatures: true,
      },
    },
  },
  {
  path: 'barcode',
  pathMatch: 'full',
  redirectTo: 'barcode/code128'
},
  {
  path: 'barcode/:type',
  title: 'Barcode Generator — SmartUtilitiesAI',
  loadComponent: () =>
    import('./pages/barcode/barcode-generator-page.component').then(
      m => m.BarcodeGeneratorPageComponent
    ),
  data: {
    trustHero: {
      enabled: true,
      title: 'Barcode Generator',
      subtitle: 'Create Code 128, EAN, UPC, Code 39, and other print-ready barcodes with live preview and exports.',
      showFeatures: true,
    },
  },
},
      {
        path: "**",
        loadComponent: () =>
          import("./pages/not-found/not-found.page").then((m) => m.NotFoundPage),
        data: { trustHero: { enabled: false } },
      },
    ],
  },
];
