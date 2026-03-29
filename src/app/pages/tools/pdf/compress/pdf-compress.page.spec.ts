import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute, RouterLink, NavigationEnd } from '@angular/router';
import { DomSanitizer } from '@angular/platform-browser';
import { of, Subject } from 'rxjs';
import { PdfCompressPage } from './pdf-compress.page';

describe('PdfCompressPage', () => {
  let component: PdfCompressPage;
  let fixture: ComponentFixture<PdfCompressPage>;
  let sanitizer: DomSanitizer;

  beforeEach(async () => {
    const routerEventsSubject = new Subject();
    // Emit a NavigationEnd event to complete the RouterLink subscription
    routerEventsSubject.next(new NavigationEnd(1, '/test', '/test'));

    const mockRouter = {
      navigate: jasmine.createSpy('navigate'),
      createUrlTree: jasmine.createSpy('createUrlTree').and.returnValue({
        toString: () => '/'
      }),
      serializeUrl: jasmine.createSpy('serializeUrl').and.returnValue('/'),
      events: routerEventsSubject.asObservable(),
      url: '/'
    };

    const mockActivatedRoute = {
      params: of({}),
      queryParams: of({})
    };

    await TestBed.configureTestingModule({
      imports: [CommonModule, RouterLink, PdfCompressPage],
      providers: [
        { provide: Router, useValue: mockRouter },
        { provide: ActivatedRoute, useValue: mockActivatedRoute }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(PdfCompressPage);
    component = fixture.componentInstance;
    sanitizer = TestBed.inject(DomSanitizer);
    fixture.detectChanges();
  });

  describe('Component Initialization', () => {
    it('should create the component', () => {
      expect(component).toBeTruthy();
    });

    it('should initialize with no input file', () => {
      expect(component.inFile()).toBeNull();
    });

    it('should initialize with default preset (light)', () => {
      expect(component.preset()).toBe('light');
    });

    it('should initialize with default quality (1.0)', () => {
      expect(component.quality()).toBe(1.0);
    });

    it('should initialize with default scale (2.0)', () => {
      expect(component.scale()).toBe(2.0);
    });

    it('should have no output initially', () => {
      expect(component.outBlob()).toBeNull();
      expect(component.outUrl()).toBe('');
    });
  });

  describe('Computed Signals', () => {
    it('hasInput should be true only when file is set', () => {
      expect(component.hasInput()).toBeFalse();

      const file = new File(['test'], 'test.pdf', { type: 'application/pdf' });
      component.inFile.set(file);

      expect(component.hasInput()).toBeTrue();
    });

    it('hasOutput should require blob and URL', () => {
      expect(component.hasOutput()).toBeFalse();

      component.outBlob.set(new Blob(['test']));
      expect(component.hasOutput()).toBeFalse();

      component.outUrl.set('blob:test');
      expect(component.hasOutput()).toBeTrue();
    });

    it('canCompress should require input and not busy', () => {
      expect(component.canCompress()).toBeFalse();

      const file = new File(['test'], 'test.pdf', { type: 'application/pdf' });
      component.inFile.set(file);
      expect(component.canCompress()).toBeTrue();

      component.busy.set(true);
      expect(component.canCompress()).toBeFalse();
    });

    it('progressPct should calculate percentage correctly', () => {
      component.total.set(0);
      component.done.set(0);
      expect(component.progressPct()).toBe(0);

      component.total.set(100);
      component.done.set(25);
      expect(component.progressPct()).toBe(25);

      component.done.set(100);
      expect(component.progressPct()).toBe(100);
    });

    it('savedPct should calculate size reduction percentage', () => {
      component.inBytes.set(1000);
      component.outBytes.set(500);

      expect(component.savedPct()).toBe(50);

      component.outBytes.set(750);
      expect(component.savedPct()).toBe(25);

      component.outBytes.set(1000);
      expect(component.savedPct()).toBe(0);
    });

    it('savedPct should handle missing values', () => {
      expect(component.savedPct()).toBe(0);

      component.inBytes.set(1000);
      expect(component.savedPct()).toBe(0);

      component.outBytes.set(500);
      expect(component.savedPct()).toBe(50);
    });
  });

  describe('Preset Configuration', () => {
    it('should support light preset', () => {
      component.preset.set('light');
      expect(component.preset()).toBe('light');
    });

    it('should support balanced preset', () => {
      component.preset.set('balanced');
      expect(component.preset()).toBe('balanced');
    });

    it('should support strong preset', () => {
      component.preset.set('strong');
      expect(component.preset()).toBe('strong');
    });

    it('should support custom preset', () => {
      component.preset.set('custom');
      expect(component.preset()).toBe('custom');
    });
  });

  describe('Quality Settings', () => {
    it('should accept quality from 0 to 1', () => {
      component.quality.set(0);
      expect(component.quality()).toBe(0);

      component.quality.set(0.5);
      expect(component.quality()).toBe(0.5);

      component.quality.set(1.0);
      expect(component.quality()).toBe(1.0);
    });
  });

  describe('Scale Settings', () => {
    it('should accept scale settings', () => {
      component.scale.set(1.0);
      expect(component.scale()).toBe(1.0);

      component.scale.set(2.0);
      expect(component.scale()).toBe(2.0);

      component.scale.set(3.0);
      expect(component.scale()).toBe(3.0);
    });
  });

  describe('Text Heavy Warning', () => {
    it('should show warning for text-heavy PDFs', () => {
      expect(component.textHeavyWarning()).toBeFalse();

      component.textHeavyWarning.set(true);
      expect(component.textHeavyWarning()).toBeTrue();
    });
  });

  describe('Progress Tracking', () => {
    it('should track compression progress', () => {
      component.total.set(100);

      component.done.set(0);
      expect(component.progressPct()).toBe(0);

      component.done.set(50);
      expect(component.progressPct()).toBe(50);

      component.done.set(100);
      expect(component.progressPct()).toBe(100);
    });

    it('should not divide by zero when total is 0', () => {
      component.total.set(0);
      component.done.set(5);

      expect(() => component.progressPct()).not.toThrow();
      expect(component.progressPct()).toBe(0);
    });
  });

  describe('Output File Naming', () => {
    it('should default to compressed.pdf', () => {
      expect(component.outName()).toBe('compressed.pdf');
    });

    it('should update output name', () => {
      component.outName.set('custom-compressed.pdf');
      expect(component.outName()).toBe('custom-compressed.pdf');
    });
  });

  describe('Preview Management', () => {
    it('should have initial preview page of 1', () => {
      expect(component.previewPage()).toBe(1);
    });

    it('should update preview page', () => {
      component.previewPage.set(5);
      expect(component.previewPage()).toBe(5);
    });

    it('should store preview URL', () => {
      component.previewUrl.set('data:application/pdf;base64,xxx');
      expect(component.previewUrl()).toBeTruthy();
    });
  });

  describe('Modal Management', () => {
    it('should open process modal', () => {
      expect(component.processModalOpen()).toBeFalse();

      component.processModalOpen.set(true);
      expect(component.processModalOpen()).toBeTrue();
    });

    it('should mark process done', () => {
      expect(component.processDone()).toBeFalse();

      component.processDone.set(true);
      expect(component.processDone()).toBeTrue();
    });
  });

  describe('Toast Notifications', () => {
    it('should store toast messages', () => {
      expect(component.toast()).toBeNull();

      component.toast.set({ kind: 'ok', msg: 'Success' });
      expect(component.toast()).toEqual({ kind: 'ok', msg: 'Success' });
    });

    it('should support different toast kinds', () => {
      component.toast.set({ kind: 'ok', msg: 'Good' });
      expect(component.toast()?.kind).toBe('ok');

      component.toast.set({ kind: 'warn', msg: 'Warning' });
      expect(component.toast()?.kind).toBe('warn');

      component.toast.set({ kind: 'bad', msg: 'Error' });
      expect(component.toast()?.kind).toBe('bad');
    });
  });

  describe('Input Tracking', () => {
    it('should track input file name', () => {
      expect(component.inName()).toBe('');

      component.inName.set('document.pdf');
      expect(component.inName()).toBe('document.pdf');
    });

    it('should track input file size', () => {
      expect(component.inBytes()).toBe(0);

      component.inBytes.set(5242880); // 5MB
      expect(component.inBytes()).toBe(5242880);
    });

    it('should track page count', () => {
      expect(component.pages()).toBe(0);

      component.pages.set(50);
      expect(component.pages()).toBe(50);
    });
  });

  describe('Output Tracking', () => {
    it('should track output file size', () => {
      expect(component.outBytes()).toBe(0);

      component.outBytes.set(2621440); // 2.5MB
      expect(component.outBytes()).toBe(2621440);
    });
  });

  describe('Busy State', () => {
    it('should track compression busy state', () => {
      expect(component.busy()).toBeFalse();

      component.busy.set(true);
      expect(component.busy()).toBeTrue();

      component.busy.set(false);
      expect(component.busy()).toBeFalse();
    });

    it('canCompress should be false when busy', () => {
      const file = new File(['test'], 'test.pdf', { type: 'application/pdf' });
      component.inFile.set(file);

      expect(component.canCompress()).toBeTrue();

      component.busy.set(true);
      expect(component.canCompress()).toBeFalse();
    });
  });

  describe('File Size Validation', () => {
    it('should handle large files', () => {
      component.inBytes.set(100 * 1024 * 1024); // 100MB

      // Should not throw
      expect(() => {
        component.hasInput();
      }).not.toThrow();
    });

    it('should track compression savings', () => {
      // Original: 10MB, Compressed: 5MB = 50% savings
      component.inBytes.set(10 * 1024 * 1024);
      component.outBytes.set(5 * 1024 * 1024);

      expect(component.savedPct()).toBe(50);
    });
  });

  describe('Sanitizer Integration', () => {
    it('should use sanitizer for preview', () => {
      spyOn(sanitizer, 'bypassSecurityTrustResourceUrl').and.returnValue('safe-url' as any);

      // Component should have access to sanitizer
      expect(component['sanitizer']).toBe(sanitizer);
    });
  });
});
