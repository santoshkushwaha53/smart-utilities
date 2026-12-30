import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { WEB_TRUST_TOOLS } from './web-trust.data';

type ConfidenceLevel = 'High confidence' | 'Medium confidence' | 'Needs review' | 'Low confidence';
type VerdictTone = 'good' | 'warn' | 'risk';

@Component({
  selector: 'app-web-trust-detail-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './web-trust-detail.page.html',
  styleUrls: ['./web-trust-detail.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WebTrustDetailPage {
  private readonly route = inject(ActivatedRoute);

  protected readonly tool = computed(() => {
    const slug = this.route.snapshot.paramMap.get('slug') || '';
    return WEB_TRUST_TOOLS.find((x) => x.slug === slug) || WEB_TRUST_TOOLS[0];
  });

  protected readonly related = computed(() => {
    const current = this.tool();
    return WEB_TRUST_TOOLS.filter((x) => x.slug !== current.slug).slice(0, 3);
  });

  protected readonly urlInput = signal('https://www.smartutilitiesai.com');
  protected readonly inputError = signal('');
  protected readonly hasAnalyzed = signal(false);

  protected readonly trustSummary = signal('Awaiting analysis');
  protected readonly trustSummaryDesc = signal(
    'Run an analysis to review trust signals, URL structure, protocol quality, and possible warning patterns.'
  );

  protected readonly coreSignalsTitle = signal('No data yet');
  protected readonly coreSignalsDesc = signal(
    'HTTPS, URL structure, suspicious wording, domain style, and general trust indicators.'
  );

  protected readonly userGuidanceTitle = signal('Tips ready');
  protected readonly userGuidanceDesc = signal(
    'You will see practical guidance here after analysis.'
  );

  protected readonly verdictTone = signal<VerdictTone>('warn');
  protected readonly riskScore = signal(0);

  protected readonly parsedDomain = signal('');
  protected readonly parsedProtocol = signal('');
  protected readonly parsedPath = signal('');
  protected readonly parsedTld = signal('');
  protected readonly normalizedUrl = signal('');

  protected readonly safeLines = signal<string[]>([]);
  protected readonly riskLines = signal<string[]>([]);
  protected readonly reviewLines = signal<string[]>([]);
  protected readonly technicalLines = signal<string[]>([]);
  protected readonly recommendations = signal<string[]>([]);

  protected readonly analysisHeadline = signal('No analysis yet');
  protected readonly analysisNarrative = signal(
    'Enter a website address to generate a detailed trust-oriented review.'
  );

  protected analyze(): void {
    const raw = this.urlInput().trim();

    this.inputError.set('');
    this.hasAnalyzed.set(false);
    this.safeLines.set([]);
    this.riskLines.set([]);
    this.reviewLines.set([]);
    this.technicalLines.set([]);
    this.recommendations.set([]);

    if (!raw) {
      this.inputError.set('Please enter a website URL or domain.');
      this.resetCards();
      return;
    }

    const normalized = this.normalizeUrl(raw);
    if (!normalized) {
      this.inputError.set('Please enter a valid website address like example.com or https://example.com.');
      this.resetCards();
      return;
    }

    let url: URL;
    try {
      url = new URL(normalized);
    } catch {
      this.inputError.set('This website address could not be parsed. Please review the format and try again.');
      this.resetCards();
      return;
    }

    const host = url.hostname.toLowerCase();
    const protocol = url.protocol.replace(':', '');
    const path = url.pathname || '/';
    const tld = this.getTld(host);

    this.normalizedUrl.set(url.toString());
    this.parsedDomain.set(host);
    this.parsedProtocol.set(protocol);
    this.parsedPath.set(path);
    this.parsedTld.set(tld);

    const safeSignals: string[] = [];
    const riskSignals: string[] = [];
    const reviewSignals: string[] = [];
    const technicalNotes: string[] = [];
    const nextSteps: string[] = [];

    // Protocol checks
    if (protocol === 'https') {
      safeSignals.push('The website uses HTTPS, which is the expected baseline for modern websites.');
      technicalNotes.push('Secure protocol detected: HTTPS');
    } else {
      riskSignals.push('The website does not use HTTPS. Users should avoid entering passwords, payment details, or personal data.');
      technicalNotes.push('Insecure protocol detected: HTTP');
    }

    // Host structure
    if (host.startsWith('www.')) {
      technicalNotes.push('The hostname uses a standard www subdomain.');
    } else {
      technicalNotes.push('The hostname does not use a www subdomain.');
    }

    if (host.length <= 30) {
      safeSignals.push('The domain length looks fairly normal and readable.');
    } else if (host.length <= 40) {
      reviewSignals.push('The domain is somewhat long, so users should read it carefully.');
    } else {
      riskSignals.push('The domain is unusually long, which can be a warning sign for confusing or deceptive URLs.');
    }

    // Characters
    if (host.includes('-')) {
      reviewSignals.push('The domain contains hyphens. This is not always unsafe, but users should double-check the spelling carefully.');
    }

    if (/\d/.test(host)) {
      reviewSignals.push('The domain contains numbers. Some legitimate sites use numbers, but it can also appear in lookalike domains.');
    }

    // TLD
    if (['com', 'org', 'net', 'io', 'ai', 'co', 'app', 'dev'].includes(tld)) {
      safeSignals.push(`The domain uses a common top-level extension (.${tld}).`);
    } else if (['xyz', 'top', 'click', 'buzz', 'shop', 'live'].includes(tld)) {
      reviewSignals.push(`The domain uses .${tld}, which should be reviewed carefully along with other signals.`);
    } else if (tld) {
      technicalNotes.push(`Top-level domain detected: .${tld}`);
    }

    // Suspicious words
    const suspiciousWords = [
      'login',
      'verify',
      'secure',
      'account',
      'wallet',
      'bank',
      'payment',
      'claim',
      'bonus',
      'free',
      'gift',
      'reward',
      'update',
      'crypto',
      'airdrop',
      'support',
    ];
    const matchedSuspicious = suspiciousWords.filter((w) => host.includes(w) || path.includes(w));
    if (matchedSuspicious.length) {
      riskSignals.push(
        `Sensitive or attention-grabbing wording was found in the URL: ${matchedSuspicious.slice(0, 6).join(', ')}.`
      );
    }

    // Brand impersonation hints
    const wellKnownBrands = [
      'google',
      'facebook',
      'instagram',
      'whatsapp',
      'paypal',
      'amazon',
      'apple',
      'microsoft',
      'netflix',
      'telegram',
    ];
    const matchedBrands = wellKnownBrands.filter((b) => host.includes(b));
    if (matchedBrands.length && !this.looksLikeOfficialBrandHost(host, matchedBrands)) {
      riskSignals.push(
        `The domain contains brand-like wording (${matchedBrands.join(', ')}), so users should verify that it is an official website and not an imitation.`
      );
    }

    // Path review
    if (path.length > 50) {
      reviewSignals.push('The page path is long and should be reviewed carefully for unusual or misleading structure.');
    }

    if (path.includes('login') || path.includes('signin') || path.includes('payment') || path.includes('verify')) {
      reviewSignals.push('The path suggests a sensitive action page such as login, verification, or payment.');
    }

    // Query review
    if (url.search.length > 100) {
      reviewSignals.push('The URL includes a long query string. Long tracking or redirect parameters should be reviewed carefully.');
    }

    // Local/dev
    if (host === 'localhost' || host === '127.0.0.1') {
      safeSignals.push('This appears to be a local development address.');
      technicalNotes.push('Environment looks local/private rather than public internet.');
    }

    // Recommendation engine
    if (protocol !== 'https') {
      nextSteps.push('Do not enter passwords or payment details on non-HTTPS pages.');
    }
    if (matchedBrands.length) {
      nextSteps.push('Confirm the brand domain manually from a trusted search result or official app before continuing.');
    }
    if (matchedSuspicious.length) {
      nextSteps.push('Be cautious with urgent claims, rewards, verification prompts, or crypto-related promises.');
    }
    if (!matchedSuspicious.length && protocol === 'https') {
      nextSteps.push('Check the About, Contact, Privacy Policy, and Terms pages before trusting the site fully.');
    }
    nextSteps.push('Search for independent reviews or references before downloading files or making payments.');
    nextSteps.push('Verify the spelling of the domain carefully, especially on banking, wallet, and account-related pages.');

    const score = this.calculateScore(protocol, safeSignals, riskSignals, reviewSignals, host, tld);
    const confidence = this.getConfidence(score);

    this.riskScore.set(score);
    this.verdictTone.set(this.getTone(confidence));

    this.trustSummary.set(confidence);
    this.trustSummaryDesc.set(this.buildSummaryDescription(confidence, score, safeSignals.length, riskSignals.length, reviewSignals.length));

    this.coreSignalsTitle.set(
      `${safeSignals.length} positive • ${reviewSignals.length} review • ${riskSignals.length} warning`
    );
    this.coreSignalsDesc.set(
      'This analysis reviews protocol quality, URL structure, suspicious wording, top-level domain style, and basic impersonation signals.'
    );

    this.userGuidanceTitle.set(this.buildGuidanceTitle(confidence));
    this.userGuidanceDesc.set(this.buildGuidanceDescription(confidence));

    this.analysisHeadline.set(this.buildHeadline(confidence));
    this.analysisNarrative.set(
      this.buildNarrative(confidence, host, protocol, safeSignals.length, riskSignals.length, reviewSignals.length)
    );

    this.safeLines.set(safeSignals);
    this.riskLines.set(riskSignals);
    this.reviewLines.set(reviewSignals);
    this.technicalLines.set(technicalNotes);
    this.recommendations.set(nextSteps);

    this.hasAnalyzed.set(true);
  }

  protected clear(): void {
    this.urlInput.set('');
    this.inputError.set('');
    this.normalizedUrl.set('');
    this.parsedDomain.set('');
    this.parsedProtocol.set('');
    this.parsedPath.set('');
    this.parsedTld.set('');
    this.safeLines.set([]);
    this.riskLines.set([]);
    this.reviewLines.set([]);
    this.technicalLines.set([]);
    this.recommendations.set([]);
    this.hasAnalyzed.set(false);
    this.riskScore.set(0);
    this.analysisHeadline.set('No analysis yet');
    this.analysisNarrative.set('Enter a website address to generate a detailed trust-oriented review.');
    this.resetCards();
  }

  private resetCards(): void {
    this.trustSummary.set('Awaiting analysis');
    this.trustSummaryDesc.set(
      'Run an analysis to review trust signals, URL structure, protocol quality, and possible warning patterns.'
    );
    this.coreSignalsTitle.set('No data yet');
    this.coreSignalsDesc.set(
      'HTTPS, URL structure, suspicious wording, domain style, and general trust indicators.'
    );
    this.userGuidanceTitle.set('Tips ready');
    this.userGuidanceDesc.set('You will see practical guidance here after analysis.');
    this.verdictTone.set('warn');
  }

  private normalizeUrl(value: string): string | null {
    const trimmed = value.trim();
    if (!trimmed) return null;

    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(trimmed)) return `https://${trimmed}`;

    return null;
  }

  private getTld(host: string): string {
    const parts = host.split('.');
    return parts.length ? parts[parts.length - 1] : '';
  }

  private calculateScore(
    protocol: string,
    safeSignals: string[],
    riskSignals: string[],
    reviewSignals: string[],
    host: string,
    tld: string
  ): number {
    let score = 55;

    if (protocol === 'https') score += 16;
    else score -= 20;

    score += safeSignals.length * 7;
    score -= riskSignals.length * 14;
    score -= reviewSignals.length * 6;

    if (host.length > 40) score -= 8;
    if (['com', 'org', 'net', 'io', 'ai', 'co'].includes(tld)) score += 4;
    if (['xyz', 'top', 'click', 'buzz'].includes(tld)) score -= 8;

    return Math.max(0, Math.min(100, score));
  }

  private getConfidence(score: number): ConfidenceLevel {
    if (score >= 78) return 'High confidence';
    if (score >= 58) return 'Medium confidence';
    if (score >= 38) return 'Needs review';
    return 'Low confidence';
  }

  private getTone(confidence: ConfidenceLevel): VerdictTone {
    switch (confidence) {
      case 'High confidence':
        return 'good';
      case 'Medium confidence':
        return 'warn';
      case 'Needs review':
        return 'warn';
      default:
        return 'risk';
    }
  }

  private buildSummaryDescription(
    confidence: ConfidenceLevel,
    score: number,
    safeCount: number,
    riskCount: number,
    reviewCount: number
  ): string {
    return `${confidence} based on this quick browser-side review. Risk score: ${score}/100. Detected ${safeCount} positive signals, ${reviewCount} review items, and ${riskCount} warning items.`;
  }

  private buildGuidanceTitle(confidence: ConfidenceLevel): string {
    switch (confidence) {
      case 'High confidence':
        return 'Looks reasonably trustworthy';
      case 'Medium confidence':
        return 'Proceed with standard caution';
      case 'Needs review':
        return 'Review carefully before trusting';
      default:
        return 'High caution recommended';
    }
  }

  private buildGuidanceDescription(confidence: ConfidenceLevel): string {
    switch (confidence) {
      case 'High confidence':
        return 'The basic URL structure looks fairly healthy, but users should still verify ownership and page legitimacy before sharing sensitive information.';
      case 'Medium confidence':
        return 'The address shows a mix of healthy and cautionary signals. Verify the domain carefully and inspect the site’s legal and contact pages.';
      case 'Needs review':
        return 'This address shows several mixed signals. Users should independently verify reputation, spelling, and intent before using the site.';
      default:
        return 'This address shows multiple warning patterns. Avoid entering credentials, making payments, or downloading files until the site is independently verified.';
    }
  }

  private buildHeadline(confidence: ConfidenceLevel): string {
    switch (confidence) {
      case 'High confidence':
        return 'The URL structure looks fairly strong';
      case 'Medium confidence':
        return 'The URL looks usable, but caution is still needed';
      case 'Needs review':
        return 'The URL shows mixed trust signals';
      default:
        return 'The URL shows several warning patterns';
    }
  }

  private buildNarrative(
    confidence: ConfidenceLevel,
    host: string,
    protocol: string,
    safeCount: number,
    riskCount: number,
    reviewCount: number
  ): string {
    return `The analyzer reviewed ${host} using a quick structural inspection of the address itself. It checked whether the site uses ${protocol.toUpperCase()}, whether the domain format looks normal, whether the address includes sensitive or suspicious wording, and whether the structure suggests review is needed. This is not a blacklist or WHOIS lookup yet, but it is a useful first-pass check. Current result: ${confidence}. Positive signals: ${safeCount}. Review signals: ${reviewCount}. Warning signals: ${riskCount}.`;
  }

  private looksLikeOfficialBrandHost(host: string, brands: string[]): boolean {
    return brands.some((brand) => {
      return (
        host === `${brand}.com` ||
        host === `www.${brand}.com` ||
        host.endsWith(`.${brand}.com`)
      );
    });
  }
}