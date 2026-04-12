import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterTestingModule } from '@angular/router/testing';
import * as pdfjsLib from 'pdfjs-dist';
import { CleanBankStatementPage } from './clean-bank-statement.page';

describe('CleanBankStatementPage', () => {
  let component: CleanBankStatementPage;
  let fixture: ComponentFixture<CleanBankStatementPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommonModule, FormsModule, RouterTestingModule, CleanBankStatementPage],
    }).compileComponents();

    fixture = TestBed.createComponent(CleanBankStatementPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the component', () => {
    expect(component).toBeTruthy();
  });

  it('should parse dates in different formats to ISO', () => {
    expect((component as any).normalizeDate('2026-04-10')).toBe('2026-04-10');
    expect((component as any).normalizeDate('10/04/2026')).toBe('2026-04-10');
    expect((component as any).normalizeDate('Apr 10 2026')).toBe('2026-04-10');
  });

  it('should classify narration text into categories', () => {
    expect((component as any).detectCategory('Uber trip to airport')).toBe('Travel');
    expect((component as any).detectCategory('Salary credit via payroll')).toBe('Payroll');
    expect((component as any).detectCategory('Electricity bill payment')).toBe('Utilities');
  });

  it('should remove duplicate cleaned rows', () => {
    const rows = [
      ['2026-04-10', 'Coffee shop', '5.00', 'Debit', 'Dining'],
      ['2026-04-10', 'Coffee shop', '5.00', 'Debit', 'Dining'],
    ];

    const result = (component as any).dropDuplicateRows(rows);
    expect(result.length).toBe(1);
  });

  it('should build a cleaned statement for a sample row', async () => {
    component.originalTable.set([
      ['Date', 'Description', 'Debit', 'Credit'],
      ['10/04/2026', 'Uber ride', '12.50', ''],
      ['2026-04-09', 'Salary deposit', '', '1200.00'],
    ]);

    await component.processStatement();

    const cleaned = component.cleanedTable();
    expect(cleaned[0]).toEqual(['Date', 'Narration', 'Amount', 'Type', 'Category']);
    expect(cleaned[1][0]).toBe('2026-04-10');
    expect(cleaned[1][3]).toBe('Debit');
    expect(cleaned[2][3]).toBe('Credit');
  });

  it('should process PDF-style table rows even when there is no header row', async () => {
    component.originalTable.set([
      ['10/04/2026', 'Uber ride', '12.50', ''],
      ['2026-04-09', 'Salary deposit', '', '1200.00'],
    ]);

    await component.processStatement();

    const cleaned = component.cleanedTable();
    expect(cleaned.length).toBe(3);
    expect(cleaned[1]).toEqual(['2026-04-10', 'Uber ride', '-12.50', 'Debit', 'Travel']);
    expect(cleaned[2]).toEqual(['2026-04-09', 'Salary deposit', '1,200.00', 'Credit', 'Payroll']);
  });

  it('should open the password modal when a PDF requires a password', async () => {
    const mockError = new Error('Password needed');
    (mockError as any).name = 'PasswordException';
    const loadingTask = { promise: Promise.reject(mockError) };
    spyOn(component as any, 'createPdfLoadingTask').and.returnValue(loadingTask);

    const file = new File(['%PDF-1.7'], 'protected.pdf', { type: 'application/pdf' });

    await (component as any).loadPdfFile(file);

    expect(component.pdfNeedsPassword()).toBe(true);
    expect(component.pdfPasswordModalOpen()).toBe(true);
    expect(component.lastError()).toContain('password protected');
  });

  it('should show download progress modal and complete the download flow', async () => {
    spyOn(component as any, 'delay').and.returnValue(Promise.resolve());
    const saveSpy = spyOn(component as any, 'saveBlob');

    component.cleanedTable.set([
      ['Date', 'Narration', 'Amount', 'Type', 'Category'],
      ['2026-04-10', 'Test', '100.00', 'Credit', 'Other'],
    ]);

    await component.downloadCleanedFile();

    expect(component.downloadModalOpen()).toBe(true);
    expect(component.downloadProgress()).toBe(100);
    expect(component.downloadReady()).toBe(true);
    expect(saveSpy).toHaveBeenCalled();
  });
});
