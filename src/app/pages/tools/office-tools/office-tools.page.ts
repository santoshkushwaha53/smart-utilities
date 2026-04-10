/* =========================================================
   FILE: src/app/pages/tools/office-tools/office-tools.page.ts
   (FULL REPLACE) — Premium hub logic (clean + aligned)
   ========================================================= */

import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

type SegKey = 'data' | 'docs' | 'forAnalysts' | 'forDevs';

type ToolIcon =
  | 'csv'
  | 'excel'
  | 'json'
  | 'xml'
  | 'md'
  | 'html'
  | 'pdf'
  | 'rename'
  | 'invoice'
  | 'email';

type ToolCard = {
  title: string;
  desc: string;
  href: string;
  badge?: string;
  icon: ToolIcon;
  tags: string[];
};

type Accent = 'blue' | 'pink' | 'orange' | 'cyan' | 'purple' | 'green';

type SegItem = {
  key: SegKey;
  label: string;
  icon: string;
  blurb: string;
};

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './office-tools.page.html',
  styleUrl: './office-tools.page.scss',
})
export class OfficeToolsPage {
  readonly brand = 'SmartUtilitiesAI';
  readonly privacyLine = 'Runs locally in your browser — no uploads, privacy-first.';
  readonly adsenseSafeNote = 'Educational & productivity tools only. No professional advice.';
  readonly lastUpdated = 'March 18, 2026';

  q = '';

  readonly segs: readonly SegItem[] = [
    {
      key: 'data',
      label: 'Data Conversions',
      icon: '⌗',
      blurb: 'CSV, Excel, JSON and XML conversions for office + analytics.',
    },
    {
      key: 'docs',
      label: 'Document Conversions',
      icon: '▣',
      blurb: 'Markdown, HTML and PDF conversions for docs and sharing.',
    },
    {
      key: 'forAnalysts',
      label: 'For Analysts',
      icon: '▦',
      blurb: 'Clean tables, imports/exports, quick reporting flows.',
    },
    {
      key: 'forDevs',
      label: 'For Developers',
      icon: '⌘',
      blurb: 'APIs, payloads, schema-like transforms and data prep.',
    },
  ] as const;

  readonly activeSeg = signal<SegKey>('data');

  readonly featured: readonly ToolCard[] = [
    {
      title: 'CSV → Excel',
      desc: 'Convert CSV to XLSX with headers and clean sheets — ideal for sharing and reporting.',
      href: '/tools/office-tools/csv-to-excel',
      badge: 'Most used',
      icon: 'excel',
      tags: ['CSV', 'Excel', 'XLSX'],
    },
    {
      title: 'Excel → CSV',
      desc: 'Export XLSX sheet to CSV (comma/semicolon), ready for uploads and pipelines.',
      href: '/tools/office-tools/excel-to-csv',
      badge: 'Most used',
      icon: 'csv',
      tags: ['Excel', 'CSV'],
    },
    {
      title: 'Clean My Excel Sheet',
      desc: 'Remove duplicates, fix headers, trim whitespace, and clean blank rows or columns.',
      href: '/tools/office-tools/clean-excel',
      badge: 'New',
      icon: 'excel',
      tags: ['Excel', 'Clean', 'Duplicates'],
    },
    {
      title: 'Clean Bank Statement Excel',
      desc: 'Standardize dates, detect debit/credit, categorize expenses, and export a polished bank ledger.',
      href: '/tools/office-tools/clean-bank-statement',
      badge: 'Finance',
      icon: 'excel',
      tags: ['Bank', 'Excel', 'Finance', 'Accounting'],
    },
    {
      title: 'JSON → CSV',
      desc: 'Flatten JSON arrays/objects into table columns for Excel and BI tools.',
      href: '/tools/office-tools/json-to-csv',
      badge: 'Featured',
      icon: 'json',
      tags: ['JSON', 'CSV'],
    },
    {
      title: 'CSV → JSON',
      desc: 'Convert rows into JSON objects using the header row as keys.',
      href: '/tools/office-tools/csv-to-json',
      badge: 'Featured',
      icon: 'json',
      tags: ['CSV', 'JSON'],
    },
    {
      title: 'XML → JSON',
      desc: 'Convert XML to JSON with safe node handling for integrations and legacy data.',
      href: '/tools/office-tools/xml-to-json',
      badge: 'Legacy',
      icon: 'xml',
      tags: ['XML', 'JSON'],
    },
    {
      title: 'JSON → XML',
      desc: 'Convert JSON to XML with configurable root node for integrations.',
      href: '/tools/office-tools/json-to-xml',
      badge: 'Legacy',
      icon: 'xml',
      tags: ['JSON', 'XML'],
    },
    {
      title: 'Markdown → HTML',
      desc: 'Convert Markdown into clean HTML for docs, wikis, blogs and emails.',
      href: '/tools/office-tools/markdown-to-html',
      badge: 'Docs',
      icon: 'md',
      tags: ['Markdown', 'HTML'],
    },
    {
      title: 'HTML → PDF',
      desc: 'Export HTML into a shareable PDF for offline viewing and archiving.',
      href: '/tools/office-tools/html-to-pdf',
      badge: 'Share',
      icon: 'pdf',
      tags: ['HTML', 'PDF'],
    },
    {
      title: 'File Renaming (Batch)',
      desc: 'Rename multiple files locally — patterns, numbering, find/replace, download as ZIP.',
      href: '/tools/office-tools/file-renaming',
      badge: 'Batch',
      icon: 'rename',
      tags: ['Files', 'ZIP', 'Batch'],
    },
    {
      title: 'Invoice Generator',
      desc: 'Create professional invoices locally — items, taxes, discounts, print or save as PDF.',
      href: '/tools/office-tools/invoice-generator',
      badge: 'Pro',
      icon: 'invoice',
      tags: ['Invoice', 'PDF', 'Print', 'GST/VAT', 'Billing', 'Offline'],
    },
    {
      title: 'Email & Text Utilities',
      desc: 'Templates, signatures, formatter, case converter, and bulk replace — all local.',
      href: '/tools/office-tools/email-text-utils',
      badge: 'Office',
      icon: 'email',
      tags: ['Email', 'Text', 'Office'],
    },
    {
      title: 'Excel Sheet Appending',
      desc: 'Append or merge multiple Excel files into one combined sheet — runs locally.',
      href: '/tools/office-tools/excel-append',
      badge: 'Office',
      icon: 'excel',
      tags: ['Excel', 'Merge', 'Append', 'Office'],
    },
  ] as const;

  readonly selectedSeg = computed<SegItem>(() => {
    return this.segs.find((s) => s.key === this.activeSeg()) ?? this.segs[0];
  });

  readonly selectedSegLabel = computed<string>(() => this.selectedSeg().label);
  readonly selectedSegBlurb = computed<string>(() => this.selectedSeg().blurb);

  readonly segCards = computed<readonly ToolCard[]>(() => {
    const seg = this.activeSeg();

    if (seg === 'docs') {
      return this.featured.filter((x) => ['md', 'html', 'pdf'].includes(x.icon));
    }

    if (seg === 'forAnalysts') {
      return this.featured.filter((x) => ['csv', 'excel', 'json'].includes(x.icon));
    }

    if (seg === 'forDevs') {
      return this.featured.filter((x) => ['json', 'xml', 'html', 'md'].includes(x.icon));
    }

    return this.featured;
  });

  readonly filteredCards = computed<readonly ToolCard[]>(() => {
    const query = this.q.trim().toLowerCase();
    const base = this.segCards();

    if (!query) return base;

    return base.filter((tool) => {
      const inTitle = tool.title.toLowerCase().includes(query);
      const inDesc = tool.desc.toLowerCase().includes(query);
      const inTags = tool.tags.some((tag) => tag.toLowerCase().includes(query));
      const inIcon = tool.icon.toLowerCase().includes(query);

      return inTitle || inDesc || inTags || inIcon;
    });
  });

  reset(): void {
    this.q = '';
  }

  trackByTitle(_: number, t: ToolCard): string {
    return t.title;
  }

  activeSegLabelShort(): string {
    const seg = this.activeSeg();

    if (seg === 'docs') return 'Documents';
    if (seg === 'forAnalysts') return 'Analysts';
    if (seg === 'forDevs') return 'Developers';

    return 'Data';
  }

  accentFor(t: ToolCard): Accent {
    switch (t.icon) {
      case 'excel':
        return 'green';
      case 'csv':
        return 'blue';
      case 'json':
        return 'cyan';
      case 'xml':
        return 'purple';
      case 'md':
        return 'orange';
      case 'html':
        return 'pink';
      case 'pdf':
        return 'purple';
      case 'rename':
        return 'orange';
      case 'invoice':
        return 'green';
      case 'email':
        return 'blue';
      default:
        return 'purple';
    }
  }

  iconSvg(kind: ToolIcon): string {
    switch (kind) {
      case 'excel':
        return 'M4 4h16v16H4z M8 8h8v8H8z M10 10h4v4h-4z';
      case 'csv':
        return 'M5 7h14 M5 12h14 M5 17h14';
      case 'json':
        return 'M9 6c-2 0-3 1-3 3v1c0 1-1 2-2 2 1 0 2 1 2 2v1c0 2 1 3 3 3 M15 6c2 0 3 1 3 3v1c0 1 1 2 2 2-1 0-2 1-2 2v1c0 2-1 3-3 3';
      case 'xml':
        return 'M8 7l-3 5 3 5 M16 7l3 5-3 5 M10 18l4-12';
      case 'md':
        return 'M6 16V8h2l4 5 4-5h2v8h-2v-5l-4 5-4-5v5z';
      case 'html':
        return 'M7 8l-3 4 3 4 M17 8l3 4-3 4 M10 17l4-10';
      case 'pdf':
        return 'M7 4h7l3 3v13H7z M14 4v3h3 M9 13h6 M9 16h4';
      case 'rename':
        return 'M4 20h16 M8 14l8-8 2 2-8 8H8v-2z';
      case 'invoice':
        return 'M7 4h10l2 2v14l-2-1-2 1-2-1-2 1-2-1-2 1V6l2-2z M9 10h6 M9 13h6 M9 16h4';
      case 'email':
        return 'M4 6h16v12H4z M4 7l8 6 8-6';
      default:
        return 'M4 4h16v16H4z';
    }
  }

  readonly jsonLd = computed(() => {
    const origin = 'https://smartutilitiesai.com';
    const pageUrl = `${origin}/tools/office-tools`;

    const itemList = this.featured.map((t, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: t.title,
      url: origin + t.href,
    }));

    return {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebPage',
          name: 'Office & Productivity Conversions',
          description:
            'Convert CSV, Excel, JSON, XML, Markdown and PDF quickly. Privacy-first — runs locally in your browser.',
          url: pageUrl,
        },
        {
          '@type': 'ItemList',
          name: 'Office & Productivity Conversion Tools',
          itemListElement: itemList,
        },
        {
          '@type': 'FAQPage',
          mainEntity: [
            {
              '@type': 'Question',
              name: 'What is the best way to convert CSV to Excel?',
              acceptedAnswer: {
                '@type': 'Answer',
                text:
                  'Convert CSV to XLSX when you need formatting, filters, multiple sheets, and easier sharing with non-technical users.',
              },
            },
            {
              '@type': 'Question',
              name: 'How do I convert Excel to CSV for uploads?',
              acceptedAnswer: {
                '@type': 'Answer',
                text:
                  'Export to CSV when importing into systems that require plain text rows, such as ERP, CRM, database, and pipeline tools.',
              },
            },
            {
              '@type': 'Question',
              name: 'Can JSON be converted to CSV without losing structure?',
              acceptedAnswer: {
                '@type': 'Answer',
                text:
                  'Nested JSON is typically flattened into columns. Arrays can become repeated rows or joined fields depending on converter settings.',
              },
            },
            {
              '@type': 'Question',
              name: 'Why convert XML to JSON?',
              acceptedAnswer: {
                '@type': 'Answer',
                text:
                  'JSON is easier to work with in modern web apps and APIs. XML is still common in legacy systems and integrations.',
              },
            },
            {
              '@type': 'Question',
              name: 'Is my data uploaded to servers?',
              acceptedAnswer: {
                '@type': 'Answer',
                text:
                  'These tools run locally, so your data stays on your device. Some conversions may use your browser export or print features for output.',
              },
            },
          ],
        },
      ],
    };
  });
}