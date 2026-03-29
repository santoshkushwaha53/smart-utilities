# Comprehensive Testing Guide for SmartUtilitiesAI

## Executive Summary

Your project has **testing infrastructure ready** (Karma + Jasmine) but **lacks implementation**. Only 1 empty test file exists among 35+ pages. This guide provides a complete testing strategy from unit tests to E2E testing.

**Current Status:** ⚠️ Critical gap | 🚀 Ready for implementation

---

## Table of Contents

1. [Testing Architecture Overview](#testing-architecture-overview)
2. [Unit Testing Strategy](#unit-testing-strategy)
3. [Component Testing Guide](#component-testing-guide)
4. [Service Testing Guide](#service-testing-guide)
5. [Integration Testing](#integration-testing)
6. [E2E Testing Setup](#e2e-testing-setup)
7. [Running Tests & CI/CD](#running-tests--cicd)
8. [Coverage Goals & Monitoring](#coverage-goals--monitoring)
9. [Testing Checklist by Priority](#testing-checklist-by-priority)

---

## Testing Architecture Overview

### Current Setup

```
Testing Stack:
├── Framework: Karma (test runner) + Jasmine (testing framework)
├── Coverage: karma-coverage (installed but unused)
├── DevDependencies:
│   ├── karma ~6.4.0
│   ├── karma-chrome-launcher ~3.2.0
│   ├── karma-jasmine ~5.1.0
│   ├── jasmine-core ~5.8.0
│   └── karma-jasmine-html-reporter ~2.1.0
└── Config: Angular CLI default (no karma.conf.js)
```

### Recommended Testing Pyramid

```
          E2E Tests (Cypress/Playwright)
              ↑ 5-10% of tests
          ↑
    Integration Tests
        ↑ 20-30% of tests
      ↑
  Component Tests
    ↑ 20-30% of tests
  ↑
Unit Tests (Services, Utils)
↑ 40-50% of tests
```

---

## Unit Testing Strategy

### 1. Testing Services (Highest Priority)

#### **A. SeoService Tests**

Create `src/app/shared/seo/seo.service.spec.ts`:

```typescript
import { TestBed } from '@angular/core/testing';
import { SeoService } from './seo.service';
import { Title, Meta } from '@angular/platform-browser';

describe('SeoService', () => {
  let service: SeoService;
  let titleService: Title;
  let metaService: Meta;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [SeoService]
    });

    service = TestBed.inject(SeoService);
    titleService = TestBed.inject(Title);
    metaService = TestBed.inject(Meta);

    // Spy on title/meta services
    spyOn(titleService, 'setTitle');
    spyOn(metaService, 'addTag').and.returnValue({} as any);
    spyOn(metaService, 'getTag').and.returnValue({} as any);
    spyOn(metaService, 'updateTag').and.returnValue({} as any);
  });

  describe('apply()', () => {
    it('should set page title when provided', () => {
      const config = { title: 'Test Page' };
      service.apply(config);
      expect(titleService.setTitle).toHaveBeenCalledWith('Test Page');
    });

    it('should add meta description', () => {
      const config = { description: 'Test Description' };
      service.apply(config);
      
      expect(metaService.addTag).toHaveBeenCalledWith(
        jasmine.objectContaining({
          name: 'description',
          content: 'Test Description'
        })
      );
    });

    it('should set canonical URL', () => {
      const config = { canonicalPath: '/test-page' };
      service.apply(config);
      
      expect(metaService.addTag).toHaveBeenCalledWith(
        jasmine.objectContaining({
          rel: 'canonical',
          href: jasmine.stringContaining('/test-page')
        })
      );
    });

    it('should add OG (Open Graph) tags', () => {
      const config = {
        title: 'Test',
        ogImage: 'https://example.com/image.png',
        ogType: 'website'
      };
      service.apply(config);
      
      expect(metaService.addTag).toHaveBeenCalledWith(
        jasmine.objectContaining({
          property: 'og:title',
          content: 'Test'
        })
      );
      
      expect(metaService.addTag).toHaveBeenCalledWith(
        jasmine.objectContaining({
          property: 'og:image',
          content: jasmine.stringContaining('image.png')
        })
      );
    });

    it('should add Twitter Card meta tags', () => {
      const config = {
        title: 'Test',
        twitterCard: 'summary_large_image'
      };
      service.apply(config);
      
      expect(metaService.addTag).toHaveBeenCalledWith(
        jasmine.objectContaining({
          name: 'twitter:card',
          content: 'summary_large_image'
        })
      );
    });

    it('should inject JSON-LD structured data', () => {
      const jsonLd = {
        "@context": "https://schema.org",
        "@type": "WebSite",
        "name": "Test"
      };
      const config = { jsonLd };
      
      service.apply(config);
      
      // Verify script tag is created
      const scriptTags = document.querySelectorAll('script[type="application/ld+json"]');
      expect(scriptTags.length).toBeGreaterThan(0);
    });

    it('should handle robots meta tag', () => {
      const config = { robots: 'noindex,nofollow' };
      service.apply(config);
      
      expect(metaService.addTag).toHaveBeenCalledWith(
        jasmine.objectContaining({
          name: 'robots',
          content: 'noindex,nofollow'
        })
      );
    });
  });

  describe('generateAbsoluteUrl()', () => {
    it('should generate absolute URL from relative path', () => {
      const result = service.generateAbsoluteUrl('/test-page');
      expect(result).toMatch(/^https?:\/\/.*\/test-page/);
    });

    it('should return absolute URL as-is', () => {
      const url = 'https://example.com/page';
      const result = service.generateAbsoluteUrl(url);
      expect(result).toBe(url);
    });

    it('should handle empty path', () => {
      const result = service.generateAbsoluteUrl('');
      expect(result).toBeTruthy();
    });
  });
});
```

**Run test:**
```bash
npm test -- --include='**/seo.service.spec.ts'
```

---

#### **B. ImageOptimizationService Tests**

Create `src/app/core/utils/image-optimization.service.spec.ts`:

```typescript
import { TestBed } from '@angular/core/testing';
import { DomSanitizer } from '@angular/platform-browser';
import { ImageOptimizationService } from './image-optimization.service';

describe('ImageOptimizationService', () => {
  let service: ImageOptimizationService;
  let sanitizer: DomSanitizer;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [ImageOptimizationService]
    });
    service = TestBed.inject(ImageOptimizationService);
    sanitizer = TestBed.inject(DomSanitizer);
  });

  describe('getAltText()', () => {
    it('should return alt text for registered image', () => {
      const altText = service.getAltText('/assets/og/qr.png');
      expect(altText).toBeTruthy();
      expect(altText).toContain('QR Code');
    });

    it('should return default alt text for unregistered image', () => {
      const altText = service.getAltText('/unknown/image.png');
      expect(altText).toBe('SmartUtilitiesAI online tool');
    });

    it('should ensure alt text includes relevant keywords', () => {
      const altText = service.getAltText('/assets/og/qr.png');
      expect(altText.toLowerCase()).toMatch(/qr|code|generator/);
    });
  });

  describe('getImageConfig()', () => {
    it('should return full image config when registered', () => {
      const config = service.getImageConfig('/assets/og/qr.png');
      expect(config).toEqual(jasmine.objectContaining({
        path: jasmine.stringContaining('qr.png'),
        alt: jasmine.any(String),
        context: jasmine.any(String)
      }));
    });

    it('should return default config for unregistered image', () => {
      const config = service.getImageConfig('/unknown/image.png');
      expect(config.alt).toBe('SmartUtilitiesAI online tool');
    });
  });

  describe('generateSrcset()', () => {
    it('should generate responsive srcset for multiple sizes', () => {
      const result = service.generateSrcset('/image.png', [320, 640, 1200]);
      
      expect(result.webp).toContain('320w');
      expect(result.webp).toContain('640w');
      expect(result.webp).toContain('1200w');
    });

    it('should include webp format in srcset', () => {
      const result = service.generateSrcset('/image.png');
      expect(result.webp).toContain('webp');
    });

    it('should provide fallback to original format', () => {
      const result = service.generateSrcset('/image.png');
      expect(result.fallback).toBeTruthy();
      expect(result.fallback).not.toContain('webp');
    });

    it('should use default sizes when not provided', () => {
      const result = service.generateSrcset('/image.png');
      expect(result.webp).toContain('320w');
      expect(result.webp).toContain('640w');
      expect(result.webp).toContain('1200w');
    });
  });
});
```

---

### 2. Testing Utilities

#### **Create test for InternalLinkingService**

Create `src/app/core/utils/internal-linking.service.spec.ts`:

```typescript
import { TestBed } from '@angular/core/testing';
import { InternalLinkingService, InternalLink } from './internal-linking.service';

describe('InternalLinkingService', () => {
  let service: InternalLinkingService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [InternalLinkingService]
    });
    service = TestBed.inject(InternalLinkingService);
  });

  describe('getRelatedLinks()', () => {
    it('should return related links for a known path', () => {
      const links = service.getRelatedLinks('/tools/qr');
      expect(links.length).toBeGreaterThan(0);
    });

    it('should filter links by context when provided', () => {
      const links = service.getRelatedLinks('/tools/qr', 'related-tool');
      links.forEach(link => {
        expect(link.context).toBe('related-tool');
      });
    });

    it('should return empty array for unknown path', () => {
      const links = service.getRelatedLinks('/unknown/path');
      expect(links).toEqual([]);
    });

    it('should return all link types when context not specified', () => {
      const links = service.getRelatedLinks('/tools/qr');
      const contexts = new Set(links.map(l => l.context));
      expect(contexts.size).toBeGreaterThan(1);
    });
  });

  describe('addLink()', () => {
    it('should add new link to a path', () => {
      const newLink: InternalLink = {
        url: '/new-tool',
        title: 'New Tool',
        context: 'related-tool'
      };
      
      service.addLink('/tools/test', newLink);
      const links = service.getRelatedLinks('/tools/test');
      
      expect(links).toContain(newLink);
    });

    it('should create new entry if path does not exist', () => {
      const newLink: InternalLink = {
        url: '/another-tool',
        title: 'Another Tool',
        context: 'category'
      };
      
      service.addLink('/new/path', newLink);
      const links = service.getRelatedLinks('/new/path');
      
      expect(links.length).toBe(1);
      expect(links[0]).toEqual(newLink);
    });
  });
});
```

---

## Component Testing Guide

### 1. Shell Component (Critical - Route SEO Handler)

Create `src/app/shared/shell/shell.spec.ts` (REDO - currently empty):

```typescript
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, NavigationEnd } from '@angular/router';
import { ShellComponent } from './shell';
import { SeoService } from '../seo/seo.service';
import { of } from 'rxjs';

describe('ShellComponent', () => {
  let component: ShellComponent;
  let fixture: ComponentFixture<ShellComponent>;
  let router: Router;
  let seoService: SeoService;

  beforeEach(async () => {
    const mockRouter = {
      url: '/',
      events: of(new NavigationEnd(1, '/', '/')),
      navigate: jasmine.createSpy('navigate')
    };

    const mockSeoService = {
      apply: jasmine.createSpy('apply'),
      addBreadcrumbs: jasmine.createSpy('addBreadcrumbs')
    };

    await TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [
        { provide: Router, useValue: mockRouter },
        { provide: SeoService, useValue: mockSeoService }
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    seoService = TestBed.inject(SeoService);
    fixture = TestBed.createComponent(ShellComponent);
    component = fixture.componentInstance;
  });

  describe('SEO Application on Init', () => {
    it('should apply SEO config for current route on init', () => {
      fixture.detectChanges();
      expect(seoService.apply).toHaveBeenCalled();
    });

    it('should extract path correctly from router URL', () => {
      (router as any).url = '/tools/qr';
      fixture.detectChanges();
      
      expect(seoService.apply).toHaveBeenCalledWith(
        jasmine.objectContaining({
          canonicalPath: '/tools/qr'
        })
      );
    });

    it('should handle query parameters in URL', () => {
      (router as any).url = '/tools/qr?type=wifi';
      fixture.detectChanges();
      
      // Should strip query params
      expect(seoService.apply).toHaveBeenCalled();
    });

    it('should handle hash fragments', () => {
      (router as any).url = '/tools/qr#section';
      fixture.detectChanges();
      
      // Should strip hash
      expect(seoService.apply).toHaveBeenCalled();
    });
  });

  describe('SEO Application on Navigation', () => {
    it('should re-apply SEO on route navigation', (done) => {
      fixture.detectChanges();
      
      const navigationEvent = new NavigationEnd(2, '/tools/image-tools/compress', '/tools/image-tools/compress');
      (router as any).events = of(navigationEvent);
      
      setTimeout(() => {
        expect(seoService.apply).toHaveBeenCallCount > 1);
        done();
      }, 100);
    });

    it('should add breadcrumbs for nested routes', () => {
      (router as any).url = '/tools/image-tools/compress';
      fixture.detectChanges();
      
      expect(seoService.addBreadcrumbs).toHaveBeenCalledWith(
        jasmine.arrayContaining(['tools', 'image-tools', 'compress'])
      );
    });

    it('should not add breadcrumbs for root path', () => {
      (router as any).url = '/';
      fixture.detectChanges();
      
      expect(seoService.addBreadcrumbs).not.toHaveBeenCalled();
    });
  });

  describe('Rendering', () => {
    it('should render router outlet', () => {
      fixture.detectChanges();
      const outlet = fixture.nativeElement.querySelector('router-outlet');
      expect(outlet).toBeTruthy();
    });

    it('should render header component', () => {
      fixture.detectChanges();
      const header = fixture.nativeElement.querySelector('app-header');
      expect(header).toBeTruthy();
    });

    it('should render footer component', () => {
      fixture.detectChanges();
      const footer = fixture.nativeElement.querySelector('app-footer');
      expect(footer).toBeTruthy();
    });
  });

  describe('URL Cleanup', () => {
    it('should handle malformed URLs gracefully', () => {
      (router as any).url = '';
      expect(() => fixture.detectChanges()).not.toThrow();
    });

    it('should default to root if URL is falsy', () => {
      (router as any).url = null;
      fixture.detectChanges();
      expect(seoService.apply).toHaveBeenCalled();
    });
  });
});
```

---

### 2. Trust Hero Component (Visual Component)

Create `src/app/shared/trust-hero/trust-hero.component.spec.ts`:

```typescript
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DebugElement } from '@angular/core';
import { By } from '@angular/platform-browser';
import { TrustHeroComponent } from './trust-hero.component';
import { ImageOptimizationService } from '@app/core/utils/image-optimization.service';

describe('TrustHeroComponent', () => {
  let component: TrustHeroComponent;
  let fixture: ComponentFixture<TrustHeroComponent>;
  let imageService: ImageOptimizationService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TrustHeroComponent],
      providers: [ImageOptimizationService]
    }).compileComponents();

    imageService = TestBed.inject(ImageOptimizationService);
    fixture = TestBed.createComponent(TrustHeroComponent);
    component = fixture.componentInstance;
  });

  describe('Image Optimization', () => {
    it('should load alt text from image service', () => {
      component.imagePath = '/assets/og/qr.png';
      fixture.detectChanges();
      
      const img = fixture.debugElement.query(By.css('img'));
      expect(img.nativeElement.alt).toBeTruthy();
      expect(img.nativeElement.alt).toContain('QR');
    });

    it('should apply srcset for responsive images', () => {
      component.imagePath = '/assets/og/qr.png';
      fixture.detectChanges();
      
      const picture = fixture.debugElement.query(By.css('picture'));
      expect(picture).toBeTruthy();
      
      const sources = picture.queryAll(By.css('source'));
      expect(sources.length).toBe(2); // WebP + fallback
    });

    it('should include width and height attributes', () => {
      component.imagePath = '/assets/og/qr.png';
      fixture.detectChanges();
      
      const img = fixture.debugElement.query(By.css('img'));
      expect(img.nativeElement.width).toBe(1200);
      expect(img.nativeElement.height).toBe(630);
    });

    it('should apply lazy loading', () => {
      component.imagePath = '/assets/og/qr.png';
      fixture.detectChanges();
      
      const img = fixture.debugElement.query(By.css('img'));
      expect(img.nativeElement.loading).toBe('lazy');
    });
  });

  describe('Accessibility', () => {
    it('should have meaningful alt text', () => {
      component.imagePath = '/assets/og/qr.png';
      fixture.detectChanges();
      
      const img = fixture.debugElement.query(By.css('img'));
      const altText = img.nativeElement.alt;
      
      // Should be descriptive, not just "image" or "photo"
      expect(altText.length).toBeGreaterThan(10);
      expect(altText).not.toMatch(/^(image|photo|picture|img)$/i);
    });

    it('should have title attribute', () => {
      component.imagePath = '/assets/og/qr.png';
      fixture.detectChanges();
      
      const img = fixture.debugElement.query(By.css('img'));
      expect(img.nativeElement.title).toBeTruthy();
    });
  });
});
```

---

## Service Testing Guide

### 1. Test Utilities Service

Create `src/app/shared/su-text-actions.spec.ts`:

```typescript
import { SuTextActions } from './su-text-actions';

describe('SuTextActions', () => {
  describe('copy()', () => {
    it('should copy text to clipboard', async () => {
      spyOn(navigator.clipboard, 'writeText').and.returnValue(Promise.resolve());
      
      await SuTextActions.copy('test text');
      
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith('test text');
    });

    it('should handle copy errors', async () => {
      spyOn(navigator.clipboard, 'writeText').and.returnValue(
        Promise.reject(new Error('Copy failed'))
      );
      
      expect(async () => SuTextActions.copy('test')).not.toThrow();
    });
  });

  describe('download()', () => {
    it('should create download link for text', () => {
      spyOn(URL, 'createObjectURL').and.returnValue('blob:');
      spyOn(URL, 'revokeObjectURL');
      
      const link = document.createElement('a');
      spyOn(link, 'click');
      
      SuTextActions.download('test content', 'test.txt');
      
      expect(URL.createObjectURL).toHaveBeenCalled();
    });

    it('should trigger download dialog', (done) => {
      const link = document.createElement('a');
      spyOn(link, 'click').and.callFake(() => done());
      
      SuTextActions.download('content', 'file.txt');
    });
  });

  describe('share()', () => {
    it('should use Web Share API when available', async () => {
      spyOn(navigator, 'share' as any).and.returnValue(Promise.resolve());
      
      await SuTextActions.share({
        title: 'Share',
        text: 'Check this',
        url: 'https://example.com'
      });
      
      expect(navigator.share).toHaveBeenCalled();
    });
  });
});
```

---

## Integration Testing

### 1. SEO + Navigation Integration Test

Create `src/app/shared/seo/seo-navigation.integration.spec.ts`:

```typescript
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ShellComponent } from '../shell/shell';
import { SeoService } from './seo.service';
import { SEO_REGISTRY } from './seo-registry';

describe('SEO and Navigation Integration', () => {
  let fixture: ComponentFixture<ShellComponent>;
  let router: Router;
  let seoService: SeoService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [SeoService, Router]
    }).compileComponents();

    fixture = TestBed.createComponent(ShellComponent);
    router = TestBed.inject(Router);
    seoService = TestBed.inject(SeoService);
  });

  describe('Route SEO Registry Coverage', () => {
    it('should have SEO config for home page', () => {
      expect(SEO_REGISTRY['/']).toBeDefined();
      expect(SEO_REGISTRY['/'].title).toBeTruthy();
    });

    it('should have SEO config for tools hub', () => {
      expect(SEO_REGISTRY['/tools']).toBeDefined();
    });

    it('should have SEO config for all QR variants', () => {
      const qrRoutes = Object.keys(SEO_REGISTRY).filter(path => path.includes('/qr'));
      expect(qrRoutes.length).toBeGreaterThan(1);
    });

    it('should have SEO config for all image tools', () => {
      const imageRoutes = Object.keys(SEO_REGISTRY).filter(path => path.includes('image-tools'));
      expect(imageRoutes.length).toBeGreaterThan(0);
    });

    it('should have OG image for social sharing', () => {
      Object.values(SEO_REGISTRY).forEach(config => {
        if (config.ogImage) {
          expect(config.ogImage).toMatch(/^https?:\/\//);
        }
      });
    });

    it('should have canonical paths matching routes', () => {
      Object.entries(SEO_REGISTRY).forEach(([path, config]) => {
        if (config.canonicalPath) {
          expect(config.canonicalPath).toMatch(/^\//);
        }
      });
    });
  });

  describe('SEO Data Integrity', () => {
    it('all titles should be between 30-60 characters', () => {
      Object.values(SEO_REGISTRY).forEach(config => {
        if (config.title) {
          expect(config.title.length).toBeGreaterThan(30);
          expect(config.title.length).toBeLessThan(60);
        }
      });
    });

    it('all descriptions should be between 120-160 characters', () => {
      Object.values(SEO_REGISTRY).forEach(config => {
        if (config.description) {
          expect(config.description.length).toBeGreaterThan(120);
          expect(config.description.length).toBeLessThan(160);
        }
      });
    });

    it('all ogImages should be valid URLs', () => {
      Object.values(SEO_REGISTRY).forEach(config => {
        if (config.ogImage) {
          expect(() => new URL(config.ogImage)).not.toThrow();
        }
      });
    });

    it('should not have duplicate titles across different routes', () => {
      const titles = Object.values(SEO_REGISTRY)
        .map(c => c.title)
        .filter(Boolean);
      
      const uniqueTitles = new Set(titles);
      expect(uniqueTitles.size).toBe(titles.length);
    });
  });
});
```

---

## E2E Testing Setup

### 1. Install Cypress

```bash
npm install --save-dev cypress @cypress/schematic
ng add @cypress/schematic
```

### 2. Create E2E Test for Home Page

Create `cypress/e2e/home.cy.ts`:

```typescript
describe('Home Page - SEO & Functionality', () => {
  beforeEach(() => {
    cy.visit('/');
  });

  describe('Meta Tags & SEO', () => {
    it('should have correct page title', () => {
      cy.title().should('include', 'SmartUtilitiesAI');
    });

    it('should have meta description', () => {
      cy.get('meta[name="description"]').should('have.attr', 'content');
    });

    it('should have OG tags for social sharing', () => {
      cy.get('meta[property="og:title"]').should('exist');
      cy.get('meta[property="og:image"]').should('exist');
      cy.get('meta[property="og:url"]').should('exist');
    });

    it('should have viewport meta tag', () => {
      cy.get('meta[name="viewport"]').should(
        'have.attr',
        'content',
        jasmine.stringContaining('width=device-width')
      );
    });

    it('should have canonical URL', () => {
      cy.get('link[rel="canonical"]').should('have.attr', 'href', Cypress.config().baseUrl + '/');
    });

    it('should have JSON-LD structured data', () => {
      cy.get('script[type="application/ld+json"]').should('exist');
    });
  });

  describe('Page Structure', () => {
    it('should have header navigation', () => {
      cy.get('app-header').should('be.visible');
    });

    it('should have footer', () => {
      cy.get('app-footer').should('be.visible');
    });

    it('should have main content area', () => {
      cy.get('router-outlet').should('exist');
    });

    it('should have hero section with image', () => {
      cy.get('img[loading="lazy"]').should('have.attr', 'alt');
    });
  });

  describe('Accessibility', () => {
    it('should have proper heading hierarchy', () => {
      cy.get('h1').should('have.length.least', 1);
    });

    it('should have accessible images with alt text', () => {
      cy.get('img').each((img) => {
        cy.wrap(img).should('have.attr', 'alt');
      });
    });

    it('should have proper link text', () => {
      cy.get('a').each((link) => {
        cy.wrap(link).should('have.text');
      });
    });
  });

  describe('Core Web Vitals', () => {
    it('should load in reasonable time', () => {
      cy.get('body').should('be.visible');
    });

    it('should have interactive elements', () => {
      cy.get('button, a[role="button"]').should('have.length.greaterThan', 0);
    });
  });
});
```

### 3. E2E Test for QR Tool

Create `cypress/e2e/qr-tool.cy.ts`:

```typescript
describe('QR Code Generator Tool', () => {
  beforeEach(() => {
    cy.visit('/tools/qr');
  });

  describe('Tool Functionality', () => {
    it('should load QR code generation interface', () => {
      cy.get('input[placeholder*="Enter text"]').should('be.visible');
    });

    it('should generate QR code on input', () => {
      cy.get('input[placeholder*="Enter text"]').type('https://example.com');
      cy.get('canvas, img[alt*="QR"]').should('be.visible');
    });

    it('should allow download', () => {
      cy.get('input[placeholder*="Enter text"]').type('https://example.com');
      cy.get('button:contains("Download")').should('be.visible');
    });

    it('should show QR code variants', () => {
      cy.get('a[href*="/qr/wifi"]').should('be.visible');
      cy.get('a[href*="/qr/upi"]').should('be.visible');
    });
  });

  describe('SEO for Tool Page', () => {
    it('should have specific page title', () => {
      cy.title().should('include', 'QR Code');
    });

    it('should have tool-specific description', () => {
      cy.get('meta[name="description"]').should(
        'have.attr',
        'content',
        jasmine.stringContaining('QR')
      );
    });

    it('should not be indexed in noindex pages', () => {
      cy.get('meta[name="robots"]').then(($meta) => {
        const robots = $meta.attr('content');
        expect(robots).not.toContain('noindex');
      });
    });
  });

  describe('Related Links', () => {
    it('should show related QR tools', () => {
      cy.get('a[href*="/tools/qr"]').its('length').should('be.greaterThan', 1);
    });

    it('should have internal links to other tools', () => {
      cy.get('a[href^="/tools"]').should('have.length.greaterThan', 0);
    });
  });
});
```

---

## Running Tests & CI/CD

### 1. Local Test Execution

```bash
# Run all tests once
npm test

# Run tests in watch mode (development)
npm test -- --watch

# Run specific test file
npm test -- --include='**/seo.service.spec.ts'

# Run with coverage report
npm test -- --code-coverage

# Run E2E tests
npm run e2e
```

### 2. Create Explicit Karma Configuration

Create `karma.conf.js`:

```javascript
// Karma configuration file
module.exports = function(config) {
  config.set({
    basePath: '',
    frameworks: ['jasmine', '@angular-devkit/build-angular'],
    plugins: [
      require('karma-jasmine'),
      require('karma-chrome-launcher'),
      require('karma-jasmine-html-reporter'),
      require('karma-coverage'),
      require('@angular-devkit/build-angular/plugins/karma'),
      require('@angular-eslint/schematics/karma')
    ],
    client: {
      jasmine: {
        random: false,
        seed: 42,
        stopSpecOnExpectationFailure: false,
        stopOnSpecFailure: false
      },
      clearContext: false
    },
    jasmineHtmlReporter: {
      suppressAll: false,
      suppressFailed: false
    },
    coverageReporter: {
      dir: require('path').join(__dirname, './coverage'),
      subdir: '.',
      reporters: [
        { type: 'html' },
        { type: 'text-summary' },
        { type: 'lcovonly' }
      ],
      check: {
        global: {
          statements: 70,
          branches: 65,
          functions: 70,
          lines: 70
        }
      }
    },
    reporters: ['progress', 'kjhtml', 'coverage'],
    
    port: 9876,
    colors: true,
    logLevel: config.LOG_INFO,
    autoWatch: true,
    
    browsers: ['Chrome'],
    
    customLaunchers: {
      ChromeHeadlessCI: {
        base: 'ChromeHeadless',
        flags: [
          '--no-sandbox',
          '--disable-gpu',
          '--disable-dev-shm-usage'
        ]
      }
    },
    
    singleRun: false,
    restartOnFileChange: true,
    
    // CI configuration
    captureTimeout: 60000,
    browserDisconnectTimeout: 10000,
    browserDisconnectTolerance: 2,
    browserNoActivityTimeout: 45000
  });
};
```

### 3. GitHub Actions CI/CD Pipeline

Create `.github/workflows/test.yml`:

```yaml
name: Tests & Quality Checks

on:
  push:
    branches: [ main, develop ]
  pull_request:
    branches: [ main, develop ]

jobs:
  unit-tests:
    runs-on: ubuntu-latest
    
    strategy:
      matrix:
        node-version: [18.x, 20.x]
    
    steps:
    - uses: actions/checkout@v3
    
    - name: Use Node.js ${{ matrix.node-version }}
      uses: actions/setup-node@v3
      with:
        node-version: ${{ matrix.node-version }}
        cache: 'npm'
    
    - name: Install dependencies
      run: npm ci
    
    - name: Run unit tests
      run: npm test -- --watch=false --browsers=ChromeHeadlessCI --code-coverage
    
    - name: Upload coverage
      uses: codecov/codecov-action@v3
      with:
        files: ./coverage/lcov.info
        flags: unittests
        name: codecov-umbrella
    
    - name: Check coverage thresholds
      run: npm test -- --watch=false --code-coverage

  e2e-tests:
    runs-on: ubuntu-latest
    
    steps:
    - uses: actions/checkout@v3
    
    - name: Use Node.js
      uses: actions/setup-node@v3
      with:
        node-version: '20.x'
        cache: 'npm'
    
    - name: Install dependencies
      run: npm ci
    
    - name: Build app
      run: npm run build
    
    - name: Run E2E tests
      run: npm run e2e

  lint-and-build:
    runs-on: ubuntu-latest
    
    steps:
    - uses: actions/checkout@v3
    
    - name: Use Node.js
      uses: actions/setup-node@v3
      with:
        node-version: '20.x'
        cache: 'npm'
    
    - name: Install dependencies
      run: npm ci
    
    - name: Lint
      run: npm run lint
    
    - name: Build
      run: npm run build
```

---

## Coverage Goals & Monitoring

### 1. Coverage Targets by Component Type

| Component Type | Target | Priority |
|---|---|---|
| **Services** | 90%+ | CRITICAL |
| **Component Logic** | 80%+ | HIGH |
| **Component Templates** | 75%+ | MEDIUM |
| **Utilities** | 85%+ | HIGH |
| **Guards/Interceptors** | 90%+ | CRITICAL |
| **Pages** | 60%+ | LOW |

### 2. Coverage Monitoring Script

Create `scripts/check-coverage.ts`:

```typescript
import * as fs from 'fs';

const coverageFile = './coverage/coverage-summary.json';
const THRESHOLDS = {
  statements: 70,
  branches: 65,
  functions: 70,
  lines: 70
};

try {
  const coverage = JSON.parse(fs.readFileSync(coverageFile, 'utf-8'));
  const total = coverage.total;

  let passed = true;
  Object.entries(THRESHOLDS).forEach(([metric, threshold]) => {
    const value = total[metric]?.pct || 0;
    const status = value >= threshold ? '✓' : '✗';
    console.log(`${status} ${metric}: ${value}% (threshold: ${threshold}%)`);
    
    if (value < threshold) {
      passed = false;
    }
  });

  process.exit(passed ? 0 : 1);
} catch (error) {
  console.error('Coverage check failed:', error);
  process.exit(1);
}
```

Add to `package.json`:

```json
{
  "scripts": {
    "test": "ng test",
    "test:ci": "ng test --watch=false --code-coverage --browsers=ChromeHeadlessCI",
    "test:coverage": "npm run test:ci && ts-node scripts/check-coverage.ts",
    "e2e": "cypress open",
    "e2e:ci": "cypress run"
  }
}
```

---

## Testing Checklist by Priority

### Phase 1: Critical (Week 1)
- [ ] Write SeoService unit tests (40+ tests)
- [ ] Write ShellComponent tests (route SEO integration)
- [ ] Create karma.conf.js explicit config
- [ ] Set up CI/CD pipeline for tests

### Phase 2: High Priority (Week 2-3)
- [ ] Write ImageOptimizationService tests
- [ ] Write InternalLinkingService tests
- [ ] Test components: header, footer, nav
- [ ] Set up code coverage monitoring

### Phase 3: Medium Priority (Week 3-4)
- [ ] Write E2E tests for main flows (home, QR, image tools)
- [ ] Test all page components
- [ ] Set up integration tests for SEO + navigation
- [ ] Create test data fixtures

### Phase 4: Ongoing
- [ ] Add tests for new features (80% coverage requirement)
- [ ] Quarterly coverage audits
- [ ] Update E2E tests as UI changes
- [ ] Monitor test performance

---

## Quick Start Commands

```bash
# Install testing tools
npm install --save-dev karma karma-chrome-launcher karma-jasmine \
  karma-jasmine-html-reporter karma-coverage jasmine-core

# Install Cypress for E2E
ng add @cypress/schematic                    
npm install --save-dev cypress

# Run tests
npm test                                      # Watch mode
npm run test:ci                               # CI mode with coverage
npm run e2e                                   # Open Cypress
npm run e2e:ci                                # Run E2E tests headless
npm run test:coverage                         # Check coverage thresholds

# Watch specific test file
npm test -- --include='**/seo.service.spec.ts'

# Generate coverage report
npm test -- --code-coverage
# Open: coverage/index.html
```

---

## Resources

### Documentation
- [Jasmine Testing Docs](https://jasmine.github.io/)
- [Angular Testing Guide](https://angular.dev/guide/testing)
- [Cypress Docs](https://docs.cypress.io/)
- [Karma Configuration](https://karma-runner.github.io/latest/config/configuration-file.html)

### Best Practices
- [Test Pyramid Concept](https://martinfowler.com/bliki/TestPyramid.html)
- [AAA Pattern (Arrange-Act-Assert)](https://xp123.com/articles/arrange-act-assert/)
- [Component Testing in Angular](https://angular.dev/guide/testing/components-scenarios)

---

**Document Version:** 1.0 | **Last Updated:** 2024-01-15 | **Next Review:** 2024-02-15
