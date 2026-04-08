import { CommonModule, Location } from '@angular/common';
import { Component, computed, signal, inject } from '@angular/core';

interface AnalysisResult {
  score: number;
  length: number;
  mix: string;
  matchedDemo: boolean;
  hash: string;

  hasLower: boolean;
  hasUpper: boolean;
  hasNumber: boolean;
  hasSymbol: boolean;

  entropyBits: number;
  entropyLabel: string;
  crackTime: string;

  riskLabel: string;
  statusLabel: 'Waiting for input' | 'Weak' | 'Fair' | 'Stronger';
  statusTone: 'warn' | 'danger' | 'safe';

  strengthText: string;
  resultTitle: string;
  resultBody: string;

  patternFlags: string[];
  patternSummary: string;
  patternExplanation: string;
  matchExplanation: string;
  recommendations: string[];
}

@Component({
  selector: 'app-password-safety-lab',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './password-safety-lab.page.html',
  styleUrls: ['./password-safety-lab.page.scss']
})
export class PasswordSafetyLabPage {
  private readonly location = inject(Location);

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

    hasLower: false,
    hasUpper: false,
    hasNumber: false,
    hasSymbol: false,

    entropyBits: 0,
    entropyLabel: 'Not checked yet',
    crackTime: 'Unknown',

    riskLabel: 'Waiting',
    statusLabel: 'Waiting for input',
    statusTone: 'warn',

    strengthText: 'Enter a password to see its local-only analysis.',
    resultTitle: 'Result',
    resultBody: 'Nothing checked yet.',

    patternFlags: [],
    patternSummary: 'Waiting for analysis',
    patternExplanation: 'Type a password to inspect common weak patterns.',
    matchExplanation: 'No local check has run yet.',
    recommendations: [
      'Use a long unique passphrase.',
      'Avoid common words, names, and number endings.',
      'Do not reuse passwords across accounts.'
    ]
  });

  readonly meterWidth = computed(() => `${this.analysis().score}%`);

  goBack(): void {
    this.location.back();
  }

  async analyze(): Promise<void> {
    const value = this.password();

    if (!value.trim()) {
      this.resetAnalysis();
      return;
    }

    this.busy.set(true);

    try {
      const next = await this.buildFullAnalysis(value);
      this.analysis.set(next);
    } finally {
      this.busy.set(false);
    }
  }

  applySample(value: string): void {
    this.password.set(value);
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

    const preview = this.buildPreviewAnalysis(value);
    this.analysis.update((current) => ({
      ...current,
      ...preview,
      hash: value.length ? 'Press Analyze locally to generate SHA-256' : 'Not generated yet'
    }));
  }

  private resetAnalysis(): void {
    this.analysis.set({
      score: 0,
      length: 0,
      mix: 'Not checked yet',
      matchedDemo: false,
      hash: 'Not generated yet',

      hasLower: false,
      hasUpper: false,
      hasNumber: false,
      hasSymbol: false,

      entropyBits: 0,
      entropyLabel: 'Not checked yet',
      crackTime: 'Unknown',

      riskLabel: 'Waiting',
      statusLabel: 'Waiting for input',
      statusTone: 'warn',

      strengthText: 'Enter a password to see its local-only analysis.',
      resultTitle: 'Result',
      resultBody: 'Nothing checked yet.',

      patternFlags: [],
      patternSummary: 'Waiting for analysis',
      patternExplanation: 'Type a password to inspect common weak patterns.',
      matchExplanation: 'No local check has run yet.',
      recommendations: [
        'Use a long unique passphrase.',
        'Avoid common words, names, and number endings.',
        'Do not reuse passwords across accounts.'
      ]
    });
  }

  private async buildFullAnalysis(value: string): Promise<AnalysisResult> {
    const base = this.buildPreviewAnalysis(value);
    const hash = await this.sha256Hex(value);

    return {
      ...base,
      hash
    };
  }

  private buildPreviewAnalysis(value: string): Omit<AnalysisResult, 'hash'> {
    const trimmed = value.trim();
    const lower = trimmed.toLowerCase();

    const hasLower = /[a-z]/.test(trimmed);
    const hasUpper = /[A-Z]/.test(trimmed);
    const hasNumber = /[0-9]/.test(trimmed);
    const hasSymbol = /[^A-Za-z0-9]/.test(trimmed);

    const matchedDemo = this.demoCommonPasswords.includes(lower);
    const mix = this.describeMix(trimmed, hasLower, hasUpper, hasNumber, hasSymbol);
    const patternFlags = this.detectPatternFlags(trimmed);
    const entropyBits = this.estimateEntropyBits(trimmed, hasLower, hasUpper, hasNumber, hasSymbol);
    const entropyLabel = this.describeEntropy(entropyBits);
    const score = this.scorePassword(trimmed, matchedDemo, patternFlags, entropyBits);
    const crackTime = this.describeCrackTime(score, matchedDemo, entropyBits, trimmed.length);

    let statusLabel: AnalysisResult['statusLabel'] = 'Fair';
    let statusTone: AnalysisResult['statusTone'] = 'warn';
    let riskLabel = 'Moderate risk';
    let strengthText =
      'This is better than the weakest options, but it still looks improvable. Add more length and unpredictability.';

    if (score < 30) {
      statusLabel = 'Weak';
      statusTone = 'danger';
      riskLabel = 'High risk';
      strengthText =
        'This looks easy to guess, too common, or too pattern-based. It is not a good choice for real accounts.';
    } else if (score >= 70) {
      statusLabel = 'Stronger';
      statusTone = 'safe';
      riskLabel = 'Lower risk';
      strengthText =
        'This looks meaningfully stronger than common passwords. It becomes much safer when it is unique and not reused elsewhere.';
    }

    const patternSummary = this.buildPatternSummary(patternFlags);
    const patternExplanation = this.buildPatternExplanation(patternFlags, trimmed, matchedDemo);
    const matchExplanation = matchedDemo
      ? 'This matches a very common weak password in the tiny local educational dictionary.'
      : trimmed.length
        ? 'This was not found in the tiny local educational dictionary. That does not guarantee real-world safety.'
        : 'Waiting for input.';

    const recommendations = this.buildRecommendations(
      trimmed,
      matchedDemo,
      hasLower,
      hasUpper,
      hasNumber,
      hasSymbol,
      patternFlags
    );

    const resultTitle = matchedDemo
      ? 'Found in weak demo dictionary'
      : 'No demo-dictionary match found';

    const resultBody = matchedDemo
      ? 'This password appears in a small built-in weak-password list. That demonstrates how some lookup-style services can recognize weak passwords without truly decrypting anything.'
      : 'This password was not found in the small built-in weak-password list. That only means it is not in this tiny demo set — not that it is automatically safe. Length, uniqueness, and unpredictability still matter.';

    return {
      score,
      length: trimmed.length,
      mix,
      matchedDemo,
      hasLower,
      hasUpper,
      hasNumber,
      hasSymbol,
      entropyBits,
      entropyLabel,
      crackTime,
      riskLabel,
      statusLabel,
      statusTone,
      strengthText,
      resultTitle,
      resultBody,
      patternFlags,
      patternSummary,
      patternExplanation,
      matchExplanation,
      recommendations
    };
  }

  private scorePassword(
    value: string,
    matchedDemo: boolean,
    patternFlags: string[],
    entropyBits: number
  ): number {
    if (!value) {
      return 0;
    }

    let score = 0;

    if (value.length >= 8) score += 16;
    if (value.length >= 12) score += 18;
    if (value.length >= 16) score += 16;
    if (/[a-z]/.test(value)) score += 10;
    if (/[A-Z]/.test(value)) score += 10;
    if (/[0-9]/.test(value)) score += 10;
    if (/[^A-Za-z0-9]/.test(value)) score += 12;

    if (entropyBits >= 40) score += 8;
    if (entropyBits >= 60) score += 8;
    if (entropyBits >= 80) score += 8;

    if (matchedDemo) score = Math.min(score, 15);

    if (patternFlags.includes('Very short')) score -= 18;
    if (patternFlags.includes('Repeated character pattern')) score -= 16;
    if (patternFlags.includes('Sequential pattern')) score -= 14;
    if (patternFlags.includes('Common password keyword')) score -= 18;
    if (patternFlags.includes('Predictable number ending')) score -= 10;
    if (patternFlags.includes('Looks like a simple word + numbers')) score -= 12;

    return Math.max(0, Math.min(100, score));
  }

  private describeMix(
    value: string,
    hasLower: boolean,
    hasUpper: boolean,
    hasNumber: boolean,
    hasSymbol: boolean
  ): string {
    if (!value) {
      return 'Not checked yet';
    }

    const parts: string[] = [];

    if (hasLower) parts.push('lowercase');
    if (hasUpper) parts.push('uppercase');
    if (hasNumber) parts.push('numbers');
    if (hasSymbol) parts.push('symbols');

    return parts.length ? parts.join(', ') : 'Very limited';
  }

  private detectPatternFlags(value: string): string[] {
    const flags: string[] = [];
    const lower = value.toLowerCase();

    if (value.length < 8) flags.push('Very short');
    if (/^(.)\1+$/.test(value)) flags.push('Repeated character pattern');
    if (/1234|2345|3456|abcd|qwer|asdf/i.test(value)) flags.push('Sequential pattern');
    if (/password|admin|welcome|login|qwerty|letmein|india/i.test(lower)) {
      flags.push('Common password keyword');
    }
    if (/[A-Za-z]+[0-9]{1,4}$/.test(value)) {
      flags.push('Predictable number ending');
    }
    if (/^[A-Za-z]+[0-9]+$/.test(value)) {
      flags.push('Looks like a simple word + numbers');
    }

    return flags;
  }

  private estimateEntropyBits(
    value: string,
    hasLower: boolean,
    hasUpper: boolean,
    hasNumber: boolean,
    hasSymbol: boolean
  ): number {
    if (!value) {
      return 0;
    }

    let pool = 0;

    if (hasLower) pool += 26;
    if (hasUpper) pool += 26;
    if (hasNumber) pool += 10;
    if (hasSymbol) pool += 33;

    if (!pool) {
      return 0;
    }

    const raw = value.length * Math.log2(pool);

    let penalty = 0;
    if (/^[A-Za-z]+[0-9]+$/.test(value)) penalty += 10;
    if (/1234|abcd|qwer|password/i.test(value)) penalty += 12;
    if (/^(.)\1+$/.test(value)) penalty += 18;

    return Math.max(0, Math.round(raw - penalty));
  }

  private describeEntropy(bits: number): string {
    if (!bits) return 'Not checked yet';
    if (bits < 35) return `${bits} bits · Very low`;
    if (bits < 55) return `${bits} bits · Low`;
    if (bits < 75) return `${bits} bits · Moderate`;
    if (bits < 95) return `${bits} bits · Good`;
    return `${bits} bits · Strong`;
  }

  private describeCrackTime(
    score: number,
    matchedDemo: boolean,
    entropyBits: number,
    length: number
  ): string {
    if (!length) return 'Unknown';
    if (matchedDemo || score < 20) return 'Likely instant';
    if (entropyBits < 35) return 'Very fast';
    if (entropyBits < 55) return 'Fast';
    if (entropyBits < 75) return 'Moderate difficulty';
    if (entropyBits < 95) return 'Harder to guess';
    return 'Difficult to guess';
  }

  private buildPatternSummary(flags: string[]): string {
    if (!flags.length) return 'No obvious weak pattern detected';
    if (flags.length === 1) return '1 weak pattern detected';
    return `${flags.length} weak patterns detected`;
  }

  private buildPatternExplanation(
    flags: string[],
    value: string,
    matchedDemo: boolean
  ): string {
    if (!value) {
      return 'Type a password to inspect common weak patterns.';
    }

    if (matchedDemo) {
      return 'This input matches a known weak password in the local demo list, which is a strong warning signal by itself.';
    }

    if (!flags.length) {
      return 'This input does not show the most obvious weak patterns used by many common passwords. That is a positive sign, though uniqueness still matters.';
    }

    return 'This input includes patterns commonly seen in weak passwords, which reduces real-world resistance even if the characters look varied at first glance.';
  }

  private buildRecommendations(
    value: string,
    matchedDemo: boolean,
    hasLower: boolean,
    hasUpper: boolean,
    hasNumber: boolean,
    hasSymbol: boolean,
    flags: string[]
  ): string[] {
    const tips: string[] = [];

    if (matchedDemo) {
      tips.push('Replace this entirely. A password found in a common dictionary should not be reused anywhere.');
    }

    if (value.length < 12) {
      tips.push('Increase the length to at least 12–16 characters.');
    }

    if (!(hasLower && hasUpper && hasNumber)) {
      tips.push('Use a broader mix of uppercase, lowercase, and numbers.');
    }

    if (!hasSymbol) {
      tips.push('Add a symbol if it fits your password policy.');
    }

    if (flags.includes('Predictable number ending') || flags.includes('Looks like a simple word + numbers')) {
      tips.push('Avoid simple word-plus-number formats like name123 or welcome2024.');
    }

    if (flags.includes('Sequential pattern')) {
      tips.push('Avoid sequences like 1234, abcd, qwer, or keyboard-style patterns.');
    }

    if (flags.includes('Repeated character pattern')) {
      tips.push('Do not repeat the same character across the whole password.');
    }

    if (!tips.length) {
      tips.push('Keep it unique for every account.');
      tips.push('A password manager makes strong unique passwords much easier to maintain.');
      tips.push('Long passphrases with unrelated words are often easier to remember and harder to guess.');
    }

    return tips.slice(0, 4);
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