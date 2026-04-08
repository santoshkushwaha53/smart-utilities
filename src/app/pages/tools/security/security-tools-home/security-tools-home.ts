import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

type SecurityToolCard = {
  id: string;
  title: string;
  description: string;
  path: string;
  icon: string;
  badge?: string;
  accent: 'blue' | 'purple' | 'green' | 'orange';
};

@Component({
  selector: 'app-security-tools-home',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './security-tools-home.page.html',
  styleUrls: ['./security-tools-home.page.scss']
})
export class SecurityToolsHomePage {
  readonly tools: SecurityToolCard[] = [
    {
      id: 'password-safety-lab',
      title: 'Password Safety Lab',
      description:
        'Learn how weak password lookup sites work with a safe browser-only educational demo.',
      path: '/tools/security/password-safety-lab',
      icon: '🔐',
      badge: 'Browser-only',
      accent: 'blue'
    },

    // Add more security pages here later
    {
      id: 'coming-soon-1',
      title: 'Website Safety Checker',
      description:
        'Check trust signals, HTTPS, redirects, and policy pages to help users judge whether a site looks trustworthy.',
      path: '/tools/web-trust/website-safety-checker',
      icon: '🛡️',
      badge: 'Popular',
      accent: 'green'
    },
    {
      id: 'password-generator',
      title: 'Password Generator',
      description:
        'Generate strong, memorable passwords locally in the browser with length and character controls.',
      path: '/tools/security/password-generator',
      icon: '🔑',
      badge: 'Coming soon',
      accent: 'purple'
    },
    {
      id: 'coming-soon-3',
      title: 'Hash Explorer',
      description:
        'Understand hash formats and compare safe educational examples without exposing private account data.',
      path: '/tools/security/hash-explorer',
      icon: '#️⃣',
      badge: 'Learning',
      accent: 'orange'
    }
  ];

  trackById(_: number, item: SecurityToolCard): string {
    return item.id;
  }
}