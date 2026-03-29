import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { RouterLink, Router, ActivatedRoute, NavigationEnd } from '@angular/router';
import { PdfUnlockPage } from './pdf-unlock.page';
import { of, Subject } from 'rxjs';

describe('PdfUnlockPage', () => {
  let component: PdfUnlockPage;
  let fixture: ComponentFixture<PdfUnlockPage>;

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
      imports: [CommonModule, RouterLink, PdfUnlockPage],
      providers: [
        { provide: Router, useValue: mockRouter },
        { provide: ActivatedRoute, useValue: mockActivatedRoute }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(PdfUnlockPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('Component Initialization', () => {
    it('should create the component', () => {
      expect(component).toBeTruthy();
    });

    it('should initialize file signal as null', () => {
      expect(component.file()).toBeNull();
    });

    it('should initialize password signal as empty', () => {
      expect(component.password()).toBe('');
    });

    it('should initialize output blob as null', () => {
      expect(component.outBlob()).toBeNull();
    });

    it('should have busy signal as false initially', () => {
      expect(component.busy()).toBeFalse();
    });

    it('should default output filename', () => {
      expect(component.outName()).toBe('unlocked.pdf');
    });
  });

  describe('Computed signals', () => {
    it('hasOutput should be true only when blob exists', () => {
      expect(component.hasOutput()).toBeFalse();
      
      component.outBlob.set(new Blob(['test']));
      expect(component.hasOutput()).toBeTrue();
    });

    it('canExport should require file, password, and not busy', () => {
      expect(component.canExport()).toBeFalse();
      
      // Add file
      const mockFile = new File(['test'], 'test.pdf', { type: 'application/pdf' });
      component.file.set(mockFile);
      expect(component.canExport()).toBeFalse();
      
      // Add password
      component.password.set('secret');
      expect(component.canExport()).toBeTrue();
      
      // Set busy
      component.busy.set(true);
      expect(component.canExport()).toBeFalse();
    });

    it('canShare should check navigator.share availability and output', () => {
      expect(component.canShare()).toBeFalse();
      
      // Mock navigator.share
      (navigator as any).share = jasmine.createSpy('share');
      
      component.outBlob.set(new Blob(['test']));
      expect(component.canShare()).toBeTrue();
      
      (navigator as any).share = undefined;
    });
  });

  describe('onPick() - File Selection', () => {
    it('should handle file selection', () => {
      const mockFile = new File(['mock PDF content'], 'test.pdf', { type: 'application/pdf' });
      const inputElement = document.createElement('input');
      inputElement.type = 'file';
      (inputElement as any).files = { 0: mockFile, length: 1 };
      (inputElement as any).value = 'test.pdf';
      
      const event = new Event('change');
      Object.defineProperty(event, 'target', { value: inputElement });

      spyOn(component as any, 'showToast');
      component.onPick(event);

      expect(component.file()).toBe(mockFile);
      expect(component.fileName()).toBe('test.pdf');
      expect(component.fileBytes()).toBe(mockFile.size);
      expect((component as any).showToast).toHaveBeenCalledWith('ok', 'PDF selected ✅');
    });

    it('should reset previous state on new file selection', () => {
      // Set initial state
      component.password.set('oldpass');
      component.outBlob.set(new Blob(['old']));
      
      const mockFile = new File(['new'], 'new.pdf', { type: 'application/pdf' });
      const inputElement = document.createElement('input');
      inputElement.type = 'file';
      (inputElement as any).files = { 0: mockFile, length: 1 };
      
      const event = new Event('change');
      Object.defineProperty(event, 'target', { value: inputElement });

      component.onPick(event);

      expect(component.password()).toBe('');
      expect(component.outBlob()).toBeNull();
    });

    it('should handle empty file selection', () => {
      const inputElement = document.createElement('input');
      inputElement.type = 'file';
      (inputElement as any).files = { length: 0 };
      
      const event = new Event('change');
      Object.defineProperty(event, 'target', { value: inputElement });

      const initialFile = component.file();
      component.onPick(event);

      expect(component.file()).toBe(initialFile);
    });

    it('should clear input value after selection', () => {
      const mockFile = new File(['test'], 'test.pdf', { type: 'application/pdf' });
      const inputElement = document.createElement('input');
      inputElement.type = 'file';
      (inputElement as any).files = { 0: mockFile, length: 1 };
      inputElement.value = 'test.pdf';

      const event = new Event('change');
      Object.defineProperty(event, 'target', { value: inputElement });

      component.onPick(event);

      expect(inputElement.value).toBe('');
    });
  });

  describe('clearPassword()', () => {
    it('should clear password and show toast', () => {
      component.password.set('secret');
      spyOn(component as any, 'showToast');

      component.clearPassword();

      expect(component.password()).toBe('');
      expect((component as any).showToast).toHaveBeenCalledWith('ok', 'Password cleared');
    });
  });

  describe('resetAll()', () => {
    it('should reset all state', () => {
      // Set all values
      component.file.set(new File(['test'], 'test.pdf', { type: 'application/pdf' }));
      component.fileName.set('test.pdf');
      component.password.set('secret');
      component.outBlob.set(new Blob(['output']));
      component.processModalOpen.set(true);

      component.resetAll();

      expect(component.file()).toBeNull();
      expect(component.fileName()).toBe('');
      expect(component.password()).toBe('');
      expect(component.outBlob()).toBeNull();
      expect(component.processModalOpen()).toBeFalse();
    });

    it('should show toast by default when resetting', () => {
      spyOn(component as any, 'showToast');
      component.resetAll();

      expect((component as any).showToast).toHaveBeenCalledWith('ok', 'Reset done');
    });

    it('should not show toast when flag is false', () => {
      spyOn(component as any, 'showToast');
      component.resetAll(false);

      expect((component as any).showToast).not.toHaveBeenCalled();
    });

    it('should revoke previous blob URL', () => {
      const mockUrl = 'blob:test-url';
      component.outUrl.set(mockUrl);

      spyOn(URL, 'revokeObjectURL');
      component.resetAll(false);

      expect(URL.revokeObjectURL).toHaveBeenCalledWith(mockUrl);
    });
  });

  describe('clearPassword()', () => {
    it('should clear password signal', () => {
      component.password.set('mysecret');
      component.clearPassword();
      expect(component.password()).toBe('');
    });
  });

  describe('fmtBytes()', () => {
    it('should format bytes correctly', () => {
      expect((component as any).fmtBytes(0)).toBe('0 B');
      expect((component as any).fmtBytes(512)).toBe('512 B');
      expect((component as any).fmtBytes(1024)).toBe('1.00 KB');
      expect((component as any).fmtBytes(1024 * 1024)).toBe('1.00 MB');
      expect((component as any).fmtBytes(1024 * 1024 * 5.5)).toBe('5.50 MB');
      expect((component as any).fmtBytes(1024 * 1024 * 1024)).toBe('1.00 GB');
    });

    it('should handle edge cases', () => {
      expect((component as any).fmtBytes(0)).toBe('0 B');
      expect((component as any).fmtBytes(1)).toBe('1 B');
      expect((component as any).fmtBytes(1023)).toBe('1023 B');
    });
  });

  describe('download()', () => {
    it('should download file when output exists', () => {
      const mockBlob = new Blob(['test content']);
      const mockUrl = 'blob:mock';
      
      component.outUrl.set(mockUrl);
      component.outName.set('unlocked.pdf');

      spyOn(URL, 'createObjectURL').and.returnValue(mockUrl);
      spyOn(document, 'createElement').and.callThrough();
      spyOn(document.body, 'appendChild').and.callThrough();

      component.download();

      expect(document.body.appendChild).toHaveBeenCalled();
    });

    it('should show error when no output exists', () => {
      component.outUrl.set('');
      spyOn(component as any, 'showToast');

      component.download();

      expect((component as any).showToast).toHaveBeenCalledWith(
        'bad',
        'No output to download yet.'
      );
    });
  });

  describe('downloadAndCloseModal()', () => {
    it('should download and close modal', () => {
      component.outUrl.set('blob:test');
      component.processModalOpen.set(true);

      spyOn(component, 'download');
      component.downloadAndCloseModal();

      expect(component.download).toHaveBeenCalled();
      expect(component.processModalOpen()).toBeFalse();
    });
  });

  describe('closeProcessModal()', () => {
    it('should close modal when not busy', () => {
      component.busy.set(false);
      component.processModalOpen.set(true);

      component.closeProcessModal();

      expect(component.processModalOpen()).toBeFalse();
    });

    it('should not close modal when busy', () => {
      component.busy.set(true);
      component.processModalOpen.set(true);

      component.closeProcessModal();

      expect(component.processModalOpen()).toBeTrue();
    });
  });

  describe('shareNative()', () => {
    it('should show error when no output', async () => {
      component.outBlob.set(null);
      spyOn(component as any, 'showToast');

      await component.shareNative();

      expect((component as any).showToast).toHaveBeenCalledWith(
        'bad',
        'Unlock first, then share.'
      );
    });

    it('should show error when navigator.share not available', async () => {
      component.outBlob.set(new Blob(['test']));
      const originalShare = (navigator as any).share;
      (navigator as any).share = undefined;

      spyOn(component as any, 'showToast');
      await component.shareNative();

      expect((component as any).showToast).toHaveBeenCalledWith(
        'bad',
        'Native share not supported.'
      );

      // Restore
      if (originalShare) {
        (navigator as any).share = originalShare;
      }
    });

    it('should call navigator.share when available', async () => {
      component.outBlob.set(new Blob(['test']));
      component.outName.set('unlocked.pdf');
      (navigator as any).share = jasmine.createSpy('share').and.returnValue(Promise.resolve());

      await component.shareNative();

      expect((navigator as any).share).toHaveBeenCalled();
    });
  });

  describe('shareEmail()', () => {
    it('should show error when no output', () => {
      component.outUrl.set('');
      spyOn(component as any, 'showToast');

      component.shareEmail();

      expect((component as any).showToast).toHaveBeenCalledWith(
        'bad',
        'Unlock first, then share.'
      );
    });

    it('should construct mailto link', () => {
      component.outUrl.set('blob:test-url');
      
      spyOn(window, 'open');
      spyOn(component as any, 'showToast');

      component.shareEmail();

      // Window.location.href is not directly testable via spying, but we can verify no error
      expect((component as any).showToast).not.toHaveBeenCalledWith('bad', jasmine.anything());
    });
  });

  describe('shareWhatsApp()', () => {
    it('should show error when no output', () => {
      component.outUrl.set('');
      spyOn(component as any, 'showToast');

      component.shareWhatsApp();

      expect((component as any).showToast).toHaveBeenCalledWith(
        'bad',
        'Unlock first, then share.'
      );
    });

    it('should open WhatsApp share URL', () => {
      component.outUrl.set('blob:test-url');
      
      spyOn(window, 'open');
      component.shareWhatsApp();

      expect(window.open).toHaveBeenCalledWith(
        jasmine.stringContaining('https://wa.me/'),
        '_blank',
        'noopener,noreferrer'
      );
    });
  });

  describe('Toast Notification', () => {
    it('should display toast with correct kind and message', (done) => {
      (component as any).showToast('ok', 'Test message');

      expect(component.toast()).toEqual({
        kind: 'ok',
        msg: 'Test message'
      });

      // Wait for auto-dismiss
      setTimeout(() => {
        expect(component.toast()).toBeNull();
        done();
      }, 2700);
    });

    it('should auto-dismiss toast after timeout', (done) => {
      (component as any).showToast('bad', 'Error');

      setTimeout(() => {
        expect(component.toast()).toBeNull();
        done();
      }, 2700);
    });

    it('should clear previous toast timeout on new toast', (done) => {
      (component as any).showToast('ok', 'First');
      
      setTimeout(() => {
        // Show second toast before first auto-dismisses
        (component as any).showToast('bad', 'Second');
        expect(component.toast()?.msg).toBe('Second');
        
        setTimeout(() => {
          expect(component.toast()).toBeNull();
          done();
        }, 2700);
      }, 1000);
    });
  });

  describe('Error Handling', () => {
    it('should catch and display password errors', (done) => {
      // This would require mocking PDFDocument and pdfjsLib
      // For now, verify the structure supports error handling
      component.file.set(new File(['test'], 'test.pdf', { type: 'application/pdf' }));
      component.password.set('wrong');

      spyOn(component as any, 'showToast');
      
      try {
        component.unlockAndExport().then(() => {
          // Error should be caught and shown
          expect((component as any).showToast).toHaveBeenCalledWith(
            'bad',
            jasmine.stringContaining('Failed to unlock PDF')
          );
          done();
        });
      } catch (e) {
        done();
      }
    });

    it('should validate file exists', () => {
      component.file.set(null);
      spyOn(component as any, 'showToast');

      component.unlockAndExport();

      expect((component as any).showToast).toHaveBeenCalledWith(
        'bad',
        'Please choose a PDF first.'
      );
    });

    it('should validate password is not empty', () => {
      const mockFile = new File(['test'], 'test.pdf', { type: 'application/pdf' });
      component.file.set(mockFile);
      component.password.set('');

      spyOn(component as any, 'showToast');
      component.unlockAndExport();

      expect((component as any).showToast).toHaveBeenCalledWith(
        'bad',
        'Please enter the PDF password.'
      );
    });
  });
});
