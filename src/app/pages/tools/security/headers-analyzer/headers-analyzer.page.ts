import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Meta, Title } from '@angular/platform-browser';
import { ResultShareComponent, ShareLine } from '../../../../shared/result-share/result-share.component';
import { Check, parseHeaders } from '../header-paste';

interface Report {
  grade: string;
  score: number;
  checks: Check[];
  share: ShareLine[];
}

@Component({
  standalone: true,
  selector: 'app-security-headers-page',
  imports: [CommonModule, FormsModule, RouterLink, ResultShareComponent],
  templateUrl: './headers-analyzer.page.html',
  styleUrls: ['../header-paste.scss'],
})
export class SecurityHeadersPage {
  raw = '';
  readonly report = signal<Report | null>(null);
  readonly error = signal('');

  constructor(title: Title, meta: Meta) {
    title.setTitle('Security Headers Analyzer — Check HTTP Security Headers | SmartUtilities');
    meta.updateTag({ name: 'description', content: 'Paste your HTTP response headers to check HSTS, CSP, X-Frame-Options and more. Runs in your browser.' });
  }

  clear(): void {
    this.raw = '';
    this.report.set(null);
    this.error.set('');
  }

  analyze(): void {
    const h = parseHeaders(this.raw);
    if (!h.size) {
      this.report.set(null);
      this.error.set('No headers found. Paste lines like "content-type: text/html".');
      return;
    }
    this.error.set('');
    const csp = h.get('content-security-policy') ?? '';

    const check = (name: string, weight: number, judge: (v: string) => [Check['status'], string], absent: string) => {
      const value = h.get(name.toLowerCase()) ?? '';
      const [status, note] = value ? judge(value) : (['missing', absent] as [Check['status'], string]);
      return { name, value, status, note, weight };
    };

    const checks = [
      check('Strict-Transport-Security', 3, (v) => {
        const age = Number(v.match(/max-age="?(\d+)/i)?.[1] ?? 0);
        if (!age) return ['bad', 'max-age is missing or zero, so HTTPS is not enforced.'];
        return age < 15552000 ? ['warning', 'Use a max-age of at least 6 months (15552000).'] : ['good', 'Browsers will insist on HTTPS.'];
      }, 'Add it so browsers always use HTTPS.'),
      check('Content-Security-Policy', 3, (v) =>
        /'unsafe-inline'|'unsafe-eval'/i.test(v)
          ? ['warning', "Allows 'unsafe-inline' or 'unsafe-eval', which weakens protection against script injection."]
          : ['good', 'A content policy is set.'], 'Add a policy to limit where scripts can load from.'),
      check('X-Frame-Options', 2, (v) =>
        /^(deny|sameorigin)$/i.test(v.trim()) ? ['good', 'Other sites cannot frame this page.'] : ['warning', 'Use DENY or SAMEORIGIN.'],
        'Add DENY or SAMEORIGIN to stop clickjacking.'),
      check('X-Content-Type-Options', 2, (v) =>
        /nosniff/i.test(v) ? ['good', 'Content type sniffing is off.'] : ['bad', 'The only valid value is nosniff.'], 'Add nosniff.'),
      check('Referrer-Policy', 1, (v) =>
        /unsafe-url/i.test(v) ? ['bad', 'unsafe-url leaks full addresses to other sites.'] : ['good', 'A referrer policy is set.'],
        'Add strict-origin-when-cross-origin.'),
      check('Permissions-Policy', 1, () => ['good', 'Browser features are restricted.'], 'Add it to switch off camera, microphone and location.'),
    ];

    // CSP frame-ancestors does the same job as X-Frame-Options
    const frame = checks[2];
    if (frame.status === 'missing' && /frame-ancestors/i.test(csp)) {
      frame.status = 'good';
      frame.note = 'Covered by frame-ancestors in your content policy.';
    }

    const points = { good: 1, warning: 0.5, bad: 0, missing: 0 };
    const total = checks.reduce((a, c) => a + c.weight, 0);
    const score = Math.round((checks.reduce((a, c) => a + c.weight * points[c.status], 0) / total) * 100);
    const grade = score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : score >= 60 ? 'D' : 'F';
    const names = (s: Check['status']) => checks.filter((c) => c.status === s).map((c) => c.name).join(', ') || 'none';

    this.report.set({
      grade,
      score,
      checks,
      share: [
        { label: 'Grade', value: `${grade} (${score}/100)` },
        { label: 'Missing', value: names('missing') },
        { label: 'Weak', value: [...checks.filter((c) => c.status === 'warning' || c.status === 'bad')].map((c) => c.name).join(', ') || 'none' },
      ],
    });
  }
}
