import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ToolShellComponent } from '../shared/tool-shell.component';

type Card = {
  title: string;
  desc: string;
  href: string;
  badge: string;
icon: 'format' | 'beautify' | 'db' | 'convert' | 'validate' | 'handy' | 'favicon' | 'sitemap';


};

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, ToolShellComponent],
  templateUrl: './dev-tools-home.page.html',
  styleUrl: './dev-tools-home.page.scss',
})
export class DevToolsHomePage {
  q = '';

  cards: readonly Card[] = [
  { title: 'Data Formatters', badge: 'Popular', href: '/dev-tools/data-formatters', desc: 'JSON, XML, YAML, CSV table viewer, Markdown preview, and text cleaner.', icon: 'format' },
  { title: 'Code Beautifiers', badge: 'Daily', href: '/dev-tools/code-beautifiers', desc: 'Beautify JS, TS, HTML, CSS, C#, Java, Python, and SQL styles.', icon: 'beautify' },

  {
    title: 'Database & Query Tools',
    badge: 'Pro',
    href: '/dev-tools/db-query/sql-beautifier',
    desc: 'SQL readability helpers, indentation, EXPLAIN helper and keyword highlighting.',
    icon: 'db'
  },

  {
    title: "Sitemap & Robots Generator",
    badge: "SEO",
    href: "/dev-tools/sitemap-generator",
    desc: "Generate sitemap.xml + robots.txt locally. Clean URLs, SEO tips + FAQ, AdSense-friendly.",
    icon: "sitemap"
  },

  {
    title: 'Favicon & App Icons',
    badge: 'New',
    href: '/tools/dev-tools/favicon',
    desc: 'Generate favicon.ico + PNG set + Android (maskable) + iOS (apple-touch-icon) + manifest + copy-paste head tags.',
    icon: 'handy'
  },

  {
    title: "Logo Maker",
    badge: "New",
    href: "/tools/dev-tools/logo-maker",
    desc: "Upload an image, generate a clean logo, export PNG/SVG locally.",
    icon: "handy"
  },

  {
    title: "Color Lab (Picker + Image Palette)",
    badge: "Pro",
    href: "/tools/dev-tools/color-lab",
    desc: "Pick HEX/RGB/HSL, upload image to extract palette, eyedropper, contrast checks, export CSS/JSON — runs locally.",
    icon: "handy"
  },
];


  get filtered(): readonly Card[] {
    const q = this.q.trim().toLowerCase();
    if (!q) return this.cards;
    return this.cards.filter(c =>
      (c.title + ' ' + c.desc + ' ' + c.badge).toLowerCase().includes(q)
    );
  }
}
