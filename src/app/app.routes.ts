// FILE: src/app/app.routes.ts
import { Routes } from "@angular/router";

export const routes: Routes = [
  {
    path: "",
    loadComponent: () => import("./shared/shell/shell").then((m) => m.ShellComponent),
    children: [
      {
        path: "",
        pathMatch: "full",
        title: "SmartUtilities — Free Online Tools",
        loadComponent: () => import("./pages/home/home").then((m) => m.HomeComponent),
      },

    

      {
        path: "tools/hash-generator",
        title: "Hash Generator – SHA-256, SHA-512, HMAC, PBKDF2 | SmartUtilities",
        loadComponent: () =>
          import("./pages/hash-generator/hash-generator.page").then(
            (m) => m.HashGeneratorPage
          ),
      },

      // ✅ Dev Tools
      {
        path: "dev-tools",
        title: "Dev Tools — SmartUtilities",
        loadComponent: () =>
          import("./pages/dev-tools/dev-tools-home/dev-tools-home.page").then(
            (m) => m.DevToolsHomePage
          ),
      },

      {
        path: "dev-tools/data-formatters",
        title: "Data Formatters — JSON, XML, YAML, CSV, Markdown | SmartUtilities",
        loadComponent: () =>
          import("./pages/dev-tools/data-formatters/data-formatters.page").then(
            (m) => m.DataFormattersPage
          ),
      },

      // ✅ Code Beautifiers (ADD THESE)
      {
        path: "dev-tools/code-beautifiers",
        pathMatch: "full",
        redirectTo: "dev-tools/code-beautifiers/js-formatter",
      },
      {
        path: "dev-tools/code-beautifiers/:toolId",
        title: "Code Beautifiers — JS, TS, HTML, CSS, SQL | SmartUtilities",
        loadComponent: () =>
          import("./pages/dev-tools/data-formatters/code-beautifiers/code-beautifiers.page").then(
            (m) => m.CodeBeautifiersPage
          ),
      },
// ✅ Database & Query Tools (ADD THESE)
{
  path: "dev-tools/db-query",
  pathMatch: "full",
  redirectTo: "dev-tools/db-query/sql-beautifier",
},
{
  path: "dev-tools/db-query/:toolId",
  // optional: keep a generic route title; page SEO can override using SeoService
  title: "Database & Query Tools — SQL Formatter, PostgreSQL, SQL Server | SmartUtilities",
  loadComponent: () =>
    import("./pages/dev-tools/db-query/db-query.page").then((m) => m.DbQueryPage),
},
      // ✅ SEO / Trust Pages (AdSense)
      {
        path: "contact",
        title: "Contact — SmartUtilities",
        loadComponent: () => import("./pages/contact/contact").then((m) => m.ContactPage),
      },
      {
        path: "about",
        title: "About — SmartUtilities",
        loadComponent: () => import("./pages/about/about").then((m) => m.AboutPage),
      },
      {
        path: "pricing",
        title: "Pricing — SmartUtilities",
        loadComponent: () => import("./pages/pricing/pricing").then((m) => m.PricingPage),
      },
      {
        path: "privacy-policy",
        title: "Privacy Policy — SmartUtilities",
        loadComponent: () =>
          import("./pages/privacy-policy/privacy-policy").then((m) => m.PrivacyPolicyPage),
      },
      {
        path: "terms",
        title: "Terms & Conditions — SmartUtilities",
        loadComponent: () => import("./pages/terms/terms").then((m) => m.TermsPage),
      },
 {
    path: 'tools/image-tools',
    loadComponent: () =>
      import('./pages/image-tools/image-tools.page').then(m => m.ImageToolsPage),
  },
{
  path: 'tools/image-tools/compress',
  loadComponent: () =>
    import('./pages/image-tools/compress/image-compress.page')
      .then(m => m.ImageCompressPage),
},
// Image Tools - Resize ✅
  {
    path: 'tools/image-tools/resize',
    loadComponent: () =>
      import('./pages/image-tools/resize/image-resize.page').then(m => m.ImageResizePage),
  },

  {
    path: 'tools/image-tools/crop',
    loadComponent: () =>
      import('./pages/image-tools/crop/image-crop.page').then(m => m.ImageCropPage),
  },
{
  path: 'tools/file-conversion',
  title: 'File Conversion — SmartUtilities',
  loadComponent: () =>
    import('./pages/tools/file-conversion/file-conversion-home.page')
      .then(m => m.FileConversionHomePage),
},
// ✅ PDF Tools Hub (single page list)
{
  path: 'tools/file-conversion/pdf',
  title: 'PDF Tools — SmartUtilities',
  loadComponent: () =>
    import('./pages/tools/file-conversion/pdf/pdf-tools.page')
      .then(m => m.PdfToolsPage),
},

// ✅ Unlock
// ✅ Unlock (inside /pdf-tools/unlock/)
{
  path: 'tools/file-conversion/pdf/unlock',
  title: 'Unlock PDF — SmartUtilities',
  loadComponent: () =>
    import('./pages/tools/file-conversion/pdf/unlock/pdf-unlock.page')
      .then(m => m.PdfUnlockPage),
},
{
  path: 'tools/file-conversion/pdf/merge',
  title: 'Merge PDFs — SmartUtilities',
  loadComponent: () =>
    import('./pages/tools/file-conversion/pdf/merge/pdf-merge.page')
      .then(m => m.PdfMergePage),
},
{
  path: 'tools/file-conversion/pdf/protect',
  title: 'Protect PDF — SmartUtilities',
  loadComponent: () =>
    import('./pages/tools/file-conversion/pdf/protect/pdf-protect.page')
      .then(m => m.PdfProtectPage),
},
{
  path: 'tools/file-conversion/pdf/split',
  title: 'Split PDF — SmartUtilities',
  loadComponent: () =>
    import('./pages/tools/file-conversion/pdf/split/pdf-split.page')
      .then(m => m.PdfSplitPage),
},
{
  path: 'tools/file-conversion/pdf/reorder',
  title: 'Reorder PDF Pages — SmartUtilities',
  loadComponent: () =>
    import('./pages/tools/file-conversion/pdf/reorder/pdf-reorder.page')
      .then(m => m.PdfReorderPage),
},
{
  path: 'tools/file-conversion/pdf/delete-pages',
  title: 'Delete PDF Pages — SmartUtilities',
  loadComponent: () =>
    import('./pages/tools/file-conversion/pdf/delete-pages/pdf-delete-pages.page')
      .then(m => m.PdfDeletePagesPage),
},
{
  path: 'tools/file-conversion/pdf/to-images',
  title: 'PDF to Images — SmartUtilities',
  loadComponent: () =>
    import('./pages/tools/file-conversion/pdf/to-images/pdf-to-images.page')
      .then(m => m.PdfToImagesPage),
},
{
  path: "tools/file-conversion/pdf/rotate",
  title: "Rotate PDF — SmartUtilities",
  loadComponent: () =>
    import("./pages/tools/file-conversion/pdf/rotate/pdf-rotate.page")
      .then((m) => m.PdfRotatePage),
},
{
  path: "tools/file-conversion/pdf/highlight",
  title: "Highlight PDF — SmartUtilities",
  loadComponent: () =>
    import("./pages/tools/file-conversion/pdf/highlight/pdf-highlight.page")
      .then((m) => m.PdfHighlightPage),
},
{
  path: "tools/file-conversion/pdf/from-images",
  title: "Images → PDF | SmartUtilities",
  loadComponent: () =>
    import("./pages/tools/file-conversion/pdf/from-images/images-to-pdf.page").then(
      (m) => m.ImagesToPdfPage
    ),
},
{
  path: "tools/image-tools/passport-photo",
  title: "Passport & ID Photo Maker — SmartUtilities",
  loadComponent: () =>
    import("./pages/image-tools/passport-photo/passport-photo.page")
      .then(m => m.PassportPhotoPage),
},
// ✅ QR Hub (canonical)
{
  path: "tools/qr",
  title: "QR Code Generator — SmartUtilities",
  loadComponent: () =>
    import("./pages/qr/qr.page").then((m) => m.QrHubPage),
},

// ✅ QR Detail (canonical)
{
  path: "tools/qr/:slug",
  title: "QR Code — SmartUtilities",
  loadComponent: () =>
    import("./pages/qr/qr-detail.page").then((m) => m.QrDetailPage),
},

// ✅ Legacy redirects (SEO-safe)
{
  path: "tools/qr-code",
  pathMatch: "full",
  redirectTo: "tools/qr",
},
{
  path: "tools/qr-code/:slug",
  redirectTo: "tools/qr/:slug",
},


{
    path: "learn-more",
    loadComponent: () =>
      import("./pages/learn-more/learn-more.page").then((m) => m.LearnMorePage),
  },
  // ✅ add this route
{
    path: "tools",
    loadComponent: () =>
      import("./pages/tools/tools.page").then((m) => m.ToolsDirectoryPage),
  },
{
  path: "tools/image-tools/convert",
  title: "Image Converter — SmartUtilities",
  loadComponent: () =>
    import("./pages/image-tools/convert/image-convert.page").then(
      (m) => m.ImageConvertPage
    ),
},
// ✅ File Comparator (SEO: type-specific URLs)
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
},
// =========================================================
// =========================================================
// ✅ Daily Life Calculators (Hub)
{
  path: "tools/calculators",
  title: "Daily Calculators — EMI, GST, Discount, Fuel, Salary | SmartUtilitiesAI",
  loadComponent: () =>
    import("./pages/tools/calculators/calc-home.page").then((m) => m.CalcHomePage),
},

// ✅ Segment pages with slug
{
  path: "tools/calculators/finance",
  pathMatch: "full",
  redirectTo: "tools/calculators/finance/emi",
},
{
  path: "tools/calculators/finance/:slug",
  loadComponent: () =>
    import("./pages/tools/calculators/calc-finance/calc-finance.page").then((m) => m.CalcFinancePage),
},

{
  path: "tools/calculators/work",
  pathMatch: "full",
  redirectTo: "tools/calculators/work/salary",
},
{
  path: "tools/calculators/work/:slug",
  loadComponent: () =>
    import("./pages/tools/calculators/calc-work/calc-work.page").then((m) => m.CalcWorkPage),
},

{
  path: "tools/calculators/shopping",
  pathMatch: "full",
  redirectTo: "tools/calculators/shopping/discount",
},
{
  path: "tools/calculators/shopping/:slug",
  loadComponent: () =>
    import("./pages/tools/calculators/calc-shopping/calc-shopping.page").then((m) => m.CalcShoppingPage),
},
{
  path: "tools/dev-tools/favicon",
  loadComponent: () => import("./pages/dev-tools/favicon/favicon.page").then(m => m.FaviconGeneratorPage),
},
{
  path: "tools/dev-tools/logo-maker",
  loadComponent: () =>
    import("./pages/dev-tools/logo-maker/logo-maker.page").then((m) => m.LogoMakerPage),
},
{
  path: "tools/dev-tools/color-lab",
  loadComponent: () =>
    import("./pages/dev-tools/colors/color-lab.page").then((m) => m.ColorLabPage),
}
,
 {
    path: "tools/social",
    loadComponent: () =>
      import("./pages/tools/social/social-hub.page").then(m => m.SocialHubPage),
  },
  {
    path: "tools/social/:slug",
    loadComponent: () =>
      import("./pages/tools/social/social-detail.page").then(m => m.SocialDetailPage),
  },
// in your dev-tools routes
{
  path: 'dev-tools/sitemap-generator',
  loadComponent: () =>
    import('./pages/dev-tools/sitemap-generator/sitemap-generator.page').then(m => m.SitemapGeneratorPage),
}
,
// FILE: src/app/app.routes.ts (or tools.routes.ts where you register tool pages)

{
  path: 'tools/office-tools',
  title: 'Office & Productivity Conversions – SmartUtilitiesAI',
  children: [
    {
      path: '',
      loadComponent: () =>
        import('./pages/tools/office-tools/office-tools.page').then(m => m.OfficeToolsPage),
    },
    {
      path: 'csv-to-excel',
      loadComponent: () =>
        import('./pages/tools/office-tools/csv-to-excel/csv-to-excel.page').then(m => m.CsvToExcelPage),
    },

    // later: excel-to-csv, json-to-csv...
    // { path: 'excel-to-csv', loadComponent: () => import(...).then(m => m.ExcelToCsvPage) },

    { path: '**', redirectTo: '' },
  ],
},


// (optional) keep old detail route only if you still need it
// { path: "tools/calculators/:slug", loadComponent: ... },


      { path: "**", redirectTo: "" },
    ],
  },
];
