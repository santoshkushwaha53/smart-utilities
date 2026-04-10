import { Component, Inject, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Title, Meta } from '@angular/platform-browser';

type SecurityTool = {
  id: string;
  name: string;
  description: string;
  icon: string;
  path: string;
  category: 'analysis' | 'encryption' | 'validation' | 'testing';
  tags: string[];
};

@Component({
  standalone: true,
  selector: 'app-security-tools-page',
  imports: [CommonModule, RouterLink],
  templateUrl: './security-tools.page.html',
  styleUrls: ['./security-tools.page.scss'],
})
export class SecurityToolsPage {
  securityTools: SecurityTool[] = [
    {
      id: 'hash-cracker',
      name: 'Hash Cracker',
      description: 'Test if your hashes or encrypted keys can be cracked. Identifies weak passwords in 10 seconds.',
      icon: '🔓',
      path: '/dev-tools/hash-cracker',
      category: 'testing',
      tags: ['hashing', 'password', 'md5', 'sha', 'bcrypt', 'strength'],
    },
    {
      id: 'password-strength',
      name: 'Password Strength Checker',
      description: 'Analyze password complexity and security. Get recommendations for stronger passwords.',
      icon: '🔐',
      path: '/tools/security/password-safety-lab',
      category: 'validation',
      tags: ['password', 'strength', 'entropy', 'validation'],
    },
    {
      id: 'ssl-checker',
      name: 'SSL/TLS Certificate Checker',
      description: 'Verify SSL certificates, check expiration dates, and view certificate details.',
      icon: '🔒',
      path: '/tools/security/ssl-checker',
      category: 'analysis',
      tags: ['ssl', 'tls', 'certificate', 'https', 'domain'],
    },
    {
      id: 'hash-generator',
      name: 'Hash Generator',
      description: 'Generate MD5, SHA-256, SHA-512, HMAC, BCrypt, and other secure hashes instantly.',
      icon: '#️⃣',
      path: '/tools/hash-generator/sha256',
      category: 'validation',
      tags: ['hash', 'sha256', 'sha512', 'md5', 'hmac', 'bcrypt', 'hashing'],
    },
    {
      id: 'ssl-checker',
      name: 'SSL/TLS Certificate Checker',
      description: 'Verify SSL certificates, check expiration dates, and view certificate details.',
      icon: '🔒',
      path: '/tools/security/ssl-checker',
      category: 'analysis',
      tags: ['ssl', 'tls', 'certificate', 'https', 'domain'],
    },
    {
      id: 'security-headers',
      name: 'Security Headers Analyzer',
      description: 'Analyze HTTP security headers on any website. Get improvement recommendations.',
      icon: '🛡️',
      path: '/tools/security/headers-analyzer',
      category: 'analysis',
      tags: ['headers', 'csp', 'hsts', 'x-frame-options', 'analysis'],
    },
  ];

  categories = [
    { id: 'analysis', name: '📊 Analysis', color: '#4a90e2' },
    { id: 'encryption', name: '🔐 Encryption', color: '#50c878' },
    { id: 'validation', name: '✓ Validation', color: '#f39c12' },
    { id: 'testing', name: '🧪 Testing', color: '#e74c3c' },
  ];

  constructor(
    @Inject(PLATFORM_ID) platformId: Object,
    private title: Title,
    private meta: Meta
  ) {
    this.title.setTitle('Security Tools — SmartUtilities');
    this.meta.updateTag({
      name: 'description',
      content:
        'Privacy-first security tools for developers. Test hashes, validate certificates, analyze headers, check passwords, and more — all locally in your browser.',
    });
  }

  getCategoryTools(categoryId: string): SecurityTool[] {
    return this.securityTools.filter((tool) => tool.category === categoryId);
  }

  getCategoryLabel(categoryId: string): string {
    return this.categories.find((c) => c.id === categoryId)?.name || categoryId;
  }

  getCategoryColor(categoryId: string): string {
    return this.categories.find((c) => c.id === categoryId)?.color || '#999';
  }
}
