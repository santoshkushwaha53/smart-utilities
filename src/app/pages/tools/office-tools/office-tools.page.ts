/* =========================================================
   FILE: src/app/pages/tools/office-tools/office-tools.page.ts
   ========================================================= */
import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { RouterModule } from '@angular/router';

type SegKey = 'data' | 'docs' | 'forAnalysts' | 'forDevs';

type ToolCard = {
  title: string;
  desc: string;
  href: string;
  badge?: string;
  icon: 'csv' | 'excel' | 'json' | 'xml' | 'md' | 'html' | 'pdf';
  tags: string[];
};

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './office-tools.page.html',
  styleUrl: './office-tools.page.scss',
})
export class OfficeToolsPage {
  // Global lines (match your existing copy style)
  brand = 'SmartUtilitiesAI';
  privacyLine = 'Runs locally in your browser — no uploads, privacy-first.';
  adsenseSafeNote = 'Educational & productivity tools only. No professional advice.';

  lastUpdated = 'Feb 14, 2026';

  segs: { key: SegKey; label: string; icon: string; blurb: string }[] = [
    { key: 'data', label: 'Data Conversions', icon: '⌗', blurb: 'CSV, Excel, JSON and XML conversions for office + analytics.' },
    { key: 'docs', label: 'Document Conversions', icon: '▣', blurb: 'Markdown, HTML and PDF conversions for docs and sharing.' },
    { key: 'forAnalysts', label: 'For Analysts', icon: '▦', blurb: 'Clean tables, imports/exports, quick reporting flows.' },
    { key: 'forDevs', label: 'For Developers', icon: '⌘', blurb: 'APIs, payloads, schema-like transforms and data prep.' },
  ];

  activeSeg = signal<SegKey>('data');

  // IMPORTANT:
  // Update hrefs to your actual tool routes (or keep these as planned routes).
  featured: ToolCard[] = [
    { title: 'CSV → Excel', desc: 'Convert CSV to XLSX with headers and clean sheets — ideal for sharing and reporting.', href: '/tools/office-tools/csv-to-excel'
, badge: 'Most used', icon: 'excel', tags: ['CSV', 'Excel', 'XLSX'] },
    { title: 'Excel → CSV', desc: 'Export XLSX sheet to CSV (comma/semicolon), ready for uploads and pipelines.', href: '/tools/office-tools/excel-to-csv', badge: 'Most used', icon: 'csv', tags: ['Excel', 'CSV'] },
    { title: 'JSON → CSV', desc: 'Flatten JSON arrays/objects into table columns for Excel and BI tools.', href: '/tools/office-tools/json-to-csv', badge: 'Featured', icon: 'json', tags: ['JSON', 'CSV'] },
    { title: 'CSV → JSON', desc: 'Convert rows into JSON objects using the header row as keys.', href: '/tools/office-tools/csv-to-json', badge: 'Featured', icon: 'json', tags: ['CSV', 'JSON'] },
    { title: 'XML → JSON', desc: 'Convert XML to JSON with safe node handling for integrations and legacy data.', href: '/tools/office-tools/xml-to-json', badge: 'Legacy', icon: 'xml', tags: ['XML', 'JSON'] },
    { title: 'JSON → XML', desc: 'Convert JSON to XML with configurable root node for integrations.', href: '/tools/office-tools/json-to-xml', badge: 'Legacy', icon: 'xml', tags: ['JSON', 'XML'] },
    { title: 'Markdown → HTML', desc: 'Convert Markdown into clean HTML for docs, wikis, blogs and emails.', href: '/tools/office-tools/markdown-to-html', badge: 'Docs', icon: 'md', tags: ['Markdown', 'HTML'] },
    { title: 'HTML → PDF', desc: 'Export HTML into a shareable PDF for offline viewing and archiving.', href: '/tools/office-tools/html-to-pdf', badge: 'Share', icon: 'pdf', tags: ['HTML', 'PDF'] },
  ];
// FILE: src/app/pages/tools/office-tools/office-tools.page.ts
// (ADD these inside OfficeToolsPage class)

selectedSeg = computed(() => this.segs.find(s => s.key === this.activeSeg()) ?? this.segs[0]);

selectedSegLabel = computed(() => this.selectedSeg().label);

selectedSegBlurb = computed(() => this.selectedSeg().blurb);

  // Segment filtering (small but useful)
  segCards = computed(() => {
    const seg = this.activeSeg();
    if (seg === 'docs') return this.featured.filter(x => ['md', 'html', 'pdf'].includes(x.icon));
    if (seg === 'forAnalysts') return this.featured.filter(x => ['csv', 'excel', 'json'].includes(x.icon));
    if (seg === 'forDevs') return this.featured.filter(x => ['json', 'xml', 'html', 'md'].includes(x.icon));
    return this.featured;
  });

  // JSON-LD for FAQ + collection (SEO)
  jsonLd = computed(() => {
    const origin = 'https://smartutilitiesai.com'; // change to your real domain if needed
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
                  'Export to CSV when importing into systems that require plain text rows (ERP/CRM tools, databases, and data pipelines).',
              },
            },
            {
              '@type': 'Question',
              name: 'Can JSON be converted to CSV without losing structure?',
              acceptedAnswer: {
                '@type': 'Answer',
                text:
                  'Nested JSON is typically flattened into columns. Arrays can become repeated rows or joined fields depending on the converter settings.',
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
                  'If a tool runs locally, your data stays on your device. Some conversions may optionally use browser print/export features for output.',
              },
            },
          ],
        },
      ],
    };
  });

  trackByTitle(_: number, t: ToolCard) {
    return t.title;
  }

  iconSvg(kind: ToolCard['icon']): string {
    // small inline icons to match your theme (no external libs needed)
    switch (kind) {
      case 'excel':
        return 'M4 4h16v16H4z M7 7h10v10H7z M9 9h6v6H9z';
      case 'csv':
        return 'M5 6h14v2H5z M5 10h14v2H5z M5 14h14v2H5z';
      case 'json':
        return 'M9 6c-2 0-3 1-3 3v1c0 1-1 2-2 2 1 0 2 1 2 2v1c0 2 1 3 3 3 M15 6c2 0 3 1 3 3v1c0 1 1 2 2 2-1 0-2 1-2 2v1c0 2-1 3-3 3';
      case 'xml':
        return 'M8 7l-3 5 3 5 M16 7l3 5-3 5 M10 18l4-12';
      case 'md':
        return 'M6 16V8h2l4 5 4-5h2v8h-2v-5l-4 5-4-5v5z';
      case 'html':
        return 'M7 8l-3 4 3 4 M17 8l3 4-3 4 M10 17l4-10';
      case 'pdf':
        return 'M7 4h7l3 3v13H7z M14 4v3h3';
      default:
        return 'M4 4h16v16H4z';
    }
  }
}
