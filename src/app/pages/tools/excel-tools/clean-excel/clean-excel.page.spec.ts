import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterTestingModule } from '@angular/router/testing';
import { CleanExcelPage } from './clean-excel.page';

describe('CleanExcelPage', () => {
  let component: CleanExcelPage;
  let fixture: ComponentFixture<CleanExcelPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommonModule, FormsModule, RouterTestingModule, CleanExcelPage]
    }).compileComponents();

    fixture = TestBed.createComponent(CleanExcelPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the component', () => {
    expect(component).toBeTruthy();
  });

  it('should initialize with empty file state', () => {
    expect(component.fileName()).toBe('');
    expect(component.fileSize()).toBe(0);
    expect(component.showProgressModal()).toBeFalse();
    expect(component.canClean()).toBeFalse();
  });

  it('should keep the progress modal hidden unless conversion starts', () => {
    expect(component.showProgressModal()).toBeFalse();
    component.showProgressModal.set(true);
    expect(component.showProgressModal()).toBeTrue();
  });

  it('should remove duplicate and empty body rows when processing cleaned data', () => {
    component.originalTable.set([
      ['Name', 'Email'],
      ['Alice', 'alice@example.com'],
      ['Alice', 'alice@example.com'],
      ['', '']
    ]);
    component.removeDuplicates.set(true);
    component.removeEmptyRows.set(true);
    component.trimSpaces.set(false);
    component.fixHeaders.set(false);
    component.removeEmptyCols.set(false);
    component.autoFormatTable.set(false);

    component.processCleaned();

    expect(component.cleanedTable().length).toBe(2);
    expect(component.cleanedTable()[1]).toEqual(['Alice', 'alice@example.com']);
  });

  it('should generate a safe output name and strip file extensions', () => {
    expect((component as any).stripExt('report.xlsx')).toBe('report');
    expect((component as any).safeName('unsafe/file:name?*')).toBe('unsafe-file-name--');
    expect((component as any).safeSheetName('MyVeryLongSheetNameThatExceedsThirtyOneCharacters')).toBe('MyVeryLongSheetNameThatExceedsT');
  });

  it('should format headers into title-case and deduplicate empty header values', () => {
    const table = [
      ['first name', ' EMAIL ', '-', ''],
      ['Alice', 'alice@example.com', '1', ''],
    ];
    const formatted = (component as any).fixHeaderRow(table);

    expect(formatted[0]).toEqual(['First Name', 'Email', 'Column 3', 'Column 4']);
    expect(formatted[1]).toEqual(['Alice', 'alice@example.com', '1', '']);
  });

  it('should beautify the table by normalizing row lengths when autoFormatTable is enabled', () => {
    const table = [
      ['Name', 'Email'],
      ['Alice'],
    ];

    const formatted = (component as any).formatTable(table);

    expect(formatted[0].length).toBe(2);
    expect(formatted[1]).toEqual(['Alice', '']);
  });

  it('should show progress and save the file when downloadCleanedFile is called', async () => {
    component.wb.set({} as any);
    component.activeSheet.set('Sheet1');
    component.cleanedTable.set([['Header'], ['Value']]);
    component.outputName.set('cleaned-excel-test');

    spyOn(component as any, 'delay').and.returnValue(Promise.resolve());
    spyOn(component as any, 'saveBlob');

    await component.downloadCleanedFile();

    expect(component.showProgressModal()).toBeFalse();
    expect((component as any).saveBlob).toHaveBeenCalled();
    expect(component.processingProgress()).toBe(100);
  });

  it('should allow downloading error logs when an error occurs', () => {
    component.fileName.set('sample.xlsx');
    component.lastError.set('Parsing failed at row 3.');
    spyOn(component as any, 'saveBlob');

    component.downloadErrorLog();

    expect((component as any).saveBlob).toHaveBeenCalled();
  });
});
