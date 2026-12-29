import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../ui/icon';

type FooterLink = { title: string; path: string; icon: string; short?: string };
type FooterColumn = { heading: string; links: FooterLink[] };

@Component({
  standalone: true,
  selector: 'app-footer',
  imports: [RouterLink, IconComponent],
  templateUrl: './footer.html',
  styleUrl: './footer.scss',
})
export class FooterComponent {
  year = new Date().getFullYear();

  // change later to your real email/domain
  supportEmail = 'support@smartutilitiesai.com';

  columns: FooterColumn[] = [
    {
      heading: 'Tools',
      links: [
        { title: 'PDF', icon: 'pdf', path: '/tools/pdf' },
        { title: 'Images', icon: 'image', path: '/tools/image-tools' },
        { title: 'Audio and video', icon: 'video', short: 'Audio/Video', path: '/tools/audio-video-studio' },
        { title: 'Office', icon: 'office', path: '/tools/office-tools' },
        { title: 'Calculators', icon: 'calc', path: '/tools/calculators' },
        { title: 'Developer', icon: 'code', path: '/dev-tools' },
        { title: 'Security', icon: 'lock', path: '/tools/security' },
        { title: 'Web trust', icon: 'shield', path: '/tools/web-trust' },
        { title: 'AI tools', icon: 'sparkle', path: '/ai-tools' },
      ],
    },
    {
      heading: 'Popular',
      links: [
        { title: 'Merge PDF', icon: 'merge', path: '/tools/pdf/merge' },
        { title: 'Reel Maker', icon: 'crop', path: '/tools/audio-video-studio/resize-aspect' },
        { title: 'Compress image', icon: 'compress', short: 'Compress', path: '/tools/image-tools/image-compressor' },
        { title: 'QR code', icon: 'qr', path: '/tools/qr-code' },
        { title: 'EMI calculator', icon: 'percent', short: 'EMI', path: '/tools/calculators/finance/emi' },
        { title: 'JSON formatter', icon: 'code', short: 'JSON', path: '/dev-tools/data-formatters/json' },
      ],
    },
    {
      heading: 'Company',
      links: [
        { title: 'About', icon: 'info', path: '/about' },
        { title: 'Blog', icon: 'edit', path: '/blog' },
        { title: 'Pricing', icon: 'money', path: '/pricing' },
        { title: 'Contact', icon: 'mail', path: '/contact' },
      ],
    },
  ];
}
