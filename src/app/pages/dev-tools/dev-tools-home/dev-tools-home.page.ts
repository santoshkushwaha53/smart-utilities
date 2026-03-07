/* =========================================================
   FILE: src/app/pages/dev-tools/dev-tools-home/dev-tools-home.page.ts
   (FULL REPLACE) — pro hub logic (search + tabs)
   ========================================================= */

import { CommonModule } from '@angular/common';
import { Component, ViewEncapsulation } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

type Accent = 'blue' | 'pink' | 'orange' | 'cyan' | 'purple' | 'green';
type DevCategory = 'Formatters' | 'Code' | 'Database' | 'Converters' | 'Validation' | 'SEO' | 'Design';

type IconKey =
  | 'format'
  | 'beautify'
  | 'db'
  | 'convert'
  | 'validation-lint'
  | 'handy'
  | 'favicon'
  | 'sitemap'
  | 'logo'
  | 'palette';

type HubCard = {
  id: string;
  title: string;
  desc: string;
  href: string;
  badge?: string;
  category: DevCategory;
  accent: Accent;
  icon: IconKey;
};

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './dev-tools-home.page.html',
  styleUrl: './dev-tools-home.page.scss',
  encapsulation: ViewEncapsulation.None,
})
export class DevToolsHomePage {
  q = '';
  selected: 'All' | DevCategory = 'All';

  cards: readonly HubCard[] = [
    {
      id: 'formatters',
      title: 'Data Formatters',
      badge: 'Popular',
      href: '/dev-tools/data-formatters',
      desc: 'JSON, XML, YAML, CSV table viewer, Markdown preview, and text cleaner.',
      icon: 'format',
      accent: 'blue',
      category: 'Formatters',
    },
    {
      id: 'beautifiers',
      title: 'Code Beautifiers',
      badge: 'Daily',
      href: '/dev-tools/code-beautifiers',
      desc: 'Beautify JS, TS, HTML, CSS, C#, Java, Python, and SQL styles.',
      icon: 'beautify',
      accent: 'purple',
      category: 'Code',
    },
    {
      id: 'db-tools',
      title: 'Database & Query Tools',
      badge: 'Pro',
      href: '/dev-tools/db-query/sql-beautifier',
      desc: 'SQL readability helpers, indentation, EXPLAIN helper and keyword highlighting.',
      icon: 'db',
      accent: 'cyan',
      category: 'Database',
    },
    {
      id: 'converters',
      title: 'Converters',
      badge: 'Most Used',
      href: '/dev-tools/converters',
      desc: 'Convert between formats for integrations (JSON↔XML, JSON↔YAML, CSV↔JSON).',
      icon: 'convert',
      accent: 'green',
      category: 'Converters',
    },
    {
      id: 'validation-lint',
      title: 'Validation & Lint',
      badge: 'Pro',
      href: '/dev-tools/validation-lint',
      desc: 'Validate inputs, show clear errors, and reduce failures before using payloads elsewhere.',
      icon: 'validation-lint',
      accent: 'orange',
      category: 'Validation',
    },
    {
      id: 'sitemap',
      title: 'Sitemap & Robots Generator',
      badge: 'SEO',
      href: '/dev-tools/sitemap-generator',
      desc: 'Generate sitemap.xml + robots.txt locally. Clean URLs, SEO tips + FAQ, AdSense-friendly.',
      icon: 'sitemap',
      accent: 'blue',
      category: 'SEO',
    },
    {
      id: 'favicon',
      title: 'Favicon & App Icons',
      badge: 'New',
      href: '/tools/dev-tools/favicon',
      desc: 'Generate favicon.ico + PNG set + Android (maskable) + iOS + manifest + copy-paste head tags.',
      icon: 'favicon',
      accent: 'pink',
      category: 'Design',
    },
    {
      id: 'logo-maker',
      title: 'Logo Maker',
      badge: 'New',
      href: '/tools/dev-tools/logo-maker',
      desc: 'Upload an image, generate a clean logo, export PNG/SVG locally.',
      icon: 'logo',
      accent: 'purple',
      category: 'Design',
    },
    {
      id: 'color-lab',
      title: 'Color Lab (Picker + Image Palette)',
      badge: 'Pro',
      href: '/tools/dev-tools/color-lab',
      desc: 'Pick HEX/RGB/HSL, extract palettes from images, contrast checks, export CSS/JSON — runs locally.',
      icon: 'palette',
      accent: 'cyan',
      category: 'Design',
    },
    {
  id: "emoji-categories-designer",
  title: "Emoji Categories Designer",
  badge: "Premium",
  href: "/dev-tools/emoji-categories-designer",
  desc: "Browse and design all emoji categories in one premium workspace for content, UI, and social use.",
  icon: "palette",
  accent: "pink",
  category: "Design",
}
  ];

  get categories(): Array<typeof this.selected> {
    return ['All', 'Formatters', 'Code', 'Database', 'Converters', 'Validation', 'SEO', 'Design'];
  }

  get filtered(): readonly HubCard[] {
    const q = this.q.trim().toLowerCase();

    return this.cards.filter((c) => {
      const matchCat = this.selected === 'All' || c.category === this.selected;

      const matchQ =
        !q ||
        (c.title + ' ' + c.desc + ' ' + (c.badge || '') + ' ' + c.category).toLowerCase().includes(q);

      return matchCat && matchQ;
    });
  }

  reset() {
    this.q = '';
    this.selected = 'All';
  }

  trackById(_: number, c: HubCard) {
    return c.id;
  }

  categoryEmoji(c: typeof this.selected): string {
    if (c === 'All') return '🎯';
    if (c === 'Formatters') return '📄';
    if (c === 'Code') return '🧩';
    if (c === 'Database') return '🗄️';
    if (c === 'Converters') return '🔄';
    if (c === 'Validation') return '✅';
    if (c === 'SEO') return '🧭';
    if (c === 'Design') return '🎨';
    return '•';
  }
}
