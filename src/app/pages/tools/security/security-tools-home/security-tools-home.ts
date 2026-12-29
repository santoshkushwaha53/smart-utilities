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
      id: 'headers-analyzer',
      title: 'Security Headers Analyzer',
      description:
        'Paste response headers to grade CSP, HSTS and more, with fixes.',
      path: '/tools/security/headers-analyzer',
      icon: '🛡️',
      badge: 'Essential',
      accent: 'green'
    },
    {
      id: 'cors-validator',
      title: 'CORS Validator',
      description:
        'Paste response headers to see which sites can read them.',
      path: '/tools/security/cors-validator',
      icon: '🌐',
      badge: 'Advanced',
      accent: 'purple'
    },

    {
      id: 'password-safety-lab',
      title: 'Password Safety Lab',
      description:
        'Learn how weak password lookup sites work with a safe browser-only educational demo.',
      path: '/tools/security/password-safety-lab',
      icon: '🔐',
      badge: 'Educational',
      accent: 'blue'
    },
    {
      id: 'password-generator',
      title: 'Password Generator',
      description:
        'Generate strong, memorable passwords locally in the browser with length and character controls.',
      path: '/tools/security/password-generator',
      icon: '🔑',
      badge: 'Utility',
      accent: 'green'
    }
  ];

  trackById(_: number, item: SecurityToolCard): string {
    return item.id;
  }
}