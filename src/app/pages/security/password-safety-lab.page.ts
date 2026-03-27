import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';

interface AnalysisResult {
  score: number;
  length: number;
  mix: string;
  matchedDemo: boolean;
  hash: string;
  statusLabel: 'Waiting for input' | 'Weak' | 'Fair' | 'Stronger';
  statusTone: 'warn' | 'danger' | 'safe';
  strengthText: string;
  resultTitle: string;
  resultBody: string;
}

@Component({
  selector: 'app-password-safety-lab',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './password-safety-lab.page.html',
  styleUrls: ['./password-safety-lab.page.scss']
})
export class PasswordSafetyLabPage {
  readonly demoCommonPasswords = [
    'password',
    '123456',
    '123456789',
    '12345678',
    'qwerty',
    'abc123',
    '111111',
    '123123',
    'password123',
    'admin',
    'admin123',
    'welcome',
    'letmein',
    'iloveyou',
    'monkey',
    'dragon',
    'sunshine',
    'princess',
    'football',
    'baseball',
    'master',
    'login',
    'qwerty123',
    'passw0rd',
    '000000',
    '654321',
    'superman',
    'asdfghjkl',
    'india123',
    'welcome123'
  ];

  readonly password = signal('');
  readonly revealPassword = signal(false);
  readonly busy = signal(false);

  readonly analysis = signal<AnalysisResult>({
    score: 0,
    length: 0,
    mix: 'Not checked yet',
    matchedDemo: false,
    hash: 'Not generated yet',
    statusLabel: 'Waiting for input',
    statusTone: 'warn',
    strengthText: 'Enter a password to see its local-only analysis.',
    resultTitle: 'Result',
    resultBody: 'Nothing checked yet.'
  });

  readonly meterWidth = computed(() => `${this.analysis().score}%`);

  async analyze(): Promise<void> {
    const value = this.password().trim();

    if (!value) {
      this.resetAnalysis();
      return;
    }

    this.busy.set(true);

    try {
      const score = this.scorePassword(value);
      const matchedDemo = this.demoCommonPasswords.includes(value.toLowerCase());
      const hash = await this.sha256Hex(value);
      const mix = this.describeMix(value);

      this.analysis.set(this.buildResult(score, value, mix, matchedDemo, hash));
    } finally {
      this.busy.set(false);
    }
  }

  tryWeakSample(): void {
    this.password.set('password123');
    void this.analyze();
  }

  clearAll(): void {
    this.password.set('');
    this.revealPassword.set(false);
    this.resetAnalysis();
  }

  togglePasswordVisibility(): void {
    this.revealPassword.update((v) => !v);
  }

  onPasswordInput(value: string): void {
    this.password.set(value);

    if (!value) {
      this.resetAnalysis();
      return;
    }

    const score = this.scorePassword(value);
    const matchedDemo = this.demoCommonPasswords.includes(value.toLowerCase());
    const mix = this.describeMix(value);

    let statusLabel: AnalysisResult['statusLabel'] = 'Fair';
    let statusTone: AnalysisResult['statusTone'] = 'warn';
    let strengthText =
      'Better than the weakest options, but still not ideal. Add length and unpredictability.';

    if (score < 30) {
      statusLabel = 'Weak';
      statusTone = 'danger';
      strengthText =
        'This looks easy to guess or too close to common patterns. Avoid using it for real accounts.';
    } else if (score >= 60) {
      statusLabel = 'Stronger';
      statusTone = 'safe';
      strengthText =
        'This looks stronger than common passwords, especially if it is unique and not reused elsewhere.';
    }

    this.analysis.update((current) => ({
      ...current,
      score,
      length: value.length,
      mix,
      matchedDemo,
      statusLabel,
      statusTone,
      strengthText,
      resultTitle: 'Result',
      resultBody: matchedDemo
        ? 'This appears in the tiny built-in weak-password demo set.'
        : 'Ready for local analysis.'
    }));
  }

  private resetAnalysis(): void {
    this.analysis.set({
      score: 0,
      length: 0,
      mix: 'Not checked yet',
      matchedDemo: false,
      hash: 'Not generated yet',
      statusLabel: 'Waiting for input',
      statusTone: 'warn',
      strengthText: 'Enter a password to see its local-only analysis.',
      resultTitle: 'Result',
      resultBody: 'Nothing checked yet.'
    });
  }

  private buildResult(
    score: number,
    value: string,
    mix: string,
    matchedDemo: boolean,
    hash: string
  ): AnalysisResult {
    let statusLabel: AnalysisResult['statusLabel'] = 'Fair';
    let statusTone: AnalysisResult['statusTone'] = 'warn';
    let strengthText =
      'Better than the weakest options, but still not ideal. Add length and unpredictability.';

    if (score < 30) {
      statusLabel = 'Weak';
      statusTone = 'danger';
      strengthText =
        'This looks easy to guess or too close to common patterns. Avoid using it for real accounts.';
    } else if (score >= 60) {
      statusLabel = 'Stronger';
      statusTone = 'safe';
      strengthText =
        'This looks stronger than common passwords, especially if it is unique and not reused elsewhere.';
    }

    return {
      score,
      length: value.length,
      mix,
      matchedDemo,
      hash,
      statusLabel,
      statusTone,
      strengthText,
      resultTitle: matchedDemo ? 'Found in demo list' : 'Not found in demo list',
      resultBody: matchedDemo
        ? "Your input matches a very common weak password in this page's tiny local-only educational dataset. This shows how lookup-style sites can recognize weak passwords without truly decrypting them."
        : 'This password is not in the built-in weak-password demo set. That does not guarantee safety, but it shows how a lookup can return "not found" even though the system never reversed a hash.'
    };
  }

  private scorePassword(value: string): number {
    let score = 0;

    if (!value) {
      return 0;
    }

    if (value.length >= 8) score += 20;
    if (value.length >= 12) score += 20;
    if (/[a-z]/.test(value)) score += 15;
    if (/[A-Z]/.test(value)) score += 15;
    if (/[0-9]/.test(value)) score += 15;
    if (/[^A-Za-z0-9]/.test(value)) score += 15;

    const lower = value.toLowerCase();

    if (this.demoCommonPasswords.includes(lower)) score = Math.min(score, 18);
    if (/^(.)\1+$/.test(value)) score = Math.min(score, 12);
    if (/1234|abcd|qwer|password/i.test(value)) score = Math.min(score, 25);

    return Math.max(0, Math.min(100, score));
  }

  private describeMix(value: string): string {
    const parts: string[] = [];

    if (/[a-z]/.test(value)) parts.push('lowercase');
    if (/[A-Z]/.test(value)) parts.push('uppercase');
    if (/[0-9]/.test(value)) parts.push('numbers');
    if (/[^A-Za-z0-9]/.test(value)) parts.push('symbols');

    return parts.length ? parts.join(', ') : 'Very limited';
  }

  private async sha256Hex(text: string): Promise<string> {
    const buffer = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(text)
    );

    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
}