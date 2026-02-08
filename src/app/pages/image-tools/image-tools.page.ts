import { CommonModule } from '@angular/common';
import { Component,ViewEncapsulation } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { ThemeService, AppTheme } from "../../core/theme.service";

type Accent = 'blue'|'pink'|'orange'|'cyan'|'purple'|'green';

type ImgTool = {
  title: string;
  desc: string;
  cta: string;
  path: string;
  accent: Accent;
  icon: 'image'|'repeat'|'search'|'code';
  badge?: 'Most Used' | 'Popular' | 'New';
  category: 'Compress & Resize' | 'Edit' | 'Convert' | 'PDF' | 'Metadata' | 'Developer' | 'Social';
};

@Component({
  standalone: true,
  selector: 'app-image-tools',
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './image-tools.page.html',
  styleUrl: './image-tools.page.scss',
  encapsulation: ViewEncapsulation.None,
})
export class ImageToolsPage {
  theme: 'dark' | 'light' = (localStorage.getItem('theme') as any) || 'light';
constructor(
  private themeService: ThemeService,
  // ... your other injections
) {
  // SSR-safe: ThemeService already guards localStorage
  this.theme = this.themeService.current;
}

  q = '';
  selected: ImgTool['category'] | 'All' = 'All';

  tools: ImgTool[] = [
    {
      title: 'Image Compressor',
      desc: 'Reduce file size with quality slider + before/after preview.',
      cta: 'Open Compressor  ›',
      path: '/tools/image-tools/compress',
      accent: 'pink',
      icon: 'repeat',
      badge: 'Most Used',
      category: 'Compress & Resize',
    },
    {
      title: 'Image Resizer',
      desc: 'Resize by px or %, keep aspect ratio, export fast.',
      cta: 'Open Resizer  ›',
      path: '/tools/image-tools/resize',
      accent: 'purple',
      icon: 'repeat',
      badge: 'Popular',
      category: 'Compress & Resize',
    },
    {
      title: 'Crop & Rotate',
      desc: 'Crop presets (1:1, 16:9, 4:5) + rotate/flip.',
      cta: 'Open Crop Tool  ›',
      path: '/tools/image-tools/crop',
      accent: 'blue',
      icon: 'image',
      category: 'Edit',
    },
    {
  title: 'Passport & ID Photo',
  desc: 'Make passport/registry photos with ready presets (35×45mm, 2×2) — no uploads.',
  cta: 'Open Passport Tool  ›',
  path: '/tools/image-tools/passport-photo',
  accent: 'green',
  icon: 'image',
  badge: 'New',
  category: 'Edit',
},
{
  title: 'Format Converter',
  desc: 'Convert PNG/JPG/WEBP (HEIC later).',
  cta: 'Open Converter  ›',
  path: '/tools/image-tools/convert',
  accent: 'orange',
  icon: 'repeat',
  badge: 'Popular',
  category: 'Convert',
},

    // {
    //   title: 'Watermark / Add Text',
    //   desc: 'Add text or logo watermark with opacity and position.',
    //   cta: 'Open Watermark  ›',
    //   path: '/tools/image-tools/watermark',
    //   accent: 'cyan',
    //   icon: 'image',
    //   badge: 'Popular',
    //   category: 'Edit',
    // },
    // {
    //   title: 'Filters & Enhance',
    //   desc: 'Brightness/contrast, grayscale, blur/sharpen, quick presets.',
    //   cta: 'Open Filters  ›',
    //   path: '/tools/image-tools/filters',
    //   accent: 'green',
    //   icon: 'image',
    //   category: 'Edit',
    // },
    // {
    //   title: 'Format Converter',
    //   desc: 'Convert PNG/JPG/WEBP (HEIC later).',
    //   cta: 'Open Converter  ›',
    //   path: '/tools/image-tools/convert',
    //   accent: 'orange',
    //   icon: 'repeat',
    //   badge: 'Popular',
    //   category: 'Convert',
    // },
    // {
    //   title: 'Images → PDF',
    //   desc: 'Merge images into one PDF and reorder pages.',
    //   cta: 'Open Images→PDF  ›',
    //   path: '/tools/image-tools/images-to-pdf',
    //   accent: 'purple',
    //   icon: 'repeat',
    //   badge: 'Popular',
    //   category: 'PDF',
    // },
    // {
    //   title: 'EXIF / Metadata Viewer',
    //   desc: 'Resolution, DPI, camera info, EXIF (remove metadata later).',
    //   cta: 'Open Metadata  ›',
    //   path: '/tools/image-tools/metadata',
    //   accent: 'blue',
    //   icon: 'search',
    //   category: 'Metadata',
    // },
    // {
    //   title: 'Image ↔ Base64',
    //   desc: 'Encode/decode base64 with copy button.',
    //   cta: 'Open Base64 Tool  ›',
    //   path: '/tools/image-tools/base64',
    //   accent: 'green',
    //   icon: 'code',
    //   category: 'Developer',
    // },
  ];

  get categories(): Array<typeof this.selected> {
    const set = new Set(this.tools.map(t => t.category));
    return ['All', ...Array.from(set)];
  }

  get filtered(): ImgTool[] {
    const q = this.q.trim().toLowerCase();
    return this.tools.filter(t => {
      const matchQ =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.desc.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q);

      const matchCat = this.selected === 'All' || t.category === this.selected;
      return matchQ && matchCat;
    });
  }

  reset() {
    this.q = '';
    this.selected = 'All';
  }



  }

