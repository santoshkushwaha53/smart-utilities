import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';

type FooterLink = { title: string; path: string };
type FooterColumn = { heading: string; links: FooterLink[] };

@Component({
  standalone: true,
  selector: 'app-footer',
  imports: [CommonModule, RouterLink],
  templateUrl: './footer.html',
  styleUrl: './footer.scss',
})
export class FooterComponent {
  year = new Date().getFullYear();

  // change later to your real email/domain
  supportEmail = 'support@smartutilities.ai';

  columns: FooterColumn[] = [
    {
      heading: 'Popular tools',
      links: [
        { title: 'PDF Tools', path: '/tools/pdf' },
        { title: 'Image Tools Studio', path: '/tools/image-tools' },
        { title: 'QR Code Studio', path: '/tools/qr-code' },
        { title: 'Smart Calculators', path: '/tools/calculators' },
        { title: 'AI Tools Hub', path: '/ai-tools' },
      ],
    },
    {
      heading: 'More tools',
      links: [
        { title: 'Office Productivity', path: '/tools/office-tools' },
        { title: 'Developer Tools Hub', path: '/dev-tools' },
        { title: 'Audio + Video Studio', path: '/tools/audio-video-studio' },
        { title: 'Security Tools', path: '/tools/security' },
        { title: 'Web Trust & Network', path: '/tools/web-trust' },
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
    {
      heading: 'Legal',
      links: [
        { title: 'Privacy Policy', path: '/privacy-policy' },
        { title: 'Terms', path: '/terms' },
      ],
    },
  ];
}
