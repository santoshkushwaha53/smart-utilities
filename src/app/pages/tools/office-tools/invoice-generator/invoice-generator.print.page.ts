// FILE: src/app/pages/tools/office-tools/invoice-generator/invoice-generator.print.page.ts

import { CommonModule } from "@angular/common";
import { Component, computed, signal } from "@angular/core";
import { Router, RouterModule } from "@angular/router";

type Currency = "MYR" | "INR" | "USD" | "EUR" | "GBP" | "SGD";
type TaxMode = "exclusive" | "inclusive";

type Party = {
  name: string;
  email: string;
  phone: string;
  address: string;
  taxId: string;
};

type LineItem = {
  id: string;
  code: string;
  desc: string;
  hsn: string;
  qty: number;
  rate: number;
  unit: string;
  discountPct: number;
};

type InvoiceModel = {
  version: number;
  meta: { createdAt: string; updatedAt: string };
  invoice: {
    invoiceNo: string;
    issueDate: string;
    dueDate: string;
    currency: Currency;
    taxMode: TaxMode;
    taxPct: number;
    invoiceDiscountPct: number;
    shipping: number;
    notes: string;
    terms: string;
  };
  seller: Party;
  client: Party;
  items: LineItem[];
  qrDataUrl?: string;
};

type PrintPayload =
  | { kind: "single"; invoice: InvoiceModel; printedAt: string }
  | { kind: "bulk"; invoices: InvoiceModel[]; printedAt: string };

@Component({
  standalone: true,
  selector: "app-invoice-generator-print",
  imports: [CommonModule, RouterModule],
  templateUrl: "./invoice-generator.print.page.html",
  styleUrl: "./invoice-generator.print.page.scss",
})
export class InvoiceGeneratorPrintPage {
  payload = signal<PrintPayload | null>((history.state?.payload as PrintPayload) ?? null);

  isBulk = computed(() => this.payload()?.kind === "bulk");

  single = computed(() => {
    const p = this.payload();
    return p && p.kind === "single" ? p.invoice : null;
  });

  bulkList = computed(() => {
    const p = this.payload();
    return p && p.kind === "bulk" ? p.invoices : [];
  });

  constructor(private router: Router) {
    // Auto-print after layout settles (user can cancel)
    if (this.payload()) {
      setTimeout(() => this.printNow(), 250);
    }
  }

  back() {
    this.router.navigate(["/tools/office-tools/invoice-generator"]);
  }

  printNow() {
    window.print();
  }

  // -------- math helpers ----------
  private round2(n: number) {
    return Math.round((n + Number.EPSILON) * 100) / 100;
  }

  private clampPct(v: any) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(100, n));
  }

  lineGross(it: LineItem) {
    const qty = Math.max(0, Number(it.qty || 0));
    const rate = Math.max(0, Number(it.rate || 0));
    return this.round2(qty * rate);
  }

  lineDiscount(it: LineItem) {
    const pct = this.clampPct(it.discountPct);
    return this.round2((this.lineGross(it) * pct) / 100);
  }

  lineNet(it: LineItem) {
    return this.round2(Math.max(0, this.lineGross(it) - this.lineDiscount(it)));
  }

  calcSubtotal(m: InvoiceModel) {
    return this.round2((m.items || []).reduce((s, it) => s + this.lineNet(it), 0));
  }

  calcInvoiceDiscountAmount(m: InvoiceModel) {
    const pct = this.clampPct(m.invoice.invoiceDiscountPct);
    return this.round2((this.calcSubtotal(m) * pct) / 100);
  }

  calcTaxable(m: InvoiceModel) {
    return this.round2(Math.max(0, this.calcSubtotal(m) - this.calcInvoiceDiscountAmount(m)));
  }

  calcTax(m: InvoiceModel) {
    const pct = this.clampPct(m.invoice.taxPct);
    if (m.invoice.taxMode === "exclusive") {
      return this.round2((this.calcTaxable(m) * pct) / 100);
    }
    return 0; // inclusive treated as included
  }

  calcGrandTotal(m: InvoiceModel) {
    const ship = this.round2(Math.max(0, Number(m.invoice.shipping || 0)));
    if (m.invoice.taxMode === "exclusive") {
      return this.round2(this.calcTaxable(m) + this.calcTax(m) + ship);
    }
    return this.round2(this.calcTaxable(m) + ship);
  }

  formatMoney(m: InvoiceModel, n: number) {
    const c = m.invoice.currency;
    try {
      return new Intl.NumberFormat(undefined, {
        style: "currency",
        currency: c,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(n);
    } catch {
      return `${c} ${Number(n || 0).toFixed(2)}`;
    }
  }
}
