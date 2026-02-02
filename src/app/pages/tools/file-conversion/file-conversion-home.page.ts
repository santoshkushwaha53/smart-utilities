import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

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
  imports: [CommonModule, RouterLink],
  templateUrl: './file-conversion-home.page.html',
  styleUrls: ['./file-conversion-home.page.scss'],
})
export class FileConversionHomePage {
  tools: ToolCard[] = [
    {
      title: 'PDF Tools',
      desc: 'Merge, split, protect, unlock (with password), reorder, rotate, and export to images.',
      link: '/tools/file-conversion/pdf', // ✅ hub page
      badge: 'Client-side',
      accent: 'orange',
      icon: 'pdf',
    },
    // {
    //   title: 'XLSX → CSV',
    //   desc: 'Convert Excel (.xlsx) to CSV instantly in your browser.',
    //   link: '/tools/file-conversion/data/xlsx-to-csv',
    //   badge: 'Client-side',
    //   accent: 'green',
    //   icon: 'table',
    // },
    // {
    //   title: 'TXT → CSV',
    //   desc: 'Turn text into CSV with delimiter + quote controls.',
    //   link: '/tools/file-conversion/data/txt-to-csv',
    //   badge: 'Client-side',
    //   accent: 'cyan',
    //   icon: 'swap',
    // },

    // // Needs backend (keep visible, but disable navigation for now)
    // {
    //   title: 'DOC/DOCX ↔ PDF',
    //   desc: 'Accurate conversion usually requires a server/office engine. Coming soon.',
    //   badge: 'Needs backend',
    //   accent: 'blue',
    //   icon: 'doc',
    //   disabled: true,
    // },
    // {
    //   title: 'ODF → DOCX',
    //   desc: 'Reliable ODF conversion typically needs backend processing. Coming soon.',
    //   badge: 'Needs backend',
    //   accent: 'purple',
    //   icon: 'doc',
    //   disabled: true,
    // },
  ];

  iconSvg(kind: ToolCard['icon']) {
    const common =
      `fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`;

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

    // swap / generic
    return `<svg viewBox="0 0 24 24" ${common}>
      <path d="M17 1l4 4-4 4"/>
      <path d="M3 11V9a4 4 0 0 1 4-4h14"/>
      <path d="M7 23l-4-4 4-4"/>
      <path d="M21 13v2a4 4 0 0 1-4 4H3"/>
    </svg>`;
  }
}
