/* =========================================================
   FILE: src/app/pages/tools/office-tools/file-conversion-home/file-conversion-home.page.ts
   ========================================================= */
import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { RouterModule } from '@angular/router';

type Badge = 'Client-side' | 'Needs backend' | 'New';

type ToolCard = {
  title: string;
  desc: string;
  link?: string; // optional if disabled
  badge: Badge;
  accent: 'orange' | 'blue' | 'pink' | 'green' | 'purple' | 'cyan';
  icon: 'pdf' | 'swap' | 'table' | 'doc';
  disabled?: boolean;
};

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './file-conversion-home.page.html',
  styleUrls: ['./file-conversion-home.page.scss'],
})
export class FileConversionHomePage {
  tools: ToolCard[] = [
  {
    title: 'PDF Tools',
    desc: 'Merge, split, protect, unlock (with password), reorder, rotate, and export to images.',
    link: '/tools/file-conversion/pdf',
    badge: 'Client-side',
    accent: 'orange',
    icon: 'pdf',
  },

  {
    title: 'Office Tools',
    desc: 'Convert CSV to XLSX with clean headers and sheet name — perfect for sharing.',
    link: '/tools/office-tools',
    badge: 'New',
    accent: 'green',
    icon: 'table',
  },
  // {
  //   title: 'Excel → CSV',
  //   desc: 'Export XLSX sheet to CSV (comma/semicolon) for uploads and pipelines.',
  //   link: '/tools/office-tools/excel-to-csv',
  //   badge: 'New',
  //   accent: 'green',
  //   icon: 'table',
  // },
  // {
  //   title: 'JSON → CSV',
  //   desc: 'Flatten JSON arrays/objects into table columns for Excel and BI tools.',
  //   link: '/tools/office-tools/json-to-csv',
  //   badge: 'New',
  //   accent: 'cyan',
  //   icon: 'swap',
  // },
  // {
  //   title: 'CSV → JSON',
  //   desc: 'Convert CSV rows into JSON objects using the header row as keys.',
  //   link: '/tools/office-tools/csv-to-json',
  //   badge: 'New',
  //   accent: 'cyan',
  //   icon: 'swap',
  // },
  // {
  //   title: 'XML → JSON',
  //   desc: 'Convert XML to JSON for modern apps and legacy integration data.',
  //   link: '/tools/office-tools/xml-to-json',
  //   badge: 'New',
  //   accent: 'purple',
  //   icon: 'swap',
  // },
  // {
  //   title: 'JSON → XML',
  //   desc: 'Convert JSON to XML with a root node for integrations and exports.',
  //   link: '/tools/office-tools/json-to-xml',
  //   badge: 'New',
  //   accent: 'purple',
  //   icon: 'swap',
  // },
  // {
  //   title: 'Markdown → HTML',
  //   desc: 'Convert Markdown into clean HTML for docs, blogs, and emails.',
  //   link: '/tools/office-tools/markdown-to-html',
  //   badge: 'New',
  //   accent: 'blue',
  //   icon: 'doc',
  // },
  // {
  //   title: 'HTML → PDF',
  //   desc: 'Export HTML into a shareable PDF for offline viewing and archiving.',
  //   link: '/tools/office-tools/html-to-pdf',
  //   badge: 'New',
  //   accent: 'blue',
  //   icon: 'pdf',
  // },
];



  onCardClick(e: MouseEvent, t: ToolCard) {
    if (t.disabled || !t.link) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  iconSvg(kind: ToolCard['icon']) {
    const common = `fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`;

    if (kind === 'pdf') {
      return `<svg viewBox="0 0 24 24" ${common}>
        <path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/>
        <path d="M14 2v6h6"/>
        <path d="M8 13h8"/>
        <path d="M8 17h6"/>
      </svg>`;
    }

    if (kind === 'table') {
      return `<svg viewBox="0 0 24 24" ${common}>
        <path d="M3 5h18v14H3z"/>
        <path d="M3 10h18"/>
        <path d="M8 5v14"/>
        <path d="M16 5v14"/>
      </svg>`;
    }

    if (kind === 'doc') {
      return `<svg viewBox="0 0 24 24" ${common}>
        <path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/>
        <path d="M14 2v6h6"/>
        <path d="M8 12h8"/>
        <path d="M8 15h8"/>
        <path d="M8 18h6"/>
      </svg>`;
    }

    return `<svg viewBox="0 0 24 24" ${common}>
      <path d="M17 1l4 4-4 4"/>
      <path d="M3 11V9a4 4 0 0 1 4-4h14"/>
      <path d="M7 23l-4-4 4-4"/>
      <path d="M21 13v2a4 4 0 0 1-4 4H3"/>
    </svg>`;
  }
}
