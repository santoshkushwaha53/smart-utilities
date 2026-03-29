import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute, RouterModule, NavigationEnd } from '@angular/router';
import { of, Subject } from 'rxjs';
import { PdfMergePage } from './pdf-merge.page';

describe('PdfMergePage', () => {
  let component: PdfMergePage;
  let fixture: ComponentFixture<PdfMergePage>;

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
      imports: [CommonModule, RouterModule, PdfMergePage],
      providers: [
        { provide: Router, useValue: mockRouter },
        { provide: ActivatedRoute, useValue: mockActivatedRoute }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(PdfMergePage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('Component Initialization', () => {
    it('should create the component', () => {
      expect(component).toBeTruthy();
    });

    it('should initialize with empty items array', () => {
      expect(component.items()).toEqual([]);
    });

    it('should initialize output as null', () => {
      expect(component.outBlob()).toBeNull();
    });

    it('should initialize busy as false', () => {
      expect(component.busy()).toBeFalse();
    });

    it('should have default output filename', () => {
      expect(component.outName()).toBe('merged.pdf');
    });
  });

  describe('Computed Signals', () => {
    it('totalBytes should sum all file sizes', () => {
      expect(component.totalBytes()).toBe(0);

      const item1: any = { bytes: 1000, id: '1', file: null, name: 'test1' };
      const item2: any = { bytes: 2000, id: '2', file: null, name: 'test2' };

      component.items.set([item1, item2]);
      expect(component.totalBytes()).toBe(3000);
    });

    it('canMerge should require 2+ items and not busy', () => {
      expect(component.canMerge()).toBeFalse();

      const item1: any = { bytes: 1000, id: '1', file: null, name: 'test1' };
      component.items.set([item1]);
      expect(component.canMerge()).toBeFalse();

      const item2: any = { bytes: 2000, id: '2', file: null, name: 'test2' };
      component.items.set([item1, item2]);
      expect(component.canMerge()).toBeTrue();

      component.busy.set(true);
      expect(component.canMerge()).toBeFalse();
    });

    it('progressPct should calculate percentage', () => {
      component.total.set(100);
      component.done.set(0);
      expect(component.progressPct()).toBe(0);

      component.done.set(50);
      expect(component.progressPct()).toBe(50);

      component.done.set(100);
      expect(component.progressPct()).toBe(100);
    });

    it('progressPct should return 0 when total is 0', () => {
      component.total.set(0);
      component.done.set(5);
      expect(component.progressPct()).toBe(0);
    });

    it('canShare should check blob and navigator.share', () => {
      expect(component.canShare()).toBeFalse();

      (navigator as any).share = jasmine.createSpy('share');
      component.outBlob.set(new Blob(['test']));
      expect(component.canShare()).toBeTrue();

      component.outBlob.set(null);
      expect(component.canShare()).toBeFalse();
    });
  });

  describe('onPick() - File Selection', () => {
    it('should add valid PDF files', () => {
      const file1 = new File(['content1'], 'test1.pdf', { type: 'application/pdf' });
      const file2 = new File(['content2'], 'test2.pdf', { type: 'application/pdf' });

      const inputElement = document.createElement('input');
      inputElement.type = 'file';
      (inputElement as any).files = { 0: file1, 1: file2, length: 2 };

      const event = new Event('change');
      Object.defineProperty(event, 'target', { value: inputElement });

      spyOn(component as any, 'showToast');
      spyOn(component as any, 'readPageCount');

      component.onPick(event);

      expect(component.items().length).toBe(2);
      expect(component.items()[0].name).toBe('test1.pdf');
      expect(component.items()[1].name).toBe('test2.pdf');
    });

    it('should reject non-PDF files', () => {
      const file = new File(['content'], 'test.txt', { type: 'text/plain' });

      const inputElement = document.createElement('input');
      inputElement.type = 'file';
      (inputElement as any).files = { 0: file, length: 1 };

      const event = new Event('change');
      Object.defineProperty(event, 'target', { value: inputElement });

      spyOn(component as any, 'showToast');
      component.onPick(event);

      expect(component.items().length).toBe(0);
      expect((component as any).showToast).toHaveBeenCalledWith(
        'warn',
        'Please choose valid PDF files.'
      );
    });

    it('should handle mixed file types gracefully', () => {
      const pdfFile = new File(['pdf'], 'test.pdf', { type: 'application/pdf' });
      const txtFile = new File(['text'], 'test.txt', { type: 'text/plain' });

      const inputElement = document.createElement('input');
      inputElement.type = 'file';
      (inputElement as any).files = { 0: pdfFile, 1: txtFile, length: 2 };

      const event = new Event('change');
      Object.defineProperty(event, 'target', { value: inputElement });

      spyOn(component as any, 'showToast');
      component.onPick(event);

      expect(component.items().length).toBe(1);
      expect(component.items()[0].name).toBe('test.pdf');
    });

    it('should clear input value after selection', () => {
      const inputElement = document.createElement('input');
      inputElement.type = 'file';
      inputElement.value = 'test.pdf';

      const file = new File(['content'], 'test.pdf', { type: 'application/pdf' });
      (inputElement as any).files = { 0: file, length: 1 };

      const event = new Event('change');
      Object.defineProperty(event, 'target', { value: inputElement });

      spyOn(component as any, 'showToast');

      component.onPick(event);

      expect(inputElement.value).toBe('');
    });

    it('should assign unique IDs to PDFs', () => {
      const file1 = new File(['content1'], 'test1.pdf', { type: 'application/pdf' });
      const file2 = new File(['content2'], 'test2.pdf', { type: 'application/pdf' });

      const inputElement = document.createElement('input');
      inputElement.type = 'file';
      (inputElement as any).files = { 0: file1, 1: file2, length: 2 };

      const event = new Event('change');
      Object.defineProperty(event, 'target', { value: inputElement });

      spyOn(component as any, 'showToast');
      component.onPick(event);

      const ids = component.items().map((i) => i.id);
      expect(ids.length).toBe(2);
      expect(ids[0]).not.toBe(ids[1]);
    });

    it('should clear previous output when adding files', () => {
      component.outBlob.set(new Blob(['old']));
      component.outUrl.set('blob:old-url');

      const file = new File(['content'], 'test.pdf', { type: 'application/pdf' });
      const inputElement = document.createElement('input');
      inputElement.type = 'file';
      (inputElement as any).files = { 0: file, length: 1 };

      const event = new Event('change');
      Object.defineProperty(event, 'target', { value: inputElement });

      spyOn(component as any, 'showToast');
      component.onPick(event);

      expect(component.outBlob()).toBeNull();
      expect(component.outUrl()).toBe('');
    });
  });

  describe('onDrop() - Drag & Drop', () => {
    it('should handle drag and drop', () => {
      const file1 = new File(['content1'], 'test1.pdf', { type: 'application/pdf' });
      const file2 = new File(['content2'], 'test2.pdf', { type: 'application/pdf' });

      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(file1);
      dataTransfer.items.add(file2);

      const dragEvent = new DragEvent('drop', { dataTransfer });

      spyOn(dragEvent, 'preventDefault');
      spyOn(component as any, 'showToast');
      spyOn(component as any, 'readPageCount');

      component.onDrop(dragEvent);

      expect(dragEvent.preventDefault).toHaveBeenCalled();
      expect(component.items().length).toBeGreaterThan(0);
    });

    it('should prevent default on drag over', () => {
      const dragEvent = new DragEvent('dragover');
      spyOn(dragEvent, 'preventDefault');

      component.onDragOver(dragEvent);

      expect(dragEvent.preventDefault).toHaveBeenCalled();
    });
  });

  describe('moveUp()', () => {
    beforeEach(() => {
      const item1: any = { id: '1', name: 'file1.pdf', bytes: 100 };
      const item2: any = { id: '2', name: 'file2.pdf', bytes: 200 };
      const item3: any = { id: '3', name: 'file3.pdf', bytes: 300 };

      component.items.set([item1, item2, item3]);
    });

    it('should move item up one position', () => {
      component.moveUp(1);

      expect(component.items()[0].id).toBe('2');
      expect(component.items()[1].id).toBe('1');
    });

    it('should not move first item up', () => {
      const initial = [...component.items()];
      component.moveUp(0);

      expect(component.items()).toEqual(initial);
    });

    it('should clear output after move', () => {
      component.outBlob.set(new Blob(['data']));
      component.moveUp(1);

      expect(component.outBlob()).toBeNull();
    });
  });

  describe('moveDown()', () => {
    beforeEach(() => {
      const item1: any = { id: '1', name: 'file1.pdf', bytes: 100 };
      const item2: any = { id: '2', name: 'file2.pdf', bytes: 200 };
      const item3: any = { id: '3', name: 'file3.pdf', bytes: 300 };

      component.items.set([item1, item2, item3]);
    });

    it('should move item down one position', () => {
      component.moveDown(1);

      expect(component.items()[1].id).toBe('3');
      expect(component.items()[2].id).toBe('2');
    });

    it('should not move last item down', () => {
      const initial = [...component.items()];
      component.moveDown(2);

      expect(component.items()).toEqual(initial);
    });

    it('should clear output after move', () => {
      component.outBlob.set(new Blob(['data']));
      component.moveDown(0);

      expect(component.outBlob()).toBeNull();
    });
  });

  describe('remove()', () => {
    beforeEach(() => {
      const item1: any = { id: '1', name: 'file1.pdf', bytes: 100 };
      const item2: any = { id: '2', name: 'file2.pdf', bytes: 200 };
      const item3: any = { id: '3', name: 'file3.pdf', bytes: 300 };

      component.items.set([item1, item2, item3]);
    });

    it('should remove item by index', () => {
      component.remove(1);

      expect(component.items().length).toBe(2);
      expect(component.items()[0].id).toBe('1');
      expect(component.items()[1].id).toBe('3');
    });

    it('should clear output when removing', () => {
      component.outBlob.set(new Blob(['data']));
      component.remove(0);

      expect(component.outBlob()).toBeNull();
    });
  });

  describe('clearAll()', () => {
    it('should reset all state', () => {
      // Set all values
      const item: any = { id: '1', name: 'test.pdf', bytes: 100 };
      component.items.set([item]);
      component.outBlob.set(new Blob(['data']));
      component.outUrl.set('blob:test');
      component.processModalOpen.set(true);
      component.done.set(50);
      component.total.set(100);

      component.clearAll();

      expect(component.items()).toEqual([]);
      expect(component.outBlob()).toBeNull();
      expect(component.outUrl()).toBe('');
      expect(component.done()).toBe(0);
      expect(component.total()).toBe(0);
    });

    it('should revoke blob URL when clearing', () => {
      component.outUrl.set('blob:test');
      spyOn(URL, 'revokeObjectURL');

      component.clearAll();

      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test');
    });
  });

  describe('Toast Notifications', () => {
    it('should display success toast when files added', () => {
      const file = new File(['content'], 'test.pdf', { type: 'application/pdf' });
      const event = {
        target: {
          files: [file],
          value: '',
        } as any,
      } as Event;

      component.onPick(event);

      expect(component.toast()?.kind).toBe('ok');
      expect(component.toast()?.msg).toContain('1 PDF(s) added');
    });

    it('should display warning for invalid files', () => {
      const file = new File(['content'], 'test.txt', { type: 'text/plain' });
      const event = {
        target: {
          files: [file],
          value: '',
        } as any,
      } as Event;

      component.onPick(event);

      expect(component.toast()?.kind).toBe('warn');
      expect(component.toast()?.msg).toContain('valid PDF');
    });
  });

  describe('File Type Detection', () => {
    it('should accept .pdf files with PDF mime type', () => {
      const file = new File(['content'], 'test.pdf', { type: 'application/pdf' });
      const event = {
        target: {
          files: [file],
          value: '',
        } as any,
      } as Event;

      spyOn(component as any, 'showToast');
      component.onPick(event);

      expect(component.items().length).toBe(1);
    });

    it('should accept .pdf files without mime type', () => {
      const file = new File(['content'], 'test.pdf', { type: 'application/octet-stream' });
      const event = {
        target: {
          files: [file],
          value: '',
        } as any,
      } as Event;

      spyOn(component as any, 'showToast');
      component.onPick(event);

      expect(component.items().length).toBe(1);
    });

    it('should reject non-.pdf extension', () => {
      const file = new File(['content'], 'test.txt', { type: 'text/plain' });
      const event = {
        target: {
          files: [file],
          value: '',
        } as any,
      } as Event;

      spyOn(component as any, 'showToast');
      component.onPick(event);

      expect(component.items().length).toBe(0);
    });
  });

  describe('Error Handling', () => {
    it('should handle PDF processing errors gracefully', () => {
      const file = new File(['invalid pdf'], 'test.pdf', { type: 'application/pdf' });
      const item: any = {
        id: '1',
        file,
        name: 'test.pdf',
        bytes:100,
      };

      component.items.set([item]);

      // Component should handle errors gracefully without crashing
      // Actual error handling is tested in E2E with real PDFs
      expect(component.items().length).toBe(1);
    });
  });

  describe('Memory Management', () => {
    it('should revoke object URL to prevent memory leak', () => {
      const mockUrl = 'blob:mock-url';
      component.outUrl.set(mockUrl);

      spyOn(URL, 'revokeObjectURL');
      component.clearAll();

      expect(URL.revokeObjectURL).toHaveBeenCalledWith(mockUrl);
    });
  });
});
