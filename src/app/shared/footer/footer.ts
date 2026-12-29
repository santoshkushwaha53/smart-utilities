import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

type FooterLink = { title: string; path: string };
type FooterColumn = { heading: string; links: FooterLink[] };

@Component({
  standalone: true,
  selector: 'app-footer',
  imports: [RouterLink],
  templateUrl: './footer.html',
  styleUrl: './footer.scss',
})
export class FooterComponent {
  year = new Date().getFullYear();

  // change later to your real email/domain
  supportEmail = 'support@smartutilities.ai';

  columns: FooterColumn[] = [
    {
      heading: 'Tools',
      links: [
        { title: 'PDF', path: '/tools/pdf' },
        { title: 'Images', path: '/tools/image-tools' },
        { title: 'Audio and video', path: '/tools/audio-video-studio' },
        { title: 'Office', path: '/tools/office-tools' },
        { title: 'Calculators', path: '/tools/calculators' },
        { title: 'Developer', path: '/dev-tools' },
        { title: 'Security', path: '/tools/security' },
        { title: 'Web trust', path: '/tools/web-trust' },
        { title: 'AI tools', path: '/ai-tools' },
      ],
    },
    {
      heading: 'Popular',
      links: [
        { title: 'Merge PDF', path: '/tools/pdf/merge' },
        { title: 'Reel Maker', path: '/tools/audio-video-studio/resize-aspect' },
        { title: 'Compress image', path: '/tools/image-tools/image-compressor' },
        { title: 'QR code', path: '/tools/qr-code' },
        { title: 'EMI calculator', path: '/tools/calculators/finance/emi' },
        { title: 'JSON formatter', path: '/dev-tools/data-formatters/json' },
      ],
    },
    {
      heading: 'Company',
      links: [
        { title: 'About', path: '/about' },
        { title: 'Blog', path: '/blog' },
        { title: 'Pricing', path: '/pricing' },
        { title: 'Contact', path: '/contact' },
      ],
    },
  ];
}
