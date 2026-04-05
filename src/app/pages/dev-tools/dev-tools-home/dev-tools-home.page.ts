import { CommonModule } from '@angular/common';
import { Component, HostListener, OnInit, ViewEncapsulation } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

type Accent = 'blue' | 'pink' | 'orange' | 'cyan' | 'purple' | 'green';
type DevCategory =
  | 'Formatters'
  | 'Code'
  | 'Database'
  | 'Converters'
  | 'Validation'
  | 'SEO'
  | 'Design';

type ViewMode = 'card' | 'list';

type IconKey =
  | 'format'
  | 'beautify'
  | 'db'
  | 'convert'
  | 'validate'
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
export class DevToolsHomePage implements OnInit {
  q = '';
  selected: 'All' | DevCategory = 'All';
  viewMode: ViewMode = 'card';
  isMobile = false;

  readonly cards: readonly HubCard[] = [
    {
      id: 'formatters',
      title: 'Data Formatters',
      badge: 'Popular',
      href: '/dev-tools/data-formatters',
      desc: 'JSON, XML, YAML, CSV viewer, Markdown preview, and text cleanup tools.',
      icon: 'format',
      accent: 'blue',
      category: 'Formatters',
    },
    {
      id: 'beautifiers',
      title: 'Code Beautifiers',
      badge: 'Daily',
      href: '/dev-tools/code-beautifiers',
      desc: 'Beautify JS, TS, HTML, CSS, SQL, C#, Java, Python, and more.',
      icon: 'beautify',
      accent: 'purple',
      category: 'Code',
    },
    {
      id: 'db-tools',
      title: 'Database & Query Tools',
      badge: 'Pro',
      href: '/dev-tools/db-query/sql-beautifier',
      desc: 'SQL readability helpers, query cleanup, formatting, and productivity utilities.',
      icon: 'db',
      accent: 'cyan',
      category: 'Database',
    },
    {
      id: 'converters',
      title: 'Converters',
      badge: 'Most Used',
      href: '/dev-tools/converters',
      desc: 'Convert JSON, XML, YAML, CSV, Base64, and other common dev formats.',
      icon: 'convert',
      accent: 'green',
      category: 'Converters',
    },
    {
      id: 'validation-lint',
      title: 'Validation & Lint',
      badge: 'Pro',
      href: '/dev-tools/validation-lint',
      desc: 'Validate payloads, find input errors, and reduce issues before integration.',
      icon: 'validate',
      accent: 'orange',
      category: 'Validation',
    },
    {
      id: 'sitemap',
      title: 'Sitemap & Robots Generator',
      badge: 'SEO',
      href: '/dev-tools/sitemap-generator',
      desc: 'Generate sitemap.xml and robots.txt locally with clean URL-ready output.',
      icon: 'sitemap',
      accent: 'blue',
      category: 'SEO',
    },
    {
      id: 'favicon',
      title: 'Favicon & App Icons',
      badge: 'New',
      href: '/tools/dev-tools/favicon',
      desc: 'Create favicon sets, app icons, manifest-ready exports, and head tags.',
      icon: 'favicon',
      accent: 'pink',
      category: 'Design',
    },
    {
      id: 'logo-maker',
      title: 'Logo Maker',
      badge: 'New',
      href: '/tools/dev-tools/logo-maker',
      desc: 'Design simple logos, preview instantly, and export PNG or SVG locally.',
      icon: 'logo',
      accent: 'purple',
      category: 'Design',
    },
    {
      id: 'color-lab',
      title: 'Color Lab',
      badge: 'Pro',
      href: '/tools/dev-tools/color-lab',
      desc: 'Pick colors, generate palettes, test contrast, and export CSS tokens.',
      icon: 'palette',
      accent: 'cyan',
      category: 'Design',
    },
    {
      id: 'emoji-categories-designer',
      title: 'Emoji Categories Designer',
      badge: 'Premium',
      href: '/dev-tools/emoji-categories-designer',
      desc: 'Browse and organize emoji categories for UI, social, content, and branding.',
      icon: 'palette',
      accent: 'pink',
      category: 'Design',
    },
  {
  id: 'file-seeker-pro',
  title: 'FileSeeker Pro',
  badge: 'New',
  href: '/dev-tools/file-seeker-pro',
  desc: 'Search keywords across folders or selected files locally, with match counts, line previews, regex, and CSV export.',
  icon: 'handy',
  accent: 'cyan',
  category: 'Code',
},
  ];

  ngOnInit(): void {
    this.updateViewportMode();
  }

  @HostListener('window:resize')
  onResize(): void {
    this.updateViewportMode();
  }

  private updateViewportMode(): void {
    this.isMobile = typeof window !== 'undefined' ? window.innerWidth <= 720 : false;

    if (this.isMobile && this.viewMode !== 'list') {
      this.viewMode = 'list';
      return;
    }

    if (!this.isMobile && this.viewMode !== 'card' && this.viewMode !== 'list') {
      this.viewMode = 'card';
    }

    if (!this.isMobile && this.viewMode === 'list') {
      return;
    }

    if (!this.isMobile && this.viewMode !== 'card') {
      this.viewMode = 'card';
    }
  }

  setView(mode: ViewMode): void {
    this.viewMode = mode;
  }

  get categories(): Array<'All' | DevCategory> {
    return ['All', 'Formatters', 'Code', 'Database', 'Converters', 'Validation', 'SEO', 'Design'];
  }

  get filtered(): readonly HubCard[] {
    const query = this.q.trim().toLowerCase();

    return this.cards.filter((c) => {
      const matchCat = this.selected === 'All' || c.category === this.selected;
      const haystack = `${c.title} ${c.desc} ${c.badge ?? ''} ${c.category}`.toLowerCase();
      const matchQ = !query || haystack.includes(query);
      return matchCat && matchQ;
    });
  }

  get totalTools(): number {
    return this.cards.length;
  }

  get visibleTools(): number {
    return this.filtered.length;
  }

  reset(): void {
    this.q = '';
    this.selected = 'All';
    this.viewMode = this.isMobile ? 'list' : 'card';
  }

  trackById(_: number, c: HubCard): string {
    return c.id;
  }

  categoryEmoji(c: 'All' | DevCategory): string {
    if (c === 'All') return '✨';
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