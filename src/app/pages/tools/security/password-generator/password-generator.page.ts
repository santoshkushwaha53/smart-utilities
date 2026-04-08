import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

type GeneratorMode = 'password' | 'passphrase' | 'pin';

@Component({
  selector: 'app-password-generator',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './password-generator.page.html',
  styleUrls: ['./password-generator.page.scss']
})
export class PasswordGeneratorPage implements OnInit {
  readonly backUrl = '/tools/security/security-tools-home';

  readonly trustHero = {
    enabled: true,
    title: 'Pro Password Generator',
    subtitle:
      'Generate strong passwords, passphrases, PINs, and bulk security credentials fully in your browser. No uploads, no signup, private by default.',
    showFeatures: true
  };

  readonly mode = signal<GeneratorMode>('password');

  readonly length = signal(16);
  readonly useLowercase = signal(true);
  readonly useUppercase = signal(true);
  readonly useNumbers = signal(true);
  readonly useSymbols = signal(true);
  readonly excludeAmbiguous = signal(true);

  readonly generatedPassword = signal('');
  readonly showPassword = signal(false);

  readonly passphraseWords = signal(4);
  readonly passphraseSeparator = signal('-');
  readonly passphraseCapitalize = signal(false);
  readonly passphraseIncludeNumber = signal(false);

  readonly pinLength = signal(6);

  readonly bulkCount = signal(5);
  readonly bulkResults = signal<string[]>([]);

  readonly copied = signal(false);
  readonly toastMessage = signal('');
  readonly toastVisible = signal(false);

  readonly sessionHistory = signal<string[]>([]);

  readonly lowercaseChars = 'abcdefghijklmnopqrstuvwxyz';
  readonly uppercaseChars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  readonly numberChars = '0123456789';
  readonly symbolChars = '!@#$%^&*()_+-=[]{};:,.<>?/~';

  readonly wordBank = [
    'river', 'mango', 'planet', 'silver', 'tiger', 'cloud', 'forest', 'rocket',
    'sunset', 'ocean', 'valley', 'candle', 'breeze', 'castle', 'pepper', 'lotus',
    'comet', 'winter', 'summer', 'meadow', 'thunder', 'violet', 'harbor', 'stone',
    'falcon', 'copper', 'shadow', 'golden', 'island', 'pencil', 'garden', 'marble',
    'signal', 'saffron', 'ember', 'pearl', 'glacier', 'bamboo', 'dolphin', 'saturn',
    'orchid', 'lantern', 'butter', 'crystal', 'anchor', 'desert', 'stream', 'mirror'
  ];

  readonly strength = computed(() => {
    const value = this.generatedPassword();
    const entropy = this.calculateEntropy(value);
    let label = 'Weak';
    let percent = 20;

    if (entropy >= 40) {
      label = 'Fair';
      percent = 45;
    }
    if (entropy >= 60) {
      label = 'Strong';
      percent = 72;
    }
    if (entropy >= 80) {
      label = 'Very Strong';
      percent = 100;
    }

    return { label, percent, entropy };
  });

  ngOnInit(): void {
    this.loadHistory();
    this.generateCurrent();
  }

  isDarkTheme(): boolean {
    if (typeof document === 'undefined') return true;
    return (
      document.body.classList.contains('dark') ||
      document.documentElement.classList.contains('dark') ||
      document.documentElement.getAttribute('data-theme') === 'dark'
    );
  }

  setMode(mode: GeneratorMode): void {
    this.mode.set(mode);
    this.bulkResults.set([]);
    this.generateCurrent();
  }

  setPreset(type: 'easy' | 'strong' | 'banking' | 'wifi'): void {
    if (type === 'easy') {
      this.length.set(12);
      this.useLowercase.set(true);
      this.useUppercase.set(true);
      this.useNumbers.set(true);
      this.useSymbols.set(false);
      this.excludeAmbiguous.set(true);
    } else if (type === 'strong') {
      this.length.set(16);
      this.useLowercase.set(true);
      this.useUppercase.set(true);
      this.useNumbers.set(true);
      this.useSymbols.set(true);
      this.excludeAmbiguous.set(true);
    } else if (type === 'banking') {
      this.length.set(24);
      this.useLowercase.set(true);
      this.useUppercase.set(true);
      this.useNumbers.set(true);
      this.useSymbols.set(true);
      this.excludeAmbiguous.set(false);
    } else if (type === 'wifi') {
      this.length.set(20);
      this.useLowercase.set(true);
      this.useUppercase.set(true);
      this.useNumbers.set(true);
      this.useSymbols.set(false);
      this.excludeAmbiguous.set(true);
    }

    this.mode.set('password');
    this.generateCurrent();
  }

  toggleBoolean(target: ReturnType<typeof signal<boolean>>): void {
    target.set(!target());
    this.generateCurrent();
  }

  onLengthChange(value: string | number): void {
    this.length.set(Number(value));
    this.generateCurrent();
  }

  onPassphraseWordsChange(value: string | number): void {
    this.passphraseWords.set(Number(value));
    this.generateCurrent();
  }

  onPinLengthChange(value: string | number): void {
    this.pinLength.set(Number(value));
    this.generateCurrent();
  }

  onBulkCountChange(value: string | number): void {
    this.bulkCount.set(Number(value));
  }

  generateCurrent(): void {
    let value = '';

    if (this.mode() === 'password') {
      value = this.generatePassword();
    } else if (this.mode() === 'passphrase') {
      value = this.generatePassphrase();
    } else {
      value = this.generatePin();
    }

    this.generatedPassword.set(value);
    this.saveToHistory(value);
  }

  generateBulk(): void {
    const count = Math.max(1, Math.min(100, this.bulkCount()));
    const results: string[] = [];

    for (let i = 0; i < count; i++) {
      if (this.mode() === 'password') {
        results.push(this.generatePassword(false));
      } else if (this.mode() === 'passphrase') {
        results.push(this.generatePassphrase(false));
      } else {
        results.push(this.generatePin(false));
      }
    }

    this.bulkResults.set(results);
    results.forEach((item) => this.saveToHistory(item, false));
    this.showToast(`${results.length} items generated`);
  }

  async copyPassword(): Promise<void> {
    const value = this.generatedPassword();
    if (!value) return;

    try {
      await navigator.clipboard.writeText(value);
      this.copied.set(true);
      this.showToast('Copied to clipboard');
      window.setTimeout(() => this.copied.set(false), 1600);
    } catch (error) {
      console.error('Copy failed:', error);
      this.showToast('Copy failed');
    }
  }

  async copyBulkItem(value: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      this.showToast('Copied');
    } catch (error) {
      console.error(error);
      this.showToast('Copy failed');
    }
  }

  copyAllBulk(): void {
    const text = this.bulkResults().join('\n');
    if (!text) return;

    navigator.clipboard.writeText(text)
      .then(() => this.showToast('All results copied'))
      .catch(() => this.showToast('Copy failed'));
  }

  downloadTxt(): void {
    const lines: string[] = [];

    lines.push(`SmartUtilitiesAI ${this.mode().toUpperCase()} EXPORT`);
    lines.push(`Generated: ${new Date().toLocaleString()}`);
    lines.push('');

    if (this.generatedPassword()) {
      lines.push('Current Result:');
      lines.push(this.generatedPassword());
      lines.push('');
    }

    if (this.bulkResults().length) {
      lines.push('Bulk Results:');
      lines.push(...this.bulkResults());
      lines.push('');
    }

    if (this.sessionHistory().length) {
      lines.push('Session History:');
      lines.push(...this.sessionHistory());
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');

    anchor.href = url;
    anchor.download = `smartutilitiesai-${this.mode()}-${stamp}.txt`;
    anchor.click();

    URL.revokeObjectURL(url);
    this.showToast('TXT downloaded');
  }

  clearHistory(): void {
    this.sessionHistory.set([]);
    sessionStorage.removeItem('su-password-generator-history');
    this.showToast('Session history cleared');
  }

  private generatePassword(saveHistory = true): string {
    const selectedSets: string[] = [];
    let allChars = '';

    const filterAmbiguous = (chars: string): string => {
      if (!this.excludeAmbiguous()) return chars;
      return chars.replace(/[O0l1I]/g, '');
    };

    if (this.useLowercase()) {
      const chars = filterAmbiguous(this.lowercaseChars);
      selectedSets.push(chars);
      allChars += chars;
    }
    if (this.useUppercase()) {
      const chars = filterAmbiguous(this.uppercaseChars);
      selectedSets.push(chars);
      allChars += chars;
    }
    if (this.useNumbers()) {
      const chars = filterAmbiguous(this.numberChars);
      selectedSets.push(chars);
      allChars += chars;
    }
    if (this.useSymbols()) {
      const chars = filterAmbiguous(this.symbolChars);
      selectedSets.push(chars);
      allChars += chars;
    }

    if (!allChars) return '';

    const finalLength = Math.max(this.length(), selectedSets.length);
    const chars: string[] = [];

    for (const set of selectedSets) {
      chars.push(set[this.getSecureRandomInt(set.length)]);
    }

    while (chars.length < finalLength) {
      chars.push(allChars[this.getSecureRandomInt(allChars.length)]);
    }

    this.secureShuffle(chars);
    const result = chars.join('');

    if (saveHistory) this.saveToHistory(result);
    return result;
  }

  private generatePassphrase(saveHistory = true): string {
    const wordsCount = Math.max(3, Math.min(10, this.passphraseWords()));
    const words: string[] = [];

    for (let i = 0; i < wordsCount; i++) {
      let word = this.wordBank[this.getSecureRandomInt(this.wordBank.length)];

      if (this.passphraseCapitalize()) {
        word = word.charAt(0).toUpperCase() + word.slice(1);
      }

      words.push(word);
    }

    let result = words.join(this.passphraseSeparator() || '-');

    if (this.passphraseIncludeNumber()) {
      result += `${this.passphraseSeparator() || '-'}${this.getSecureRandomInt(9000) + 1000}`;
    }

    if (saveHistory) this.saveToHistory(result);
    return result;
  }

  private generatePin(saveHistory = true): string {
    const length = Math.max(4, Math.min(12, this.pinLength()));
    let result = '';

    for (let i = 0; i < length; i++) {
      result += this.numberChars[this.getSecureRandomInt(10)];
    }

    if (saveHistory) this.saveToHistory(result);
    return result;
  }

  getVisibleValue(): string {
    if (this.showPassword()) return this.generatedPassword();
    return '•'.repeat(Math.max(this.generatedPassword().length, 8));
  }

  calculateEntropy(value: string): number {
    if (!value) return 0;

    let pool = 0;

    if (/[a-z]/.test(value)) pool += 26;
    if (/[A-Z]/.test(value)) pool += 26;
    if (/[0-9]/.test(value)) pool += 10;
    if (/[^A-Za-z0-9]/.test(value)) pool += 32;

    if (this.mode() === 'passphrase') {
      pool = this.wordBank.length;
      const words = value.split(this.passphraseSeparator() || '-').filter(Boolean).length;
      return Math.round(words * Math.log2(pool));
    }

    if (this.mode() === 'pin') {
      pool = 10;
    }

    return Math.round(value.length * Math.log2(Math.max(pool, 1)));
  }

  private saveToHistory(value: string, dedupeTop = true): void {
    if (!value) return;

    const current = [...this.sessionHistory()];

    if (dedupeTop && current[0] === value) {
      return;
    }

    const next = [value, ...current.filter((item) => item !== value)].slice(0, 20);
    this.sessionHistory.set(next);
    sessionStorage.setItem('su-password-generator-history', JSON.stringify(next));
  }

  private loadHistory(): void {
    try {
      const raw = sessionStorage.getItem('su-password-generator-history');
      if (!raw) return;

      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        this.sessionHistory.set(parsed.slice(0, 20));
      }
    } catch (error) {
      console.error('History load failed', error);
    }
  }

  private showToast(message: string): void {
    this.toastMessage.set(message);
    this.toastVisible.set(true);

    window.clearTimeout((this as any)._toastTimer);
    (this as any)._toastTimer = window.setTimeout(() => {
      this.toastVisible.set(false);
    }, 1800);
  }

  private getSecureRandomInt(max: number): number {
    if (max <= 0) return 0;

    const array = new Uint32Array(1);
    const maxUint = 0xffffffff;
    const limit = Math.floor(maxUint / max) * max;
    let random = 0;

    do {
      crypto.getRandomValues(array);
      random = array[0];
    } while (random >= limit);

    return random % max;
  }

  private secureShuffle(items: string[]): void {
    for (let i = items.length - 1; i > 0; i--) {
      const j = this.getSecureRandomInt(i + 1);
      [items[i], items[j]] = [items[j], items[i]];
    }
  }
}