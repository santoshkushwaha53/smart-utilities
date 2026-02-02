import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

type Badge = 'Client-side' | 'New' | 'Popular';

type PdfTool = {
  title: string;
  desc: string;
  link: string;
  badge?: Badge;
  accent: 'orange' | 'blue' | 'pink' | 'green' | 'purple' | 'cyan';
  icon: 'unlock' | 'lock' | 'merge' | 'split' | 'reorder' | 'delete' | 'rotate' | 'images';
};

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './pdf-tools.page.html',
  styleUrls: ['./pdf-tools.page.scss'],
})
export class PdfToolsPage {
  tools: PdfTool[] = [
    {
      title: 'Unlock PDF',
      desc: 'Open with the password you know and export an unlocked copy.',
      link: '/tools/file-conversion/pdf/unlock',
      badge: 'Popular',
      accent: 'cyan',
      icon: 'unlock',
    },
    // {
    //   title: 'Protect PDF',
    //   desc: 'Apply a password to secure your PDF (encryption).',
    //   link: '/tools/file-conversion/pdf/protect',
    //   badge: 'Popular',
    //   accent: 'purple',
    //   icon: 'lock',
    // },
    {
      title: 'Merge PDFs',
      desc: 'Combine multiple PDFs into one.',
     link: '/tools/file-conversion/pdf/merge',
      badge: 'Client-side',
      accent: 'orange',
      icon: 'merge',
    },
    {
      title: 'Split PDF',
      desc: 'Split by range, extract pages, or split every page.',
      link: '/tools/file-conversion/pdf/split',
      badge: 'Client-side',
      accent: 'green',
      icon: 'split',
    },
    {
      title: 'Reorder Pages',
      desc: 'Drag & drop pages to rearrange.',
      link: '/tools/file-conversion/pdf/reorder',
      badge: 'New',
      accent: 'blue',
      icon: 'reorder',
    },
    {
      title: 'Delete Pages',
      desc: 'Remove selected pages and export a new PDF.',
      link: '/tools/file-conversion/pdf/delete-pages',
      accent: 'pink',
      icon: 'delete',
    },
    {
      title: 'Rotate Pages',
      desc: 'Rotate selected pages (90°, 180°, 270°).',
      link: '/tools/file-conversion/pdf/rotate',
      accent: 'blue',
      icon: 'rotate',
    },
    {
      title: 'PDF → Images',
      desc: 'Convert each page to PNG/JPG and download as ZIP.',
      link: '/tools/file-conversion/pdf/to-images',
      accent: 'orange',
      icon: 'images',
    },
  ];

  iconSvg(kind: PdfTool['icon']) {
    const c = `fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`;

    if (kind === 'unlock') return `<svg viewBox="0 0 24 24" ${c}>
      <path d="M7 10V8a5 5 0 0 1 9.6-2" />
      <path d="M6 10h12a2 2 0 0 1 2 2v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-7a2 2 0 0 1 2-2Z"/>
      <path d="M12 14v3"/>
    </svg>`;

    if (kind === 'lock') return `<svg viewBox="0 0 24 24" ${c}>
      <path d="M7 10V8a5 5 0 0 1 10 0v2" />
      <path d="M6 10h12a2 2 0 0 1 2 2v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-7a2 2 0 0 1 2-2Z"/>
      <path d="M12 14v3"/>
    </svg>`;

    if (kind === 'merge') return `<svg viewBox="0 0 24 24" ${c}>
      <path d="M8 7h6a2 2 0 0 1 2 2v10H10a2 2 0 0 1-2-2V7Z"/>
      <path d="M8 7V5a2 2 0 0 1 2-2h6l2 2"/>
      <path d="M6 12h4"/>
      <path d="M14 12h4"/>
    </svg>`;

    if (kind === 'split') return `<svg viewBox="0 0 24 24" ${c}>
      <path d="M4 6h16"/>
      <path d="M4 18h16"/>
      <path d="M12 6v12"/>
      <path d="M8 12h2"/>
      <path d="M14 12h2"/>
    </svg>`;

    if (kind === 'reorder') return `<svg viewBox="0 0 24 24" ${c}>
      <path d="M8 6h13"/>
      <path d="M8 12h13"/>
      <path d="M8 18h13"/>
      <path d="M3 7l2-2 2 2"/>
      <path d="M5 5v14"/>
      <path d="M3 17l2 2 2-2"/>
    </svg>`;

    if (kind === 'delete') return `<svg viewBox="0 0 24 24" ${c}>
      <path d="M4 7h16"/>
      <path d="M10 11v6"/>
      <path d="M14 11v6"/>
      <path d="M6 7l1 14h10l1-14"/>
      <path d="M9 7V4h6v3"/>
    </svg>`;

    if (kind === 'rotate') return `<svg viewBox="0 0 24 24" ${c}>
      <path d="M21 12a9 9 0 1 1-3-6.7"/>
      <path d="M21 3v6h-6"/>
    </svg>`;

    return `<svg viewBox="0 0 24 24" ${c}>
      <path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6Z"/>
      <path d="M8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z"/>
      <path d="M21 16l-6-6-5 5-2-2-4 4"/>
    </svg>`;
  }
}
