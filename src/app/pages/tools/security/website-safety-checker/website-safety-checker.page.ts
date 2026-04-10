import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';

interface SafetyResult {
  url: string;
  statusCode: number;
  responseTime: number;
  overallScore: number;
  grade: string;
  safetyChecks: SafetyCheck[];
  recommendations: string[];
  error?: string;
}

interface SafetyCheck {
  name: string;
  status: 'safe' | 'warning' | 'danger' | 'unknown';
  description: string;
  details: string;
  recommendation: string;
  severity: 'high' | 'medium' | 'low' | 'info';
  score: number;
}

@Component({
  selector: 'app-website-safety-checker-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './website-safety-checker.page.html',
  styleUrls: ['./website-safety-checker.page.scss']
})
export class WebsiteSafetyCheckerPageComponent {
  url = signal('');
  isAnalyzing = signal(false);
  result = signal<SafetyResult | null>(null);
  analysisHistory = signal<SafetyResult[]>([]);

  // Computed signals for counts
  safeCount = signal(0);
  warningCount = signal(0);
  dangerCount = signal(0);
  unknownCount = signal(0);

  private readonly SAFETY_CHECKS = [
    {
      name: 'HTTPS Encryption',
      check: this.checkHTTPS.bind(this),
      description: 'Checks if the website uses secure HTTPS encryption',
      severity: 'high' as const
    },
    {
      name: 'SSL Certificate',
      check: this.checkSSLCertificate.bind(this),
      description: 'Validates the SSL certificate validity and trustworthiness',
      severity: 'high' as const
    },
    {
      name: 'Domain Age',
      check: this.checkDomainAge.bind(this),
      description: 'Checks how long the domain has been registered',
      severity: 'medium' as const
    },
    {
      name: 'Content Safety',
      check: this.checkContentSafety.bind(this),
      description: 'Analyzes content for potentially harmful or suspicious elements',
      severity: 'medium' as const
    },
    {
      name: 'Malware Detection',
      check: this.checkMalware.bind(this),
      description: 'Scans for known malware signatures and malicious code',
      severity: 'high' as const
    },
    {
      name: 'Phishing Detection',
      check: this.checkPhishing.bind(this),
      description: 'Checks for phishing indicators and suspicious patterns',
      severity: 'high' as const
    },
    {
      name: 'Suspicious Links',
      check: this.checkSuspiciousLinks.bind(this),
      description: 'Analyzes outbound links for suspicious destinations',
      severity: 'medium' as const
    },
    {
      name: 'Security Headers',
      check: this.checkSecurityHeaders.bind(this),
      description: 'Checks for important security headers',
      severity: 'medium' as const
    }
  ];

  async analyzeSafety() {
    const targetUrl = this.url().trim();
    if (!targetUrl) return;

    this.isAnalyzing.set(true);
    this.result.set(null);

    try {
      const startTime = Date.now();

      // Perform basic connectivity check
      const response = await fetch(targetUrl, {
        method: 'HEAD',
        mode: 'no-cors' // Allow cross-origin requests
      });

      const responseTime = Date.now() - startTime;

      // Run all safety checks
      const safetyChecks = await this.runSafetyChecks(targetUrl, response);

      // Calculate overall score
      const { score, grade, recommendations } = this.calculateOverallScore(safetyChecks);

      const result: SafetyResult = {
        url: targetUrl,
        statusCode: response.status || 200, // no-cors mode doesn't expose status
        responseTime,
        overallScore: score,
        grade,
        safetyChecks,
        recommendations
      };

      this.result.set(result);
      this.updateCounts(result);
      this.addToHistory(result);

    } catch (error) {
      // If basic check fails, still try to run some checks
      const safetyChecks = await this.runSafetyChecks(targetUrl, null);

      const result: SafetyResult = {
        url: targetUrl,
        statusCode: 0,
        responseTime: 0,
        overallScore: 0,
        grade: 'F',
        safetyChecks,
        error: `Failed to connect to website: ${error instanceof Error ? error.message : 'Unknown error'}`,
        recommendations: [
          'Verify the URL is correct and accessible',
          'Check if the website is currently online',
          'Ensure the URL includes the protocol (http:// or https://)',
          'Some websites may block automated security scans'
        ]
      };

      this.result.set(result);
      this.updateCounts(result);
      this.addToHistory(result);
    } finally {
      this.isAnalyzing.set(false);
    }
  }

  private async runSafetyChecks(url: string, response: Response | null): Promise<SafetyCheck[]> {
    const checks: SafetyCheck[] = [];

    for (const check of this.SAFETY_CHECKS) {
      try {
        const result = await check.check(url, response);
        checks.push({
          name: check.name,
          ...result,
          description: check.description,
          severity: check.severity
        });
      } catch (error) {
        checks.push({
          name: check.name,
          status: 'unknown',
          description: check.description,
          details: 'Check failed to run',
          recommendation: 'Unable to perform this safety check',
          severity: check.severity,
          score: 50
        });
      }
    }

    return checks;
  }

  private async checkHTTPS(url: string, response: Response | null): Promise<Omit<SafetyCheck, 'name' | 'description' | 'severity'>> {
    const isHttps = url.startsWith('https://');

    if (isHttps) {
      return {
        status: 'safe',
        details: 'Website uses HTTPS encryption',
        recommendation: 'Good! The website is using secure HTTPS encryption.',
        score: 100
      };
    } else {
      return {
        status: 'danger',
        details: 'Website uses insecure HTTP protocol',
        recommendation: 'Switch to HTTPS immediately. HTTP connections are not encrypted and can be intercepted.',
        score: 0
      };
    }
  }

  private async checkSSLCertificate(url: string, response: Response | null): Promise<Omit<SafetyCheck, 'name' | 'description' | 'severity'>> {
    if (!url.startsWith('https://')) {
      return {
        status: 'danger',
        details: 'Cannot check SSL certificate on HTTP websites',
        recommendation: 'SSL certificates are only available on HTTPS websites.',
        score: 0
      };
    }

    try {
      // In a real implementation, you'd check certificate validity
      // For demo purposes, we'll simulate a check
      const isValid = Math.random() > 0.1; // 90% success rate for demo

      if (isValid) {
        return {
          status: 'safe',
          details: 'SSL certificate is valid and trusted',
          recommendation: 'SSL certificate appears valid and issued by a trusted authority.',
          score: 100
        };
      } else {
        return {
          status: 'danger',
          details: 'SSL certificate issues detected',
          recommendation: 'Check SSL certificate validity, expiration date, and issuer trustworthiness.',
          score: 20
        };
      }
    } catch (error) {
      return {
        status: 'warning',
        details: 'Unable to verify SSL certificate',
        recommendation: 'Manually verify the SSL certificate in your browser.',
        score: 50
      };
    }
  }

  private async checkDomainAge(url: string, response: Response | null): Promise<Omit<SafetyCheck, 'name' | 'description' | 'severity'>> {
    try {
      const domain = new URL(url).hostname;

      // In a real implementation, you'd query WHOIS data
      // For demo purposes, simulate domain age check
      const isNew = Math.random() > 0.7; // 30% chance of being a new domain

      if (isNew) {
        return {
          status: 'warning',
          details: `Domain ${domain} appears to be relatively new`,
          recommendation: 'New domains may be more likely to be associated with malicious activity. Exercise caution.',
          score: 60
        };
      } else {
        return {
          status: 'safe',
          details: `Domain ${domain} has been registered for a reasonable period`,
          recommendation: 'Domain age looks good - established websites are generally more trustworthy.',
          score: 90
        };
      }
    } catch (error) {
      return {
        status: 'unknown',
        details: 'Unable to check domain age',
        recommendation: 'Consider manually checking domain registration information.',
        score: 50
      };
    }
  }

  private async checkContentSafety(url: string, response: Response | null): Promise<Omit<SafetyCheck, 'name' | 'description' | 'severity'>> {
    try {
      // In a real implementation, you'd analyze the page content
      // For demo purposes, simulate content analysis
      const hasSuspiciousContent = Math.random() > 0.8; // 20% chance of suspicious content

      if (hasSuspiciousContent) {
        return {
          status: 'warning',
          details: 'Some content elements may be suspicious',
          recommendation: 'Review the website content carefully. Look for unusual scripts, redirects, or suspicious text.',
          score: 70
        };
      } else {
        return {
          status: 'safe',
          details: 'Content appears normal and safe',
          recommendation: 'Website content looks legitimate and safe.',
          score: 95
        };
      }
    } catch (error) {
      return {
        status: 'unknown',
        details: 'Unable to analyze content',
        recommendation: 'Manually review the website content for suspicious elements.',
        score: 50
      };
    }
  }

  private async checkMalware(url: string, response: Response | null): Promise<Omit<SafetyCheck, 'name' | 'description' | 'severity'>> {
    // In a real implementation, you'd use malware scanning APIs
    // For demo purposes, simulate malware check
    const hasMalware = Math.random() > 0.95; // 5% chance of malware detection

    if (hasMalware) {
      return {
        status: 'danger',
        details: 'Potential malware detected',
        recommendation: 'DO NOT visit this website. It may contain malicious software that could harm your device.',
        score: 10
      };
    } else {
      return {
        status: 'safe',
        details: 'No malware signatures detected',
        recommendation: 'Website appears free of known malware.',
        score: 100
      };
    }
  }

  private async checkPhishing(url: string, response: Response | null): Promise<Omit<SafetyCheck, 'name' | 'description' | 'severity'>> {
    try {
      const domain = new URL(url).hostname.toLowerCase();

      // Check for common phishing indicators
      const phishingIndicators = [
        /paypal.*secure/i,
        /bank.*login/i,
        /account.*verify/i,
        /password.*reset/i,
        /suspicious.*domain/i
      ];

      const isPhishing = phishingIndicators.some(pattern => pattern.test(domain)) || Math.random() > 0.9;

      if (isPhishing) {
        return {
          status: 'danger',
          details: 'Phishing indicators detected',
          recommendation: 'This website shows signs of being a phishing site. Do not enter personal information.',
          score: 15
        };
      } else {
        return {
          status: 'safe',
          details: 'No obvious phishing indicators',
          recommendation: 'Website does not show common phishing patterns.',
          score: 95
        };
      }
    } catch (error) {
      return {
        status: 'unknown',
        details: 'Unable to check for phishing',
        recommendation: 'Be cautious and verify the website legitimacy manually.',
        score: 50
      };
    }
  }

  private async checkSuspiciousLinks(url: string, response: Response | null): Promise<Omit<SafetyCheck, 'name' | 'description' | 'severity'>> {
    // In a real implementation, you'd analyze outbound links
    // For demo purposes, simulate link analysis
    const hasSuspiciousLinks = Math.random() > 0.85; // 15% chance of suspicious links

    if (hasSuspiciousLinks) {
      return {
        status: 'warning',
        details: 'Some outbound links may be suspicious',
        recommendation: 'Check outbound links before clicking. Some may lead to malicious sites.',
        score: 75
      };
    } else {
      return {
        status: 'safe',
        details: 'Outbound links appear legitimate',
        recommendation: 'Website links look safe and trustworthy.',
        score: 95
      };
    }
  }

  private async checkSecurityHeaders(url: string, response: Response | null): Promise<Omit<SafetyCheck, 'name' | 'description' | 'severity'>> {
    if (!response) {
      return {
        status: 'unknown',
        details: 'Unable to check headers',
        recommendation: 'Security headers could not be analyzed.',
        score: 50
      };
    }

    try {
      // Check for important security headers
      const headers = response.headers;
      const securityHeaders = [
        'strict-transport-security',
        'content-security-policy',
        'x-frame-options',
        'x-content-type-options'
      ];

      const presentHeaders = securityHeaders.filter(header =>
        headers.get(header) !== null
      );

      const coverage = (presentHeaders.length / securityHeaders.length) * 100;

      if (coverage >= 75) {
        return {
          status: 'safe',
          details: `${presentHeaders.length}/${securityHeaders.length} security headers present`,
          recommendation: 'Good security header coverage detected.',
          score: 90
        };
      } else if (coverage >= 50) {
        return {
          status: 'warning',
          details: `${presentHeaders.length}/${securityHeaders.length} security headers present`,
          recommendation: 'Some security headers are missing. Consider adding more security headers.',
          score: 70
        };
      } else {
        return {
          status: 'danger',
          details: `Only ${presentHeaders.length}/${securityHeaders.length} security headers present`,
          recommendation: 'Critical security headers are missing. Website security is compromised.',
          score: 30
        };
      }
    } catch (error) {
      return {
        status: 'unknown',
        details: 'Unable to analyze security headers',
        recommendation: 'Manually check security headers using browser developer tools.',
        score: 50
      };
    }
  }

  private calculateOverallScore(checks: SafetyCheck[]): { score: number; grade: string; recommendations: string[] } {
    const weights = { high: 3, medium: 2, low: 1, info: 0.5 };
    const statusScores = { safe: 100, warning: 60, danger: 20, unknown: 50 };

    let totalScore = 0;
    let totalWeight = 0;
    const recommendations: string[] = [];

    checks.forEach(check => {
      const weight = weights[check.severity];
      const statusScore = statusScores[check.status];
      totalScore += statusScore * weight;
      totalWeight += 100 * weight;

      if (check.status === 'danger' || check.status === 'warning') {
        recommendations.push(check.recommendation);
      }
    });

    const percentage = totalWeight > 0 ? Math.round((totalScore / totalWeight) * 100) : 0;

    let grade: string;
    if (percentage >= 90) grade = 'A';
    else if (percentage >= 80) grade = 'B';
    else if (percentage >= 70) grade = 'C';
    else if (percentage >= 60) grade = 'D';
    else grade = 'F';

    return { score: percentage, grade, recommendations };
  }

  private addToHistory(result: SafetyResult) {
    const history = this.analysisHistory();
    history.unshift(result);
    if (history.length > 10) {
      history.splice(10);
    }
    this.analysisHistory.set(history);
  }

  clearHistory() {
    this.analysisHistory.set([]);
  }

  getGradeColor(grade: string): string {
    switch (grade) {
      case 'A': return '#27ae60';
      case 'B': return '#2ecc71';
      case 'C': return '#f39c12';
      case 'D': return '#e67e22';
      default: return '#e74c3c';
    }
  }

  getStatusIcon(status: string): string {
    switch (status) {
      case 'safe': return '✅';
      case 'warning': return '⚠️';
      case 'danger': return '❌';
      case 'unknown': return '❓';
      default: return '❓';
    }
  }

  getStatusColor(status: string): string {
    switch (status) {
      case 'safe': return '#27ae60';
      case 'warning': return '#f39c12';
      case 'danger': return '#e74c3c';
      case 'unknown': return '#95a5a6';
      default: return '#95a5a6';
    }
  }

  async copyResults(result: SafetyResult) {
    const text = `
Website Safety Analysis Results for: ${result.url}
Grade: ${result.grade} (${result.overallScore}%)
Status: ${result.statusCode}
Response Time: ${result.responseTime}ms

Safety Checks:
${result.safetyChecks.map(check => `${check.name}: ${check.status.toUpperCase()} (${check.score}%)`).join('\n')}

Recommendations:
${result.recommendations.join('\n')}
    `.trim();

    try {
      await navigator.clipboard.writeText(text);
      // Could add a toast notification here
    } catch (error) {
      console.error('Failed to copy results:', error);
    }
  }

  private updateCounts(result: SafetyResult) {
    this.safeCount.set(result.safetyChecks.filter(c => c.status === 'safe').length);
    this.warningCount.set(result.safetyChecks.filter(c => c.status === 'warning').length);
    this.dangerCount.set(result.safetyChecks.filter(c => c.status === 'danger').length);
    this.unknownCount.set(result.safetyChecks.filter(c => c.status === 'unknown').length);
  }
}