import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';

interface CORSResult {
  url: string;
  statusCode: number;
  responseTime: number;
  corsHeaders: CORSAnalysis[];
  overallScore: number;
  grade: string;
  error?: string;
  recommendations: string[];
}

interface CORSAnalysis {
  name: string;
  value: string | null;
  status: 'good' | 'warning' | 'bad' | 'missing';
  description: string;
  recommendation: string;
  severity: 'high' | 'medium' | 'low' | 'info';
}

@Component({
  selector: 'app-cors-validator-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
template: `<!-- THEME WRAPPER -->
<div class="theme">
  <!-- PREMIUM BACKDROP -->
  <div class="bgFx" aria-hidden="true">
    <span class="blob b1"></span>
    <span class="blob b2"></span>
    <span class="blob b3"></span>
    <span class="gridGlow"></span>
  </div>

  <div class="cors-validator-container">
  <div class="header">
    <a routerLink="/tools/security/security-tools-home" class="back-button">← Back to Security Tools</a>
    <h1>🌐 CORS Validator</h1>
    <p class="subtitle">Analyze Cross-Origin Resource Sharing (CORS) configuration for any website and get detailed security recommendations.</p>
  </div>

  <div class="main-content">
    <div class="input-section card">
      <h2>Analyze CORS Configuration</h2>
      <div class="form-group">
        <label for="url-input">Website URL</label>
        <div class="input-group">
          <input id="url-input" type="text" [value]="url()" (input)="url.set($event.target.value)" placeholder="https://api.example.com" class="url-input" (keyup.enter)="analyzeCORS()" />
          <button (click)="analyzeCORS()" [disabled]="isAnalyzing() || !url().trim()" class="btn btn-primary">
            <span *ngIf="!isAnalyzing()">🔍 Analyze CORS</span>
            <span *ngIf="isAnalyzing()">⏳ Analyzing...</span>
          </button>
        </div>
        <small class="help-text">Enter full URL including https:// (e.g., https://api.example.com)</small>
      </div>
    </div>

    <div *ngIf="result() as res" class="results-section card">
      <h2>🔍 CORS Analysis Results</h2>
      <div class="score-section">
        <div class="score-display">
          <div class="score-circle" [style.border-color]="getGradeColor(res.grade)">
            <div class="score-number">{{ res.overallScore }}</div>
            <div class="score-label">Score</div>
          </div>
          <div class="grade-info">
            <div class="grade-letter" [style.color]="getGradeColor(res.grade)">{{ res.grade }}</div>
            <div class="grade-description">{{ getGradeDescription(res.grade) }}</div>
          </div>
        </div>
        <div class="response-info">
          <div class="info-item"><span class="info-label">URL:</span><span class="info-value">{{ res.url }}</span></div>
          <div class="info-item"><span class="info-label">Status:</span><span class="info-value">{{ res.statusCode }}</span></div>
          <div class="info-item"><span class="info-label">Response Time:</span><span class="info-value">{{ res.responseTime }}ms</span></div>
        </div>
      </div>
      <div *ngIf="res.error" class="error-message"><strong>⚠️ Analysis Error:</strong> {{ res.error }}</div>
      <div class="cors-analysis">
        <h3>🔒 CORS Headers Analysis</h3>
        <div class="cors-grid">
          <div *ngFor="let header of res.corsHeaders" class="header-item" [ngClass]="'status-' + header.status">
            <div class="header-header">
              <div class="header-name">{{ header.name }}</div>
              <div class="header-status" [style.color]="getStatusColor(header.status)">{{ getStatusIcon(header.status) }}</div>
            </div>
            <div class="header-description">{{ header.description }}</div>
            <div class="header-value" *ngIf="header.value"><code>{{ header.value }}</code></div>
            <div class="header-missing" *ngIf="!header.value"><em>Not present</em></div>
            <div class="header-recommendation">{{ header.recommendation }}</div>
            <div class="header-severity" [ngClass]="'severity-' + header.severity">{{ header.severity.toUpperCase() }} Priority</div>
          </div>
        </div>
      </div>
      <div *ngIf="res.recommendations.length > 0" class="recommendations-section">
        <h3>💡 Recommendations</h3>
        <ul class="recommendations-list"><li *ngFor="let rec of res.recommendations">{{ rec }}</li></ul>
      </div>
      <div class="actions">
        <button (click)="copyResults(res)" class="btn btn-secondary">📋 Copy Results</button>
      </div>
    </div>

    <div *ngIf="analysisHistory().length > 0" class="history-section card">
      <div class="history-header">
        <h2>📚 Analysis History</h2>
        <button (click)="clearHistory()" class="btn btn-sm btn-outline">Clear History</button>
      </div>
      <div class="history-list">
        <div *ngFor="let item of analysisHistory()" class="history-item" (click)="result.set(item)">
          <div class="history-url">{{ item.url }}</div>
          <div class="history-score">
            <span class="grade" [style.color]="getGradeColor(item.grade)">{{ item.grade }}</span>
            <span class="score">{{ item.overallScore }}%</span>
          </div>
          <div class="history-time">{{ item.responseTime }}ms</div>
        </div>
      </div>
    </div>

    <div class="info-section card">
      <h2>ℹ️ About CORS</h2>
      <div class="info-content">
        <p>Cross-Origin Resource Sharing (CORS) is a security feature that controls cross-origin requests.</p>
      </div>
    </div>
  </div>
</div>`,
  styleUrls: ['./cors-validator.page.scss']
})
export class CorsValidatorPageComponent {
  url = signal('');
  isAnalyzing = signal(false);
  result = signal<CORSResult | null>(null);
  analysisHistory = signal<CORSResult[]>([]);

  private readonly CORS_HEADERS = [
    {
      name: 'Access-Control-Allow-Origin',
      description: 'Specifies which origins can access the resource',
      goodValues: ['*', 'specific-domain.com'],
      badValues: [],
      required: true
    },
    {
      name: 'Access-Control-Allow-Methods',
      description: 'Specifies allowed HTTP methods for CORS requests',
      goodValues: ['GET, POST, PUT, DELETE, OPTIONS'],
      badValues: [],
      required: true
    },
    {
      name: 'Access-Control-Allow-Headers',
      description: 'Specifies allowed headers in CORS requests',
      goodValues: ['Content-Type, Authorization, X-Requested-With'],
      badValues: [],
      required: true
    },
    {
      name: 'Access-Control-Allow-Credentials',
      description: 'Indicates whether credentials can be included in CORS requests',
      goodValues: ['true'],
      badValues: ['false'],
      required: false
    },
    {
      name: 'Access-Control-Max-Age',
      description: 'Specifies how long preflight response can be cached',
      goodValues: ['86400', '3600'],
      badValues: [],
      required: false
    },
    {
      name: 'Access-Control-Expose-Headers',
      description: 'Specifies which headers can be exposed to the client',
      goodValues: ['Content-Length, X-Custom-Header'],
      badValues: [],
      required: false
    }
  ];

  async analyzeCORS() {
    const targetUrl = this.url().trim();
    if (!targetUrl) return;

    this.isAnalyzing.set(true);
    this.result.set(null);

    try {
      const startTime = Date.now();

      // Perform OPTIONS preflight request
      const response = await fetch(targetUrl, {
        method: 'OPTIONS',
        headers: {
          'Origin': 'https://example.com',
          'Access-Control-Request-Method': 'GET',
          'Access-Control-Request-Headers': 'Content-Type'
        }
      });

      const responseTime = Date.now() - startTime;

      // Analyze CORS headers
      const corsAnalysis = this.analyzeCORSHeaders(response.headers);

      // Calculate overall score
      const { score, grade, recommendations } = this.calculateScore(corsAnalysis);

      const result: CORSResult = {
        url: targetUrl,
        statusCode: response.status,
        responseTime,
        corsHeaders: corsAnalysis,
        overallScore: score,
        grade,
        recommendations
      };

      this.result.set(result);
      this.addToHistory(result);

    } catch (error) {
      // If OPTIONS fails, try a simple GET request
      try {
        const startTime = Date.now();
        const response = await fetch(targetUrl, {
          method: 'GET',
          headers: {
            'Origin': 'https://example.com'
          }
        });
        const responseTime = Date.now() - startTime;

        const corsAnalysis = this.analyzeCORSHeaders(response.headers);
        const { score, grade, recommendations } = this.calculateScore(corsAnalysis);

        const result: CORSResult = {
          url: targetUrl,
          statusCode: response.status,
          responseTime,
          corsHeaders: corsAnalysis,
          overallScore: score,
          grade,
          recommendations
        };

        this.result.set(result);
        this.addToHistory(result);

      } catch (fetchError) {
        this.result.set({
          url: targetUrl,
          statusCode: 0,
          responseTime: 0,
          corsHeaders: [],
          overallScore: 0,
          grade: 'F',
          error: `Failed to analyze CORS: ${fetchError instanceof Error ? fetchError.message : 'Unknown error'}`,
          recommendations: [
            'Ensure the URL is accessible and supports CORS',
            'Check if the server is running and responding to requests',
            'Verify the URL format (include https://)',
            'Some servers may block CORS requests from unknown origins'
          ]
        });
      }
    } finally {
      this.isAnalyzing.set(false);
    }
  }

  private analyzeCORSHeaders(headers: Headers): CORSAnalysis[] {
    return this.CORS_HEADERS.map(header => {
      const value = headers.get(header.name);
      const analysis = this.analyzeHeader(header, value);
      return {
        name: header.name,
        value,
        ...analysis
      };
    });
  }

  private analyzeHeader(header: any, value: string | null): Omit<CORSAnalysis, 'name' | 'value'> {
    if (!value) {
      return {
        status: header.required ? 'bad' : 'missing',
        description: header.description,
        recommendation: header.required
          ? `Required CORS header is missing. Add "${header.name}" to your server response.`
          : `Optional CORS header is missing. Consider adding "${header.name}" for better CORS support.`,
        severity: header.required ? 'high' : 'low'
      };
    }

    // Analyze specific headers
    switch (header.name) {
      case 'Access-Control-Allow-Origin':
        if (value === '*') {
          return {
            status: 'warning',
            description: header.description,
            recommendation: 'Using "*" allows any origin. Consider specifying allowed domains for better security.',
            severity: 'medium'
          };
        } else {
          return {
            status: 'good',
            description: header.description,
            recommendation: 'Good! Origin is properly restricted.',
            severity: 'low'
          };
        }

      case 'Access-Control-Allow-Methods':
        const methods = value.split(',').map(m => m.trim().toUpperCase());
        const commonMethods = ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'];
        const hasCommon = commonMethods.some(m => methods.includes(m));

        if (!hasCommon) {
          return {
            status: 'warning',
            description: header.description,
            recommendation: 'Consider including common HTTP methods (GET, POST, PUT, DELETE, OPTIONS).',
            severity: 'medium'
          };
        }

        return {
          status: 'good',
          description: header.description,
          recommendation: 'Good! Common HTTP methods are allowed.',
          severity: 'low'
        };

      case 'Access-Control-Allow-Headers':
        const allowedHeaders = value.split(',').map(h => h.trim().toLowerCase());
        const commonHeaders = ['content-type', 'authorization', 'x-requested-with'];
        const hasCommonHeaders = commonHeaders.some(h => allowedHeaders.includes(h));

        if (!hasCommonHeaders) {
          return {
            status: 'warning',
            description: header.description,
            recommendation: 'Consider allowing common headers like Content-Type, Authorization, X-Requested-With.',
            severity: 'medium'
          };
        }

        return {
          status: 'good',
          description: header.description,
          recommendation: 'Good! Common headers are allowed.',
          severity: 'low'
        };

      case 'Access-Control-Allow-Credentials':
        if (value.toLowerCase() === 'true') {
          return {
            status: 'warning',
            description: header.description,
            recommendation: 'Credentials are enabled. Ensure this is intentional and secure.',
            severity: 'medium'
          };
        }

        return {
          status: 'good',
          description: header.description,
          recommendation: 'Credentials are properly disabled.',
          severity: 'low'
        };

      case 'Access-Control-Max-Age':
        const maxAge = parseInt(value);
        if (maxAge < 600) { // Less than 10 minutes
          return {
            status: 'warning',
            description: header.description,
            recommendation: 'Consider increasing cache time to reduce preflight requests (recommended: 86400 seconds).',
            severity: 'low'
          };
        }

        return {
          status: 'good',
          description: header.description,
          recommendation: 'Good! Preflight responses are properly cached.',
          severity: 'low'
        };

      default:
        return {
          status: 'good',
          description: header.description,
          recommendation: 'Header is present and configured.',
          severity: 'low'
        };
    }
  }

  private calculateScore(analyses: CORSAnalysis[]): { score: number; grade: string; recommendations: string[] } {
    const weights = { good: 10, warning: 5, bad: 0, missing: 0 };
    const severities = { high: 3, medium: 2, low: 1, info: 0.5 };

    let totalScore = 0;
    let totalWeight = 0;
    const recommendations: string[] = [];

    analyses.forEach(analysis => {
      const weight = weights[analysis.status];
      const severity = severities[analysis.severity];
      totalScore += weight * severity;
      totalWeight += 10 * severity;

      if (analysis.status === 'bad' || analysis.status === 'warning') {
        recommendations.push(analysis.recommendation);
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

  private addToHistory(result: CORSResult) {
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
      case 'good': return '✅';
      case 'warning': return '⚠️';
      case 'bad': return '❌';
      case 'missing': return '❓';
      default: return '❓';
    }
  }

  getStatusColor(status: string): string {
    switch (status) {
      case 'good': return '#27ae60';
      case 'warning': return '#f39c12';
      case 'bad': return '#e74c3c';
      case 'missing': return '#95a5a6';
      default: return '#95a5a6';
    }
  }

  getGradeDescription(grade: string): string {
    switch (grade) {
      case 'A': return 'Excellent CORS Config';
      case 'B': return 'Good CORS Config';
      case 'C': return 'Fair CORS Config';
      case 'D': return 'Poor CORS Config';
      default: return 'Critical CORS Issues';
    }
  }

  async copyResults(result: CORSResult) {
    const text = `
CORS Analysis Results for: ${result.url}
Grade: ${result.grade} (${result.overallScore}%)
Status: ${result.statusCode}
Response Time: ${result.responseTime}ms

CORS Headers:
${result.corsHeaders.map(h => `${h.name}: ${h.value || 'Not present'} (${h.status})`).join('\n')}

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
}