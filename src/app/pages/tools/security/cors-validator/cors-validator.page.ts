import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ResultShareComponent, ShareLine } from '../../../../shared/result-share/result-share.component';
import { Check, parseHeaders } from '../header-paste';

interface Report {
  checks: Check[];
  share: ShareLine[];
}

@Component({
  selector: 'app-cors-validator-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, ResultShareComponent],
  templateUrl: './cors-validator.page.html',
  styleUrls: ['../header-paste.scss'],
})
export class CorsValidatorPageComponent {
  raw = '';
  readonly report = signal<Report | null>(null);
  readonly error = signal('');

  clear(): void {
    this.raw = '';
    this.report.set(null);
    this.error.set('');
  }

  analyze(): void {
    const h = parseHeaders(this.raw);
    if (!h.size) {
      this.report.set(null);
      this.error.set('No headers found. Paste lines like "access-control-allow-origin: *".');
      return;
    }
    this.error.set('');

    const origin = (h.get('access-control-allow-origin') ?? '').trim();
    const creds = /^true$/i.test((h.get('access-control-allow-credentials') ?? '').trim());

    let verdict: string;
    let status: Check['status'] = 'good';
    let note: string;
    if (!origin) {
      verdict = 'Other sites are blocked';
      note = 'With no Allow-Origin header, browsers stop other sites reading the response. Add it only if another site needs access.';
    } else if (origin.includes(',')) {
      [verdict, status, note] = ['Broken: several origins', 'bad', 'Allow-Origin takes one origin only. Browsers reject a list.'];
    } else if (origin === '*' && creds) {
      [verdict, status, note] = ['Broken: * with credentials', 'bad', 'Browsers refuse "*" together with credentials. Name the exact origin.'];
    } else if (origin === '*') {
      [verdict, status, note] = ['Any site can read this', 'warning', 'Fine for public data. Do not use it for private data.'];
    } else if (origin === 'null') {
      [verdict, status, note] = ['Unsafe: "null" origin', 'bad', 'Sandboxed frames send "null", so attackers can use it.'];
    } else {
      verdict = 'Only one origin can read this';
      note = `Access is limited to ${origin}. If your server copies the caller's origin into this header, any site gets in.`;
    }

    const row = (name: string, text: string): Check => {
      const value = h.get(name.toLowerCase()) ?? '';
      return { name, value, status: value ? 'good' : 'missing', note: text };
    };

    const checks: Check[] = [
      { name: 'Access-Control-Allow-Origin', value: origin, status: origin ? status : 'missing', note },
      {
        ...row('Access-Control-Allow-Credentials', 'Whether cookies and logins are sent with cross-origin requests.'),
        ...(creds ? { status: 'warning' as const } : {}),
      },
      row('Access-Control-Allow-Methods', 'Sent on preflight (OPTIONS) replies only.'),
      row('Access-Control-Allow-Headers', 'Sent on preflight (OPTIONS) replies only.'),
      row('Access-Control-Max-Age', 'How long the browser may cache the preflight.'),
      row('Access-Control-Expose-Headers', 'Extra response headers that scripts may read.'),
    ];

    this.report.set({
      checks,
      share: [
        { label: 'Verdict', value: verdict },
        { label: 'Allow-Origin', value: origin || 'not set' },
        { label: 'Credentials', value: creds ? 'allowed' : 'not allowed' },
      ],
    });
  }
}
