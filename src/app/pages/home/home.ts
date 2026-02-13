import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ThemeService } from "../../core/theme.service";

type Accent = 'blue'|'pink'|'orange'|'cyan'|'purple'|'green';

type Card = {
  title: string;
  desc: string;
  cta: string;
  path: string;
  accent: Accent;
icon: 'lock'|'image'|'repeat'|'search'|'folder'|'code'|'qr'|'calc'|'social'|'contact';


};

@Component({
  standalone: true,
  selector: 'app-home',
  imports: [CommonModule, RouterLink],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class HomeComponent {
  constructor(
  private themeService: ThemeService,
  // ... your other injections
) {
  // SSR-safe: ThemeService already guards localStorage
  this.theme = this.themeService.current;
}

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
      title:'QR Code Generator',
      desc:'Create trending QR codes: Wi-Fi, Contact Card, Payment, Location, URL, Text, Email and Phone. Download PNG/SVG.',
      cta:'Generate QR  ›',
      path:'/tools/qr-code',
      accent:'cyan',
      icon:'qr',
    },

    {
  title:'File Comparator',
  desc:'Compare text & JSON files locally. Highlight changes, ignore whitespace/case, and export diff.',
  cta:'Compare Files  ›',
  path:'/tools/file-comparator',
  accent:'purple',
  icon:'search',
},

{
  title:'Daily Calculators',
  desc:'Most-used Indian utilities: EMI, GST, Discount, Fuel cost, Salary, Currency, Price Compare & Grocery budget.',
  cta:'Open Calculators  ›',
  path:'/tools/calculators',
  accent:'orange',
  icon:'calc',
},

    {
      title:'File Conversion',
      desc:'Convert between image formats, create PDFs, and work with office documents — all in your browser.',
      cta:'View Converters  ›',
      path:'/tools/file-conversion',
      accent:'orange',
      icon:'repeat',
    },
    {
      title:'Developer Utilities',
      desc:'UUID generator, JWT decoder, regex tester, URL encoder, code minifier, and 15+ code formatters.',
      cta:'Dev Tools  ›',
      path:'/dev-tools',
      accent:'green',
      icon:'code',
    },
    {
  title:'Social Media Tools',
  desc:'Create bios, captions, hashtags, fancy text and WhatsApp links. Fast, privacy-first, runs locally.',
  cta:'Open Social Tools  ›',
  path:'/tools/social',
  accent:'pink',
  icon:'social',
},

  ];

 theme: 'dark' | 'light' = 'light';

}
