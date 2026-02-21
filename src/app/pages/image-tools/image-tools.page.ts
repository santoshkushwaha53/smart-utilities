import { CommonModule } from "@angular/common";
import { Component, ViewEncapsulation } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";
import { ThemeService } from "../../core/theme.service";

type Accent = "blue" | "pink" | "orange" | "cyan" | "purple" | "green";
type HubCategory =
  | "Image Editor"
  | "Compressor"
  | "Resize"
  | "Remove BG"
  | "Converter"
  | "Enhancer"
  | "Filters & Effects"
  | "Passport Photo"
  | "Bulk Tools"
  |"RAW Tools";

type SubTool = {
  id: string;
  title: string;
  path: string;
  desc?: string;
};

type ImgGroup = {
  id: string;
  title: string;
  desc: string;
  cta: string;
  primaryPath: string; // main landing page (or best matching tool route)
  accent: Accent;
  icon: "image" | "repeat" | "search" | "code" |"camera";
  badge?: "Most Used" | "Popular" | "New";
  category: HubCategory;
  items: SubTool[];
};

@Component({
  standalone: true,
  selector: "app-image-tools",
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./image-tools.page.html",
  styleUrl: "./image-tools.page.scss",
  encapsulation: ViewEncapsulation.None,
})
export class ImageToolsPage {
  theme: "dark" | "light" = "light";

  constructor(private themeService: ThemeService) {
    this.theme = this.themeService.current;
  }

  q = "";
  selected: HubCategory | "All" = "All";

  // ✅ 9 premium groups, each with sub-tools as chips
  groups: ImgGroup[] = [
    {
      id: "image-editor",
      title: "Image Editor",
      desc: "All-in-one editing: crop, rotate, flip, add text, and quick fixes.",
      cta: "Open editor",
      primaryPath: "/tools/image-tools/crop", // (later you can change to /tools/image-tools/image-editor)
      accent: "blue",
      icon: "image",
      badge: "Most Used",
      category: "Image Editor",
      items: [
        { id: "crop", title: "Crop", path: "/tools/image-tools/crop" },
        { id: "rotate", title: "Rotate", path: "/tools/image-tools/rotate-image" },
        { id: "flip", title: "Flip", path: "/tools/image-tools/flip-image" },
        { id: "add-text", title: "Add Text", path: "/tools/image-tools/add-text" },
        { id: "blur", title: "Blur", path: "/tools/image-tools/blur-image" },
      ],
    },

 {
  id: "compressor",
  title: "Compress Image",
  desc: "Reduce file size without ruining quality. Great for web, WhatsApp, email.",
  cta: "Compress now",
  primaryPath: "/tools/image-tools/image-compressor", // ✅ FIXED
  accent: "green",
  icon: "repeat",
  badge: "Most Used",
  category: "Compressor",
  items: [
    { id: "compress", title: "Compressor", path: "/tools/image-tools/image-compressor" }, // ✅ FIXED
    { id: "to-webp", title: "To WebP", path: "/tools/image-tools/to-webp" },
  ],
},


  {
  id: "resize",
  title: "Resize Image",
  desc: "Resize to exact width/height with aspect lock. Social + documents ready.",
  cta: "Resize now",
  primaryPath: "/tools/image-tools/resize-image/custom",
  accent: "green",
  icon: "repeat",
  badge: "Popular",
  category: "Resize",
  items: [
    { id: "resize", title: "Resize", path: "/tools/image-tools/resize-image/custom" },
    { id: "instagram", title: "Instagram", path: "/tools/image-tools/resize-image/ig-square" },
    { id: "a4", title: "A4 Print", path: "/tools/image-tools/resize-image/a4-300" },
    { id: "crop", title: "Crop", path: "/tools/image-tools/crop" },
  ],
},


   {
  id: "remove-bg",
  title: "Remove Background",
  desc: "Remove background instantly for profile photos and product images.",
  cta: "Remove BG",
  primaryPath: "/tools/image-tools/remove-background/remove-bg",
  accent: "purple",
  icon: "image",
  badge: "Popular",
  category: "Remove BG",
  items: [
    { id: "remove-bg", title: "Remove BG", path: "/tools/image-tools/remove-background/remove-bg" },
    { id: "blur-bg", title: "Blur Background", path: "/tools/image-tools/remove-background/blur-bg" },
  ],
}
,
{
  id: "converter",
  title: "Image Converter",
  desc: "Convert between JPG, PNG, WebP, AVIF, GIF, BMP, ICO and more — including batch conversions.",
  cta: "Convert images",
  primaryPath: "/tools/image-tools/jpg-to-png",
  accent: "pink",
  icon: "repeat",
  badge: "Popular",
  category: "Converter",
  items: [
    // ✅ Popular
    { id: "jpg-png", title: "JPG→PNG", path: "/tools/image-tools/jpg-to-png" },
    { id: "png-jpg", title: "PNG→JPG", path: "/tools/image-tools/png-to-jpg" },
    { id: "to-webp", title: "To WebP", path: "/tools/image-tools/to-webp" },
    { id: "to-avif", title: "To AVIF", path: "/tools/image-tools/to-avif" },
    { id: "create-gif", title: "Create GIF", path: "/tools/image-tools/create-gif" },

    // ✅ To… (export)
    { id: "to-jpg", title: "To JPG", path: "/tools/image-tools/to-jpg" },
    { id: "to-png", title: "To PNG", path: "/tools/image-tools/to-png" },
    { id: "to-bmp", title: "To BMP", path: "/tools/image-tools/to-bmp" },
    { id: "to-ico", title: "To ICO (Favicon)", path: "/tools/image-tools/to-ico" },
    { id: "to-gif", title: "To GIF", path: "/tools/image-tools/to-gif" },

    // ✅ From… (specific conversions)
    { id: "webp-png", title: "WebP→PNG", path: "/tools/image-tools/webp-to-png" },
    { id: "webp-jpg", title: "WebP→JPG", path: "/tools/image-tools/webp-to-jpg" },
    { id: "avif-jpg", title: "AVIF→JPG", path: "/tools/image-tools/avif-to-jpg" },
    { id: "avif-png", title: "AVIF→PNG", path: "/tools/image-tools/avif-to-png" },
    { id: "gif-png", title: "GIF→PNG (Frames)", path: "/tools/image-tools/gif-to-png" },

    // ✅ Web / pro workflows
    { id: "png-webp", title: "PNG→WebP", path: "/tools/image-tools/png-to-webp" },
    { id: "jpg-webp", title: "JPG→WebP", path: "/tools/image-tools/jpg-to-webp" },
    { id: "png-avif", title: "PNG→AVIF", path: "/tools/image-tools/png-to-avif" },
    { id: "jpg-avif", title: "JPG→AVIF", path: "/tools/image-tools/jpg-to-avif" },

    // ✅ Special
    { id: "heic-jpg", title: "HEIC→JPG", path: "/tools/image-tools/heic-to-jpg" },
  ],
},


    {
      id: "enhancer",
      title: "Photo Enhancer",
      desc: "Improve clarity and lighting: denoise, sharpen, adjust colors and exposure.",
      cta: "Enhance photo",
      primaryPath: "/tools/image-tools/sharpen-image",
      accent: "cyan",
      icon: "image",
      category: "Enhancer",
      items: [
        { id: "sharpen", title: "Sharpen", path: "/tools/image-tools/sharpen-image" },
        { id: "denoise", title: "Denoise", path: "/tools/image-tools/denoise-image" },
        { id: "bright", title: "Brightness", path: "/tools/image-tools/brightness-contrast" },
        { id: "colors", title: "Adjust Colors", path: "/tools/image-tools/adjust-colors" },
        { id: "shadows", title: "Shadows/Highlights", path: "/tools/image-tools/shadows-highlights" },
        { id: "upscale", title: "Upscale", path: "/tools/image-tools/upscale-image" },
      ],
    },

    {
      id: "filters",
      title: "Filters & Effects",
      desc: "Creative looks and quick styles: grayscale, sepia, pixelate, vignette and more.",
      cta: "Apply effects",
      primaryPath: "/tools/image-tools/grayscale",
      accent: "purple",
      icon: "image",
      category: "Filters & Effects",
      items: [
        { id: "grayscale", title: "Grayscale", path: "/tools/image-tools/grayscale" },
        { id: "sepia", title: "Sepia", path: "/tools/image-tools/sepia-tone" },
        { id: "invert", title: "Invert", path: "/tools/image-tools/invert-colors" },
        { id: "posterize", title: "Posterize", path: "/tools/image-tools/posterize" },
        { id: "vignette", title: "Vignette", path: "/tools/image-tools/vignette-effect" },
        { id: "pixelate", title: "Pixelate", path: "/tools/image-tools/pixelate-image" },
        { id: "edge", title: "Edges", path: "/tools/image-tools/edge-detection" },
      ],
    },

    {
      id: "passport",
      title: "Passport Photo Maker",
      desc: "Create passport/ID photos with perfect size and background guidance.",
      cta: "Make passport photo",
      primaryPath: "/tools/image-tools/passport-photo", // change later to your passport page route
      accent: "blue",
      icon: "search",
      badge: "New",
      category: "Passport Photo",
      items: [
        { id: "passport-crop", title: "Passport Crop", path: "/tools/image-tools/crop" },
        { id: "remove-bg", title: "Remove BG", path: "/tools/image-tools/remove-bg" },
        { id: "resize", title: "Resize", path: "/tools/image-tools/resize-image" },
      ],
    },
{
  id: "raw-processor",
  title: "RAW Photo Processor",
  desc: "Convert DSLR/Pro camera RAW photos to JPG/PNG/WebP, add watermark, and control quality — 100% local in your browser (no uploads).",
  cta: "Process RAW photos",
  primaryPath: "/tools/image-tools/raw-processor",
  accent: "cyan",
  icon: "camera",
  badge: "New",
  category: "RAW Tools",
  items: [
    { id: "raw-upload", title: "Add Photos (Batch)", path: "/tools/image-tools/raw-processor#upload" },
    { id: "raw-format", title: "Convert Format (JPG/PNG/WebP)", path: "/tools/image-tools/raw-processor#format" },
    { id: "raw-quality", title: "Quality Control", path: "/tools/image-tools/raw-processor#quality" },
    { id: "raw-watermark", title: "Watermark (Text/Image)", path: "/tools/image-tools/raw-processor#watermark" },
    { id: "raw-preview", title: "Preview Before/After", path: "/tools/image-tools/raw-processor#preview" },
    { id: "raw-export", title: "Download / ZIP Export", path: "/tools/image-tools/raw-processor#export" },
  ],
},
    {
      id: "bulk-tools",
      title: "Bulk Image Tools",
      desc: "Process many images at once: batch convert and (future) batch resize/rename.",
      cta: "Open bulk tools",
      primaryPath: "/tools/image-tools/batch-convert",
      accent: "purple",
      icon: "repeat",
      category: "Bulk Tools",
      items: [
        { id: "batch-convert", title: "Batch Convert", path: "/tools/image-tools/batch-convert" },
        { id: "gif", title: "Create GIF", path: "/tools/image-tools/create-gif" },
      ],
    },
  ];

  get categories(): Array<typeof this.selected> {
    return [
      "All",
      "Image Editor",
      "Compressor",
      "Resize",
      "Remove BG",
      "Converter",
      "Enhancer",
      "Filters & Effects",
      "Passport Photo",
      "Bulk Tools",
    ];
  }

  get filtered(): ImgGroup[] {
    const q = this.q.trim().toLowerCase();

    return this.groups.filter((g) => {
      const matchCat = this.selected === "All" || g.category === this.selected;

      const matchQ =
        !q ||
        g.title.toLowerCase().includes(q) ||
        g.desc.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q) ||
        g.items.some((s) => s.title.toLowerCase().includes(q) || (s.desc || "").toLowerCase().includes(q));

      return matchCat && matchQ;
    });
  }

  reset() {
    this.q = "";
    this.selected = "All";
  }

  trackById(_: number, g: ImgGroup) {
    return g.id;
  }

  categoryEmoji(c: typeof this.selected): string {
    if (c === "All") return "🎯";
    if (c === "Image Editor") return "🎨";
    if (c === "Compressor") return "🗜️";
    if (c === "Resize") return "📐";
    if (c === "Remove BG") return "🧼";
    if (c === "Converter") return "🔄";
    if (c === "Enhancer") return "✨";
    if (c === "Filters & Effects") return "🌈";
    if (c === "Passport Photo") return "🪪";
    if (c === "Bulk Tools") return "📦";
    return "•";
  }
}
