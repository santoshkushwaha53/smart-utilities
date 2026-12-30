/**
 * SEO Data Model — SmartUtilitiesAI
 *
 * These interfaces mirror the backend DB schema at api.smartutilitiesai.com.
 *
 * ─── SQL SCHEMA (PostgreSQL / Supabase) ────────────────────────────────────
 *
 * CREATE TABLE seo_pages (
 *   id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
 *   route_path       VARCHAR(500) NOT NULL UNIQUE,   -- e.g. "/private-messenger"
 *   title            VARCHAR(200),                   -- 50–60 chars optimal
 *   description      VARCHAR(500),                   -- 150–160 chars optimal
 *   canonical_path   VARCHAR(500),
 *   robots           VARCHAR(50)  DEFAULT 'index,follow',
 *   og_type          VARCHAR(50)  DEFAULT 'website',
 *   og_image         VARCHAR(500),
 *   og_image_width   INTEGER      DEFAULT 1200,
 *   og_image_height  INTEGER      DEFAULT 630,
 *   twitter_card     VARCHAR(50)  DEFAULT 'summary_large_image',
 *   twitter_site     VARCHAR(100),
 *   og_site_name     VARCHAR(100) DEFAULT 'SmartUtilitiesAI',
 *   json_ld          JSONB,
 *   is_active        BOOLEAN      DEFAULT true,
 *   created_at       TIMESTAMPTZ  DEFAULT NOW(),
 *   updated_at       TIMESTAMPTZ  DEFAULT NOW()
 * );
 *
 * CREATE INDEX idx_seo_route      ON seo_pages(route_path);
 * CREATE INDEX idx_seo_active     ON seo_pages(is_active) WHERE is_active = true;
 * CREATE INDEX idx_seo_updated    ON seo_pages(updated_at DESC);
 *
 * -- Auto-update updated_at on every row change
 * CREATE OR REPLACE FUNCTION set_updated_at()
 * RETURNS TRIGGER AS $$
 * BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
 * $$ LANGUAGE plpgsql;
 *
 * CREATE TRIGGER trg_seo_pages_updated
 *   BEFORE UPDATE ON seo_pages
 *   FOR EACH ROW EXECUTE FUNCTION set_updated_at();
 *
 * ─── REST API CONTRACT ──────────────────────────────────────────────────────
 *
 * GET    /api/seo/pages                  → SeoRecord[]
 * GET    /api/seo/pages?path=/foo        → SeoRecord | null
 * POST   /api/seo/pages                  → SeoRecord        (create)
 * PUT    /api/seo/pages/:id              → SeoRecord        (update)
 * DELETE /api/seo/pages/:id              → { success: true }
 * POST   /api/seo/pages/bulk-upsert      → SeoUpsertResult  (insert/update many)
 * POST   /api/seo/sitemap/regenerate     → { url: string }  (trigger rebuild)
 */

// ─── Core record (mirrors DB row) ──────────────────────────────────────────

export interface SeoRecord {
  id?: string;
  routePath: string;
  title: string;
  description: string;
  canonicalPath: string;
  robots: 'index,follow' | 'noindex,nofollow' | 'index,nofollow' | 'noindex,follow';
  ogType: string;
  ogImage: string;
  ogImageWidth: number;
  ogImageHeight: number;
  twitterCard: 'summary' | 'summary_large_image';
  twitterSite?: string;
  ogSiteName: string;
  jsonLd: Record<string, any> | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

// ─── API response wrappers ──────────────────────────────────────────────────

export interface SeoListResponse {
  data: SeoRecord[];
  total: number;
}

export interface SeoUpsertResult {
  inserted: number;
  updated: number;
  errors: string[];
}

// ─── Admin UI types ─────────────────────────────────────────────────────────

export type SeoStatus = 'complete' | 'partial' | 'missing';
export type SeoSource = 'api' | 'registry' | 'default';

/** A page entry for the admin route catalogue */
export interface SeoPageEntry {
  routePath: string;           // absolute path, e.g. "/private-messenger"
  defaultTitle: string;        // title from app.routes.ts
  module: SeoModule;           // grouping category
  sitemapPriority: number;     // 1.0 – 0.5
  isDynamic?: boolean;         // true for /:param routes
  record?: SeoRecord;          // loaded from API (if any)
  source: SeoSource;
  status: SeoStatus;
}

export interface SeoPageGroup {
  module: SeoModule;
  label: string;
  icon: string;
  pages: SeoPageEntry[];
}

// ─── Module taxonomy ────────────────────────────────────────────────────────

export type SeoModule =
  | 'home'
  | 'ai'
  | 'dev-tools'
  | 'image'
  | 'pdf'
  | 'qr'
  | 'calculators'
  | 'office'
  | 'audio-video'
  | 'file'
  | 'web'
  | 'security'
  | 'social'
  | 'communication'
  | 'student';

export const MODULE_META: Record<SeoModule, { label: string; icon: string }> = {
  'home':          { label: 'Home & Core',         icon: '🏠' },
  'ai':            { label: 'AI Tools',             icon: '🤖' },
  'dev-tools':     { label: 'Dev Tools',            icon: '⚙️' },
  'image':         { label: 'Image Tools',          icon: '🖼️' },
  'pdf':           { label: 'PDF Tools',            icon: '📄' },
  'qr':            { label: 'QR Tools',             icon: '📱' },
  'calculators':   { label: 'Calculators',          icon: '🧮' },
  'office':        { label: 'Office & Productivity',icon: '📊' },
  'audio-video':   { label: 'Audio & Video',        icon: '🎬' },
  'file':          { label: 'File Tools',           icon: '📁' },
  'web':           { label: 'Web & Network',        icon: '🌐' },
  'security':      { label: 'Security',             icon: '🔐' },
  'social':        { label: 'Social Tools',         icon: '📣' },
  'communication': { label: 'Communication',        icon: '💬' },
  'student':       { label: 'Student & Exam',       icon: '🎓' },
};

// ─── Master route catalogue (all pages) ─────────────────────────────────────
// Extracted from app.routes.ts — 121 routes across 15 modules.
// Used to seed the admin page and the database.

export const ROUTE_CATALOG: Omit<SeoPageEntry, 'record' | 'source' | 'status'>[] = [
  // Home & Core
  { routePath: '/',                   defaultTitle: 'SmartUtilities — Free Online Tools',            module: 'home',          sitemapPriority: 1.0 },
  { routePath: '/about',              defaultTitle: 'About — SmartUtilitiesAI',                      module: 'home',          sitemapPriority: 0.8 },
  { routePath: '/contact',            defaultTitle: 'Contact — SmartUtilities',                      module: 'home',          sitemapPriority: 0.7 },
  { routePath: '/pricing',            defaultTitle: 'Pricing — SmartUtilities',                      module: 'home',          sitemapPriority: 0.7 },
  { routePath: '/privacy-policy',     defaultTitle: 'Privacy Policy — SmartUtilities',               module: 'home',          sitemapPriority: 0.6 },
  { routePath: '/terms',              defaultTitle: 'Terms & Conditions — SmartUtilities',           module: 'home',          sitemapPriority: 0.6 },
  { routePath: '/learn-more',         defaultTitle: 'About SmartUtilitiesAI',                        module: 'home',          sitemapPriority: 0.7 },
  { routePath: '/tools',              defaultTitle: 'Explore All SmartUtilitiesAI Tools',            module: 'home',          sitemapPriority: 0.9 },
  { routePath: '/blog',               defaultTitle: 'Blog — SmartUtilitiesAI',                       module: 'home',          sitemapPriority: 0.8 },

  // AI Tools
  { routePath: '/ai-tools',                                 defaultTitle: 'AI Tools Hub',                                module: 'ai', sitemapPriority: 0.9 },
  { routePath: '/ai-tools/video-prompt-generator',          defaultTitle: 'AI Video Prompt Generator',                   module: 'ai', sitemapPriority: 0.8 },
  { routePath: '/ai-tools/image-prompt-generator',          defaultTitle: 'AI Image Prompt Generator',                   module: 'ai', sitemapPriority: 0.8 },
  { routePath: '/ai-tools/ai-social-post-caption-generator',defaultTitle: 'AI Social Caption Generator',                 module: 'ai', sitemapPriority: 0.8 },
  { routePath: '/ai-tools/ai-tool-finder',                  defaultTitle: 'AI Tool Finder',                              module: 'ai', sitemapPriority: 0.7 },

  // Dev Tools
  { routePath: '/dev-tools',                              defaultTitle: 'Dev Tools — SmartUtilities',                  module: 'dev-tools', sitemapPriority: 0.9 },
  { routePath: '/dev-tools/data-formatters/json',         defaultTitle: 'JSON Formatter',                              module: 'dev-tools', sitemapPriority: 0.8 },
  { routePath: '/dev-tools/data-formatters/yaml',         defaultTitle: 'YAML Formatter',                              module: 'dev-tools', sitemapPriority: 0.7 },
  { routePath: '/dev-tools/data-formatters/xml',          defaultTitle: 'XML Formatter',                               module: 'dev-tools', sitemapPriority: 0.7 },
  { routePath: '/dev-tools/data-formatters/csv',          defaultTitle: 'CSV Formatter',                               module: 'dev-tools', sitemapPriority: 0.7 },
  { routePath: '/dev-tools/code-beautifiers/js-formatter',defaultTitle: 'JavaScript Formatter',                        module: 'dev-tools', sitemapPriority: 0.7 },
  { routePath: '/dev-tools/code-beautifiers/css-formatter',defaultTitle: 'CSS Formatter',                              module: 'dev-tools', sitemapPriority: 0.7 },
  { routePath: '/dev-tools/code-beautifiers/html-formatter',defaultTitle: 'HTML Formatter',                            module: 'dev-tools', sitemapPriority: 0.7 },
  { routePath: '/dev-tools/db-query/sql-beautifier',      defaultTitle: 'SQL Beautifier',                              module: 'dev-tools', sitemapPriority: 0.7 },
  { routePath: '/dev-tools/db-query/postgresql-formatter',defaultTitle: 'PostgreSQL Formatter',                        module: 'dev-tools', sitemapPriority: 0.7 },
  { routePath: '/dev-tools/validation-lint',              defaultTitle: 'Validation & Lint Tools',                     module: 'dev-tools', sitemapPriority: 0.8 },
  { routePath: '/dev-tools/sitemap-generator',            defaultTitle: 'Sitemap Generator',                           module: 'dev-tools', sitemapPriority: 0.7 },
  { routePath: '/dev-tools/emoji-categories-designer',    defaultTitle: 'Emoji Categories Designer',                   module: 'dev-tools', sitemapPriority: 0.7 },
  { routePath: '/tools/dev-tools/device-preview',           defaultTitle: 'Device Preview',                              module: 'dev-tools', sitemapPriority: 0.7 },
  { routePath: '/tools/dev-tools/favicon',                defaultTitle: 'Favicon & App Icon Generator',                module: 'dev-tools', sitemapPriority: 0.7 },
  { routePath: '/tools/dev-tools/logo-maker',             defaultTitle: 'Logo Designer',                               module: 'dev-tools', sitemapPriority: 0.7 },
  { routePath: '/tools/dev-tools/color-lab',              defaultTitle: 'Color Lab',                                   module: 'dev-tools', sitemapPriority: 0.7 },
  { routePath: '/tools/hash-generator/sha256',            defaultTitle: 'SHA-256 Hash Generator',                      module: 'dev-tools', sitemapPriority: 0.7 },

  // Image Tools
  { routePath: '/tools/image-tools',                    defaultTitle: 'Image Tools Hub',                              module: 'image', sitemapPriority: 0.9 },
  { routePath: '/tools/image-tools/compress',           defaultTitle: 'Image Compressor',                             module: 'image', sitemapPriority: 0.8 },
  { routePath: '/tools/image-tools/crop',               defaultTitle: 'Image Cropper',                                module: 'image', sitemapPriority: 0.7 },
  { routePath: '/tools/image-tools/resize',             defaultTitle: 'Image Resizer',                                module: 'image', sitemapPriority: 0.7 },
  { routePath: '/tools/image-tools/convert',            defaultTitle: 'Image Converter',                              module: 'image', sitemapPriority: 0.7 },
  { routePath: '/tools/image-tools/passport-photo',     defaultTitle: 'Passport & ID Photo Maker',                    module: 'image', sitemapPriority: 0.8 },
  { routePath: '/tools/image-tools/photo-to-painting',  defaultTitle: 'Photo to Painting Portrait',                   module: 'image', sitemapPriority: 0.7 },
  { routePath: '/tools/image-tools/raw-processor',      defaultTitle: 'RAW Photo Processor',                          module: 'image', sitemapPriority: 0.7 },

  // PDF Tools
  { routePath: '/tools/pdf',                  defaultTitle: 'PDF Tools Hub',                                         module: 'pdf', sitemapPriority: 0.9 },
  { routePath: '/tools/pdf/compress',         defaultTitle: 'Compress PDF',                                          module: 'pdf', sitemapPriority: 0.8 },
  { routePath: '/tools/pdf/merge',            defaultTitle: 'Merge PDFs',                                            module: 'pdf', sitemapPriority: 0.8 },
  { routePath: '/tools/pdf/split',            defaultTitle: 'Split PDF',                                             module: 'pdf', sitemapPriority: 0.8 },
  { routePath: '/tools/pdf/unlock',           defaultTitle: 'Unlock PDF',                                            module: 'pdf', sitemapPriority: 0.8 },
  { routePath: '/tools/pdf/protect',          defaultTitle: 'Protect PDF',                                           module: 'pdf', sitemapPriority: 0.7 },
  { routePath: '/tools/pdf/rotate',           defaultTitle: 'Rotate PDF',                                            module: 'pdf', sitemapPriority: 0.7 },
  { routePath: '/tools/pdf/to-images',        defaultTitle: 'PDF to Images',                                         module: 'pdf', sitemapPriority: 0.7 },
  { routePath: '/tools/pdf/from-images',      defaultTitle: 'Images to PDF',                                         module: 'pdf', sitemapPriority: 0.7 },
  { routePath: '/tools/pdf/ocr',              defaultTitle: 'PDF OCR',                                               module: 'pdf', sitemapPriority: 0.7 },
  { routePath: '/tools/pdf/watermark',        defaultTitle: 'Watermark PDF',                                         module: 'pdf', sitemapPriority: 0.7 },
  { routePath: '/tools/pdf/remove-watermark', defaultTitle: 'Remove PDF Watermark',                                  module: 'pdf', sitemapPriority: 0.7 },
  { routePath: '/tools/pdf/pdf-to-word',      defaultTitle: 'PDF to Word',                                           module: 'pdf', sitemapPriority: 0.7 },
  { routePath: '/tools/pdf/word-to-pdf',      defaultTitle: 'Word to PDF',                                           module: 'pdf', sitemapPriority: 0.7 },
  { routePath: '/tools/pdf/highlight',        defaultTitle: 'Highlight PDF',                                         module: 'pdf', sitemapPriority: 0.6 },
  { routePath: '/tools/pdf/delete-pages',     defaultTitle: 'Delete PDF Pages',                                      module: 'pdf', sitemapPriority: 0.6 },
  { routePath: '/tools/pdf/reorder',          defaultTitle: 'Reorder PDF Pages',                                     module: 'pdf', sitemapPriority: 0.6 },

  // QR Tools
  { routePath: '/tools/qr',           defaultTitle: 'QR Code Generator Hub',                                        module: 'qr', sitemapPriority: 0.9 },
  { routePath: '/tools/qr/upi',       defaultTitle: 'UPI QR Code Generator',                                        module: 'qr', sitemapPriority: 0.8 },
  { routePath: '/tools/qr/wifi',      defaultTitle: 'Wi-Fi QR Code Generator',                                      module: 'qr', sitemapPriority: 0.8 },
  { routePath: '/tools/qr/whatsapp',  defaultTitle: 'WhatsApp QR Code Generator',                                   module: 'qr', sitemapPriority: 0.8 },
  { routePath: '/tools/qr/contact',   defaultTitle: 'vCard Contact QR Code',                                        module: 'qr', sitemapPriority: 0.7 },
  { routePath: '/tools/qr/location',  defaultTitle: 'Location QR Code Generator',                                   module: 'qr', sitemapPriority: 0.7 },
  { routePath: '/tools/qr/url',       defaultTitle: 'URL QR Code Generator',                                        module: 'qr', sitemapPriority: 0.7 },

  // Calculators
  { routePath: '/tools/calculators',                              defaultTitle: 'Daily Calculators Hub',                   module: 'calculators', sitemapPriority: 0.9 },
  { routePath: '/tools/calculators/finance/emi-calculator',      defaultTitle: 'EMI Calculator',                          module: 'calculators', sitemapPriority: 0.8 },
  { routePath: '/tools/calculators/finance/emi-car-loan',        defaultTitle: 'Car Loan EMI Calculator',                 module: 'calculators', sitemapPriority: 0.7 },
  { routePath: '/tools/calculators/finance/emi-home-loan',       defaultTitle: 'Home Loan EMI Calculator',                module: 'calculators', sitemapPriority: 0.7 },
  { routePath: '/tools/calculators/finance/loan-eligibility',    defaultTitle: 'Loan Eligibility Calculator',             module: 'calculators', sitemapPriority: 0.7 },
  { routePath: '/tools/calculators/finance/simple-interest',     defaultTitle: 'Simple Interest Calculator',              module: 'calculators', sitemapPriority: 0.7 },
  { routePath: '/tools/calculators/work/salary',                 defaultTitle: 'Salary Calculator',                       module: 'calculators', sitemapPriority: 0.7 },
  { routePath: '/tools/calculators/ctc-calculator',              defaultTitle: 'CTC Calculator',                          module: 'calculators', sitemapPriority: 0.8 },
  { routePath: '/tools/calculators/work/commute-cost',           defaultTitle: 'Commute Cost Calculator',                 module: 'calculators', sitemapPriority: 0.6 },
  { routePath: '/tools/calculators/work/income-tax',             defaultTitle: 'Income Tax Calculator',                   module: 'calculators', sitemapPriority: 0.7 },
  { routePath: '/tools/calculators/work/leave-encashment',       defaultTitle: 'Leave Encashment Calculator',             module: 'calculators', sitemapPriority: 0.6 },
  { routePath: '/tools/calculators/shopping/discount',           defaultTitle: 'Discount Calculator',                     module: 'calculators', sitemapPriority: 0.7 },

  // Office & Productivity
  { routePath: '/tools/office-tools',                    defaultTitle: 'Office & Productivity Tools',                  module: 'office', sitemapPriority: 0.9 },
  { routePath: '/tools/office-tools/csv-to-excel',       defaultTitle: 'CSV to Excel Converter',                      module: 'office', sitemapPriority: 0.7 },
  { routePath: '/tools/office-tools/json-to-csv',        defaultTitle: 'JSON to CSV Converter',                       module: 'office', sitemapPriority: 0.7 },
  { routePath: '/tools/office-tools/excel-to-csv',       defaultTitle: 'Excel to CSV Converter',                      module: 'office', sitemapPriority: 0.7 },
  { routePath: '/tools/office-tools/csv-to-json',        defaultTitle: 'CSV to JSON Converter',                       module: 'office', sitemapPriority: 0.7 },
  { routePath: '/tools/office-tools/html-to-pdf',        defaultTitle: 'HTML to PDF Converter',                       module: 'office', sitemapPriority: 0.7 },
  { routePath: '/tools/office-tools/xml-to-json',        defaultTitle: 'XML to JSON Converter',                       module: 'office', sitemapPriority: 0.7 },
  { routePath: '/tools/office-tools/markdown-to-html',   defaultTitle: 'Markdown to HTML Converter',                  module: 'office', sitemapPriority: 0.7 },
  { routePath: '/tools/office-tools/json-to-xml',        defaultTitle: 'JSON to XML Converter',                       module: 'office', sitemapPriority: 0.7 },
  { routePath: '/tools/office-tools/file-renaming',      defaultTitle: 'Batch File Renaming',                         module: 'office', sitemapPriority: 0.6 },
  { routePath: '/tools/office-tools/invoice-generator',  defaultTitle: 'Invoice Generator',                           module: 'office', sitemapPriority: 0.8 },
  { routePath: '/tools/office-tools/email-text-utils',   defaultTitle: 'Email & Text Utilities',                      module: 'office', sitemapPriority: 0.7 },
  { routePath: '/tools/office-tools/excel-append',       defaultTitle: 'Excel Sheet Appending',                       module: 'office', sitemapPriority: 0.6 },

  // Audio & Video
  { routePath: '/tools/audio-video-studio',                          defaultTitle: 'Audio + Video Studio',                module: 'audio-video', sitemapPriority: 0.9 },
  { routePath: '/tools/audio-video-studio/video-editor',             defaultTitle: 'Video Editor',                        module: 'audio-video', sitemapPriority: 0.8 },
  { routePath: '/tools/audio-video-studio/video-trim-split',         defaultTitle: 'Video Trim & Split',                  module: 'audio-video', sitemapPriority: 0.7 },
  { routePath: '/tools/audio-video-studio/video-converter',          defaultTitle: 'Video Converter',                     module: 'audio-video', sitemapPriority: 0.7 },
  { routePath: '/tools/audio-video-studio/audio-booster',            defaultTitle: 'Audio Booster',                       module: 'audio-video', sitemapPriority: 0.7 },
  { routePath: '/tools/audio-video-studio/extract-audio',            defaultTitle: 'Extract Audio from Video',            module: 'audio-video', sitemapPriority: 0.7 },
  { routePath: '/tools/audio-video-studio/merge-media',              defaultTitle: 'Merge Videos & Audio',                module: 'audio-video', sitemapPriority: 0.7 },
  { routePath: '/tools/audio-video-studio/gif-maker',                defaultTitle: 'GIF Maker',                           module: 'audio-video', sitemapPriority: 0.7 },
  { routePath: '/tools/audio-video-studio/convert-audio',            defaultTitle: 'Audio Converter',                     module: 'audio-video', sitemapPriority: 0.7 },
  { routePath: '/tools/audio-video-studio/thumbnail',                defaultTitle: 'Thumbnail Maker',                     module: 'audio-video', sitemapPriority: 0.7 },
  { routePath: '/tools/audio-video-studio/screen-recorder',          defaultTitle: 'Screen Recorder',                     module: 'audio-video', sitemapPriority: 0.7 },
  { routePath: '/tools/audio-video-studio/media-download-studio',    defaultTitle: 'Media Download Studio',               module: 'audio-video', sitemapPriority: 0.7 },

  // File Tools
  { routePath: '/tools/file-conversion',           defaultTitle: 'File Conversion Hub',                               module: 'file', sitemapPriority: 0.8 },
  { routePath: '/tools/file-comparator/text',      defaultTitle: 'Text File Comparator',                              module: 'file', sitemapPriority: 0.7 },
  { routePath: '/tools/local-share',               defaultTitle: 'Direct Device Share',                               module: 'file', sitemapPriority: 0.7 },

  // Web & Network
  { routePath: '/tools/web-trust',                            defaultTitle: 'Web Trust & Network Tools',               module: 'web', sitemapPriority: 0.9 },
  { routePath: '/tools/web-trust/internet-speed-test',        defaultTitle: 'Internet Speed Test',                     module: 'web', sitemapPriority: 0.8 },
  { routePath: '/tools/web-trust/website-safety-checker',     defaultTitle: 'Website Safety Checker',                  module: 'web', sitemapPriority: 0.8 },
  { routePath: '/tools/web-trust/device-security-check',      defaultTitle: 'Device Security & Browser Risk Check',    module: 'web', sitemapPriority: 0.7 },
  { routePath: '/tools/web-trust/device-system-assistant',    defaultTitle: 'Device System Assistant',                 module: 'web', sitemapPriority: 0.7 },
  { routePath: '/tools/web-trust/data-usage-calculator',      defaultTitle: 'Data Usage Calculator',                   module: 'web', sitemapPriority: 0.7 },

  // Security
  { routePath: '/tools/security/security-tools-home',  defaultTitle: 'Security Tools',                                module: 'security', sitemapPriority: 0.8 },
  { routePath: '/tools/security/password-safety-lab',  defaultTitle: 'Password Safety Lab',                           module: 'security', sitemapPriority: 0.7 },

  // Social Tools
  { routePath: '/tools/social',                       defaultTitle: 'Social Media Tools Hub',                         module: 'social', sitemapPriority: 0.8 },
  { routePath: '/tools/social/caption-generator',     defaultTitle: 'Social Caption Generator',                       module: 'social', sitemapPriority: 0.7 },
  { routePath: '/tools/social/viral-hook-generator',  defaultTitle: 'Viral Hook Generator',                           module: 'social', sitemapPriority: 0.7 },

  // Communication
  { routePath: '/private-messenger',    defaultTitle: 'Private Messenger — Secure Browser Chat',          module: 'communication', sitemapPriority: 0.8 },
  { routePath: '/live-camera-monitor',  defaultTitle: 'Live Camera Monitor',                               module: 'communication', sitemapPriority: 0.8 },

  // Student & Exam
  { routePath: '/tools/student-exam-helper', defaultTitle: 'All India Student Form & Exam Helper',         module: 'student', sitemapPriority: 0.8 },
];
