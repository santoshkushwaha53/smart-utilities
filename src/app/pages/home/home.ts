import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';

type Accent = 'blue'|'pink'|'orange'|'cyan'|'purple'|'green';

type Card = {
  title: string;
  desc: string;
  cta: string;
  path: string;
  accent: Accent;
  icon: 'lock'|'image'|'repeat'|'search'|'folder'|'code';
};
@Component({
  standalone: true,
  selector: 'app-home',
  imports: [CommonModule, RouterLink],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class HomeComponent {
  cards: Card[] = [
    {
      title:'Hashing & Security',
      desc:'Generate cryptographic hashes with 50+ algorithms including MD5, SHA-256, SHA-512, BCrypt, and HMAC.',
      cta:'Try Hash Generator  ›',
      path:'/tools/hash-generator',
      accent:'blue',
      icon:'lock',
    },
    {
      title:'Image Processing',
      desc:'Edit, convert, compress, and optimize images. Apply filters, add text, crop, resize, and more.',
      cta:'Open Image Editor  ›',
      path:'/tools/image-tools',
      accent:'pink',
      icon:'image',
    },
    {
      title:'File Conversion',
      desc:'Convert between image formats, create PDFs, and work with office documents — all in your browser.',
      cta:'View Converters  ›',
     path:'/tools/file-conversion',
      accent:'orange',
      icon:'repeat',
    },
    // {
    //   title:'OCR & Scanning',
    //   desc:'Extract text from images, scan receipts, documents, and ID cards with guidance on best OCR tools.',
    //   cta:'Open OCR Tools  ›',
    //   path:'/tools/ocr',
    //   accent:'cyan',
    //   icon:'search',
    // },
    // {
    //   title:'File Management',
    //   desc:'Share files, batch rename, prepare downloads, and organize your files efficiently with expert guides.',
    //   cta:'Organize Files  ›',
    //   path:'/tools/file-tools',
    //   accent:'purple',
    //   icon:'folder',
    // },
    {
      title:'Developer Utilities',
      desc:'UUID generator, JWT decoder, regex tester, URL encoder, code minifier, and 15+ code formatters.',
      cta:'Dev Tools  ›',
      path:'/dev-tools',
      accent:'green',
      icon:'code',
    },
  ];
   theme: 'dark' | 'light' = (localStorage.getItem('theme') as any) || 'light';



}
