import { Component, computed, signal, Inject, PLATFORM_ID } from '@angular/core';
import { CommonModule, DOCUMENT, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Title, Meta } from '@angular/platform-browser';

@Component({
  standalone: true,
  selector: 'app-hash-cracker-page',
  imports: [CommonModule, FormsModule],
  templateUrl: './hash-cracker.page.html',
  styleUrls: ['./hash-cracker.page.scss'],
})
export class HashCrackerPage {
  // Input
  hashInput = signal<string>('');
  hashType = signal<'md5' | 'sha1' | 'sha256' | 'sha512' | 'bcrypt'>('sha256');
  
  // State
  isChecking = signal<boolean>(false);
  result = signal<{
    cracked: boolean;
    plaintext?: string;
    attempts?: number;
    timeMs?: number;
    strength?: 'very-weak' | 'weak' | 'moderate' | 'strong';
  } | null>(null);

  // Common weak passwords and patterns
  private readonly COMMON_PASSWORDS = [
    '123456', '123456789', '12345678', '1234567', '12345',
    'password', 'qwerty', 'abc123', '111111', '1q2w3e4r',
    'admin', 'root', 'letmein', 'welcome', 'monkey',
    'dragon', 'master', 'sunshine', 'princess', 'football',
    'shadow', 'michael', 'superman', 'batman', 'iloveyou',
    'test', 'user', 'demo', 'guest', 'info',
    'pass', 'pass123', 'password123', 'admin123', 'root123',
    'qwerty123', 'abc', '000000', '101010', '654321',
    'charlie', 'john', 'jane', 'hello', 'world',
    '2023', '2024', '2025', '2026', '2020',
  ];

  constructor(
    @Inject(DOCUMENT) private doc: any,
    @Inject(PLATFORM_ID) private platformId: Object,
    private title: Title,
    private meta: Meta
  ) {
    this.title.setTitle('Hash Cracker — Test Key Strength | SmartUtilities');
    this.meta.updateTag({
      name: 'description',
      content: 'Test if your hashes or encrypted keys can be cracked. Privacy-first tool that runs locally in your browser.',
    });
  }

  async checkHash() {
    if (!this.hashInput().trim()) {
      return;
    }

    this.isChecking.set(true);
    this.result.set(null);

    try {
      const result = await this.attemptCrack(
        this.hashInput().trim(),
        this.hashType(),
        10000 // 10 second timeout
      );
      this.result.set(result);
    } catch (error) {
      this.result.set({
        cracked: false,
        plaintext: undefined,
        attempts: 0,
        timeMs: 0,
      });
    } finally {
      this.isChecking.set(false);
    }
  }

  private async attemptCrack(
    hash: string,
    hashType: string,
    timeoutMs: number
  ): Promise<{
    cracked: boolean;
    plaintext?: string;
    attempts?: number;
    timeMs?: number;
    strength?: 'very-weak' | 'weak' | 'moderate' | 'strong';
  }> {
    const startTime = performance.now();
    const deadline = startTime + timeoutMs;
    let attempts = 0;

    // Prepare wordlist
    const passwords = [...this.COMMON_PASSWORDS];

    // Add numeric variations
    for (let i = 0; i <= 9999; i++) {
      if (performance.now() > deadline) break;
      passwords.push(String(i).padStart(4, '0'));
    }

    // Remove duplicates
    const uniquePasswords = [...new Set(passwords)];

    // Try to crack
    for (const candidate of uniquePasswords) {
      if (performance.now() > deadline) break;

      attempts++;

      try {
        const hashedCandidate = await this.hashPassword(candidate, hashType);
        if (hashedCandidate.toLowerCase() === hash.toLowerCase()) {
          const timeElapsed = performance.now() - startTime;
          const strength = this.assessStrength(candidate);
          return {
            cracked: true,
            plaintext: candidate,
            attempts,
            timeMs: Math.round(timeElapsed),
            strength,
          };
        }
      } catch (e) {
        // Continue on error
      }

      // Yield to allow UI updates
      if (attempts % 100 === 0) {
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }

    const timeElapsed = performance.now() - startTime;
    return {
      cracked: false,
      attempts,
      timeMs: Math.round(timeElapsed),
    };
  }

  private async hashPassword(password: string, algorithm: string): Promise<string> {
    const enc = new TextEncoder();
    const data = enc.encode(password);

    switch (algorithm) {
      case 'md5': {
        // Use md5 if available, fallback to simulating
        try {
          const result = await (window as any).md5(password);
          return result;
        } catch {
          return this.simpleMd5(password);
        }
      }

      case 'sha1': {
        const hashBuffer = await crypto.subtle.digest('SHA-1', data);
        return this.bufferToHex(hashBuffer);
      }

      case 'sha256': {
        const hashBuffer = await crypto.subtle.digest('SHA-256', data);
        return this.bufferToHex(hashBuffer);
      }

      case 'sha512': {
        const hashBuffer = await crypto.subtle.digest('SHA-512', data);
        return this.bufferToHex(hashBuffer);
      }

      case 'bcrypt': {
        // BCrypt is harder to crack - would need bcryptjs
        // For now, return as is (won't match)
        return password;
      }

      default:
        return password;
    }
  }

  private bufferToHex(buffer: ArrayBuffer): string {
    const hashArray = Array.from(new Uint8Array(buffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  // Simple implementation for demonstration
  private simpleMd5(str: string): string {
    // Note: This is NOT a real MD5 implementation
    // For real MD5, you'd use a library like crypto-js
    // This is just a placeholder
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32bit integer
    }
    return Math.abs(hash).toString(16);
  }

  private assessStrength(password: string): 'very-weak' | 'weak' | 'moderate' | 'strong' {
    let score = 0;

    // Length
    if (password.length < 6) score += 1;
    else if (password.length < 10) score += 2;
    else if (password.length < 14) score += 3;
    else score += 4;

    // Character diversity
    if (/[a-z]/.test(password)) score += 1;
    if (/[A-Z]/.test(password)) score += 1;
    if (/[0-9]/.test(password)) score += 1;
    if (/[!@#$%^&*()_+=\[\]{};:'",.<>?/\\|\-~`]/.test(password)) score += 2;

    // Common patterns
    if (/123|456|789|qwerty|asdf|password/.test(password.toLowerCase())) {
      score = Math.max(0, score - 2);
    }

    if (score <= 3) return 'very-weak';
    if (score <= 5) return 'weak';
    if (score <= 7) return 'moderate';
    return 'strong';
  }

  clear() {
    this.hashInput.set('');
    this.result.set(null);
  }

  copy(text: string) {
    if (!text) return;
    
    const nav = globalThis.navigator as any;
    if (nav?.clipboard?.writeText && (globalThis as any).isSecureContext) {
      nav.clipboard.writeText(text).catch(() => {
        alert('Failed to copy');
      });
    }
  }

  onHashInput(event: Event) {
    const target = event.target as HTMLTextAreaElement;
    this.hashInput.set(target.value);
  }

  onHashTypeChange(event: Event) {
    const target = event.target as HTMLSelectElement;
    this.hashType.set(target.value as 'md5' | 'sha1' | 'sha256' | 'sha512' | 'bcrypt');
  }
}
