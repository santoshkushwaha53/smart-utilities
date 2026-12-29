import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Meta, Title } from '@angular/platform-browser';
import { ResultShareComponent, ShareLine } from '../../../../shared/result-share/result-share.component';
import { CtcInput, computeCtc } from './ctc.engine';
import { Slice, Step, VizDonutComponent, VizStepsComponent } from "../../../../shared/viz/viz";

@Component({
  standalone: true,
  selector: 'app-ctc-calculator',
  imports: [FormsModule, VizDonutComponent, VizStepsComponent, ResultShareComponent],
  templateUrl: './ctc.page.html',
  styleUrls: ['./ctc.page.scss'],
})
export class CtcCalculatorPage {
  readonly presets = [600000, 1200000, 1800000, 2400000, 5000000];
  lakhs(v: number) { return `₹${v / 100000}L`; }

  form: CtcInput = {
    ctc: 1200000, basicPct: 50, hraPct: 40, variable: 0, pfOnFullBasic: false, gratuityInCtc: true,
    insurance: 0, npsPct: 0, profTax: 2400, regime: 'new', deductions: 0, other80c: 0,
  };

  constructor() {
    inject(Title).setTitle('CTC Calculator India 2026-27: CTC to In-Hand Salary | SmartUtilitiesAI');
    inject(Meta).updateTag({
      name: 'description',
      content: 'See your full salary breakup from CTC: basic, HRA, PF, gratuity, tax and monthly in-hand for tax year 2026-27, with the new PF ceiling and 50% wage rule.',
    });
  }

  private num(v: unknown) { const x = Number(v); return Number.isFinite(x) && x > 0 ? x : 0; }

  private input(regime = this.form.regime): CtcInput {
    const f = this.form;
    return {
      ...f, regime,
      ctc: this.num(f.ctc), basicPct: this.num(f.basicPct), hraPct: this.num(f.hraPct), variable: this.num(f.variable),
      insurance: this.num(f.insurance), npsPct: this.num(f.npsPct), profTax: this.num(f.profTax),
      deductions: this.num(f.deductions), other80c: this.num(f.other80c),
    };
  }

  get r() { return computeCtc(this.input()); }

  get otherRegime() {
    const regime = this.form.regime === 'new' ? 'old' : 'new';
    const difference = computeCtc(this.input(regime)).tax - this.r.tax;
    return { name: regime, difference };
  }

  get split(): Slice[] {
    const r = this.r;
    return [
      { label: 'In your bank', value: r.yearlyInHand },
      { label: 'Income tax', value: r.tax },
      { label: 'PF, ESI, professional tax', value: r.employeePf + r.employeeEsi + r.profTax + r.employerPf + r.employerEsi },
      { label: 'Gratuity, insurance, NPS', value: r.gratuity + r.insurance + r.nps },
    ];
  }

  get steps(): Step[] {
    const r = this.r;
    return [
      { label: 'CTC', value: r.ctc },
      { label: 'Employer-side costs', value: r.ctc - r.gross - r.variable, minus: true },
      { label: 'Your PF, ESI, professional tax', value: r.employeePf + r.employeeEsi + r.profTax, minus: true },
      { label: 'Income tax', value: r.tax, minus: true },
      { label: 'In your bank a year', value: r.yearlyInHand },
    ].filter((s) => s.value > 0);
  }

  get regimes(): Step[] {
    return (['new', 'old'] as const).map((regime) => ({
      label: regime === 'new' ? 'New regime, in-hand a year' : 'Old regime, in-hand a year',
      value: computeCtc(this.input(regime)).yearlyInHand,
    }));
  }

  money(v: number): string {
    return '₹' + Math.round(v).toLocaleString('en-IN');
  }

  /** the payslip table: a heading, then rows with yearly amounts */
  get table() {
    const r = this.r;
    const rows = (list: [string, number][]) => list.filter(([, v]) => v > 0);
    return [
      { title: 'Paid to you every month', total: ['Gross salary', r.gross] as [string, number], rows: rows([['Basic', r.basic], ['HRA', r.hra], ['Special allowance', r.special]]) },
      { title: 'Taken out of gross', total: null, rows: rows([['Your PF (12%)', r.employeePf], ['Your ESI (0.75%)', r.employeeEsi], ['Professional tax', r.profTax], ['Income tax (TDS)', r.taxOnFixed]]) },
      { title: 'In your CTC but not in your pay', total: null, rows: rows([['Employer PF', r.employerPf], ['Gratuity', r.gratuity], ['Employer ESI', r.employerEsi], ['Insurance', r.insurance], ['Employer NPS', r.nps], ['Bonus / variable', r.variable]]) },
    ];
  }

  get shareLines(): ShareLine[] {
    const r = this.r;
    return [
      { label: 'Monthly in-hand', value: this.money(r.monthlyInHand) },
      { label: 'Gross a month', value: this.money(r.gross / 12) },
      { label: 'Your PF a month', value: this.money(r.employeePf / 12) },
      { label: 'Income tax a year', value: this.money(r.tax) },
      ...(r.variable ? [{ label: 'Bonus after tax', value: this.money(r.bonusAfterTax) }] : []),
      { label: 'In-hand a year', value: this.money(r.yearlyInHand) },
    ];
  }

  get shareDetails(): ShareLine[] {
    return [
      { label: 'CTC', value: this.money(this.r.ctc) },
      { label: 'Basic', value: `${this.form.basicPct}% of CTC` },
      { label: 'Tax regime', value: this.form.regime === 'new' ? 'New, 2026-27' : 'Old, 2026-27' },
    ];
  }
}
