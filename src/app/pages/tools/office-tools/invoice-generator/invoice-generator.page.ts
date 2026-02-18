// =========================================================
// FILE: src/app/pages/tools/office-tools/invoice-generator/invoice-generator.page.ts
// (FULL REPLACE)
// =========================================================

import { CommonModule } from "@angular/common";
import { Component, computed, effect, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Router, RouterModule } from "@angular/router";

import * as XLSX from "xlsx";
import * as QRCode from "qrcode";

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
  version: 2;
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

type ImportMode = "csv" | "excel";
type Mode = "single" | "bulk";

type PrintPayload =
  | { kind: "single"; invoice: InvoiceModel; printedAt: string }
  | { kind: "bulk"; invoices: InvoiceModel[]; printedAt: string };

const STORAGE_KEY = "suai_invoice_generator_v2_ui_clean";
const REMEMBER_HANDLE_DB = "suai_invoice_bulk_handle_db";
const REMEMBER_HANDLE_STORE = "handles";
const REMEMBER_HANDLE_KEY = "bulkFileHandle";

// Profiles in IndexedDB
const PROFILE_DB = "suai_invoice_profiles_db";
const PROFILE_STORE = "profiles";
const SELLER_LAST_KEY = "seller:last";
const CLIENT_LAST_KEY = "client:last";

function uid() {
  return Math.random().toString(16).slice(2) + "-" + Date.now().toString(16);
}
function todayISO() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}
function asNum(v: any, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}
function asStr(v: any) {
  return (v ?? "").toString().trim();
}
function clampPct(v: any) {
  const n = asNum(v, 0);
  return Math.max(0, Math.min(100, n));
}
function pickVal(obj: Record<string, any>, ...keys: string[]) {
  for (const k of keys) {
    if (obj && Object.prototype.hasOwnProperty.call(obj, k)) return obj[k];
  }
  return undefined;
}

@Component({
  standalone: true,
  selector: "app-invoice-generator-page",
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./invoice-generator.page.html",
  styleUrl: "./invoice-generator.page.scss",
})
export class InvoiceGeneratorPage {
  constructor(private router: Router) {
    this.restore();
    void this.restoreLastProfilesToForm();
    void this.ensureQrForEditor();
  }

  privacyLine = "Privacy-first: runs locally in your browser — no uploads.";
  adsenseSafeNote = "No data is sent to a server. Your invoice stays on your device.";

  lastError = signal<string>("");
  isDragging = signal<boolean>(false);

  // (kept for backward compatibility; UI no longer needs global edit mode)
  itemsEditMode = signal<boolean>(false);

  // Bulk selection
  selectedForPrint = signal<Record<string, boolean>>({});

  mode = signal<Mode>("single");
  importMode = signal<ImportMode>("excel");
  fileName = signal<string>("");
  fileSize = signal<number>(0);

  // Bulk helpers
  helpOpen = signal<boolean>(false);

  maxInvoices = 50;
  invoices = signal<InvoiceModel[]>([]);
  activeIndex = signal<number>(0);

  model = signal<InvoiceModel>(this.defaultModel());

  hasBulk = computed(() => this.invoices().length > 0);
  prettySize = computed(() => this.formatBytes(this.fileSize()));
  items = computed(() => this.model().items);

  // Totals
  subtotal = computed(() => this.items().reduce((sum, it) => sum + this.lineNet(it), 0));

  invoiceDiscountAmount = computed(() => {
    const pct = clampPct(this.model().invoice.invoiceDiscountPct);
    return this.round2((this.subtotal() * pct) / 100);
  });

  taxableBase = computed(() => this.round2(Math.max(0, this.subtotal() - this.invoiceDiscountAmount())));

  taxAmount = computed(() => {
    const inv = this.model().invoice;
    const pct = clampPct(inv.taxPct);

    if (inv.taxMode === "exclusive") return this.round2((this.taxableBase() * pct) / 100);

    const denom = 1 + pct / 100;
    if (denom <= 0) return 0;
    const tax = this.taxableBase() - this.taxableBase() / denom;
    return this.round2(Math.max(0, tax));
  });

  totalBeforeShipping = computed(() => {
    const inv = this.model().invoice;
    return inv.taxMode === "exclusive"
      ? this.round2(this.taxableBase() + this.taxAmount())
      : this.round2(this.taxableBase());
  });

  grandTotal = computed(() => {
    const ship = this.round2(Math.max(0, asNum(this.model().invoice.shipping, 0)));
    return this.round2(this.totalBeforeShipping() + ship);
  });

  // QR
  qrEnabled = signal<boolean>(true);
  qrSize = signal<number>(120);

  private _autosave = effect(() => {
    const payload = {
      version: 2,
      mode: this.mode(),
      fileName: this.fileName(),
      fileSize: this.fileSize(),
      importMode: this.importMode(),
      qr: { enabled: this.qrEnabled(), size: this.qrSize() },
      invoices: this.invoices(),
      activeIndex: this.activeIndex(),
      model: this.model(),
      selectedForPrint: this.selectedForPrint(),
      // keep stored key for older sessions
      itemsEditMode: this.itemsEditMode(),
      updatedAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  });

  onPrintCheckChange(invoiceNo: string, ev: Event) {
    const checked = (ev.target as HTMLInputElement)?.checked ?? false;
    this.toggleSelect(invoiceNo, checked);
  }

  // --- inline row editing (per-item, no global edit toggle) ---
  editingItemId = signal<string | null>(null);
  itemDraft = signal<Partial<LineItem> | null>(null);

  startEditItem(it: LineItem) {
    this.lastError.set("");
    this.editingItemId.set(it.id);
    this.itemDraft.set({
      desc: it.desc,
      qty: it.qty,
      unit: it.unit,
      rate: it.rate,
      code: it.code,
      hsn: it.hsn,
      discountPct: it.discountPct,
    });
  }

  cancelEditItem() {
    this.editingItemId.set(null);
    this.itemDraft.set(null);
  }

  applyEditItem(id: string) {
    const draft = this.itemDraft();
    if (!draft) return;

    const patch: Partial<LineItem> = {
      ...draft,
      qty: Math.max(0, Number(draft.qty ?? 0)),
      rate: Math.max(0, Number(draft.rate ?? 0)),
      discountPct: clampPct(draft.discountPct ?? 0),
      unit: asStr(draft.unit ?? ""),
      desc: asStr(draft.desc ?? ""),
      code: asStr(draft.code ?? ""),
      hsn: asStr(draft.hsn ?? ""),
    };

    this.updateItem(id, patch);
    this.cancelEditItem();
  }

  draftVal<K extends keyof LineItem>(key: K, fallback: any) {
    const d = this.itemDraft();
    return d && (d as any)[key] !== undefined ? (d as any)[key] : fallback;
  }

  setDraft<K extends keyof LineItem>(key: K, val: any) {
    const d = this.itemDraft() || {};
    this.itemDraft.set({ ...d, [key]: val });
  }

  // -----------------------------
  // Restore
  // -----------------------------
  private restore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;

      const parsed = JSON.parse(raw);
      if (parsed?.version !== 2) return;

      const invs: InvoiceModel[] = Array.isArray(parsed.invoices) ? parsed.invoices : [];
      this.invoices.set(invs);
      this.activeIndex.set(Math.max(0, Math.min(asNum(parsed.activeIndex, 0), Math.max(0, invs.length - 1))));

      if (invs.length) {
        this.mode.set("bulk");
        const active = invs[this.activeIndex()] || invs[0];
        this.model.set(active || this.defaultModel());
      } else if (parsed.model?.invoice) {
        this.mode.set("single");
        this.model.set(parsed.model as InvoiceModel);
      } else {
        this.mode.set("single");
        this.model.set(this.defaultModel());
      }

      this.fileName.set(parsed.fileName || "");
      this.fileSize.set(asNum(parsed.fileSize, 0));
      this.importMode.set(parsed.importMode === "csv" ? "csv" : "excel");
      this.qrEnabled.set(!!parsed.qr?.enabled);
      this.qrSize.set(asNum(parsed.qr?.size, 120));

      this.selectedForPrint.set(parsed.selectedForPrint || {});
      // keep but UI won’t depend on it
      this.itemsEditMode.set(!!parsed.itemsEditMode);
    } catch {
      // ignore
    }
  }

  // -----------------------------
  // Mode switching
  // -----------------------------
  setMode(m: Mode) {
    this.mode.set(m);
    this.lastError.set("");
    // always cancel row edit when switching mode
    this.cancelEditItem();
  }

  // -----------------------------
  // Bulk selection
  // -----------------------------
  selectAll(on: boolean) {
    const next: Record<string, boolean> = {};
    (this.invoices() || []).forEach((inv) => {
      const no = inv?.invoice?.invoiceNo;
      if (no) next[no] = on;
    });
    this.selectedForPrint.set(next);
  }

  toggleSelect(invoiceNo: string, on: boolean) {
    const next = { ...(this.selectedForPrint() || {}) };
    next[invoiceNo] = on;
    this.selectedForPrint.set(next);
  }

  // -----------------------------
  // Print
  // -----------------------------
  goPrint() {
    this.lastError.set("");

    if (this.mode() === "bulk" && this.hasBulk()) {
      const picked = (this.invoices() || []).filter((inv) => !!this.selectedForPrint()[inv.invoice.invoiceNo]);
      if (!picked.length) {
        this.lastError.set("Please select at least 1 invoice to print.");
        return;
      }

      const payload: PrintPayload = { kind: "bulk", invoices: picked, printedAt: new Date().toISOString() };
      this.router.navigate(["/tools/office-tools/invoice-generator/print"], { state: { payload } });
      return;
    }

    const payload: PrintPayload = { kind: "single", invoice: this.model(), printedAt: new Date().toISOString() };
    this.router.navigate(["/tools/office-tools/invoice-generator/print"], { state: { payload } });
  }

  // -----------------------------
  // Bulk: template downloads
  // -----------------------------
  downloadBulkTemplate(kind: "csv" | "xlsx") {
    this.lastError.set("");
    try {
      const rows = this.bulkTemplateRows();

      if (kind === "csv") {
        const csv = this.rowsToCsv(rows);
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
        this.saveBlob(blob, "bulk-invoice-template.csv");
        return;
      }

      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Template");
      const out = XLSX.write(wb, { type: "array", bookType: "xlsx" });
      const blob = new Blob([out], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      this.saveBlob(blob, "bulk-invoice-template.xlsx");
    } catch {
      this.lastError.set("Template download failed.");
    }
  }

  private bulkTemplateRows(): Record<string, any>[] {
    return [
      {
        invoiceNo: "INV-2026-1001",
        issueDate: todayISO(),
        dueDate: todayISO(),
        currency: "MYR",
        taxMode: "exclusive",
        taxPct: 6,
        invoiceDiscountPct: 0,
        shipping: 0,
        notes: "Thank you for your business!",
        terms: "Payment due by due date.",
        sellerName: "Demo Seller",
        sellerEmail: "seller@example.com",
        sellerPhone: "+60 12 345 6789",
        sellerAddress: "No 10, Jalan Demo\nKuala Lumpur\n50000",
        sellerTaxId: "MY-GST-12345",
        clientName: "Demo Client A",
        clientEmail: "clientA@example.com",
        clientPhone: "+60 11 222 3333",
        clientAddress: "Client Street 1\nPetaling Jaya\n46000",
        clientTaxId: "",
        itemCode: "P-001",
        itemDesc: "Website design service",
        itemHSN: "",
        itemUnit: "pcs",
        qty: 1,
        rate: 1200,
        itemDiscountPct: 0,
      },
      {
        invoiceNo: "INV-2026-1001",
        issueDate: todayISO(),
        dueDate: todayISO(),
        currency: "MYR",
        taxMode: "exclusive",
        taxPct: 6,
        invoiceDiscountPct: 0,
        shipping: 0,
        notes: "Thank you for your business!",
        terms: "Payment due by due date.",
        sellerName: "Demo Seller",
        sellerEmail: "seller@example.com",
        sellerPhone: "+60 12 345 6789",
        sellerAddress: "No 10, Jalan Demo\nKuala Lumpur\n50000",
        sellerTaxId: "MY-GST-12345",
        clientName: "Demo Client A",
        clientEmail: "clientA@example.com",
        clientPhone: "+60 11 222 3333",
        clientAddress: "Client Street 1\nPetaling Jaya\n46000",
        clientTaxId: "",
        itemCode: "P-002",
        itemDesc: "Hosting (1 year)",
        itemHSN: "",
        itemUnit: "year",
        qty: 1,
        rate: 300,
        itemDiscountPct: 0,
      },
    ];
  }

  private rowsToCsv(rows: Record<string, any>[]) {
    const headers = Object.keys(rows[0] || {});
    const esc = (v: any) => {
      const s = (v ?? "").toString();
      if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
      return s;
    };
    const lines = [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))];
    return lines.join("\n");
  }

  // -----------------------------
  // Bulk: drag/drop + file pick
  // -----------------------------
  onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(false);
    const f = ev.dataTransfer?.files?.[0];
    if (!f) return;
    void this.loadBulkFile(f);
  }
  onDragOver(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(true);
  }
  onDragLeave(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(false);
  }
  onPickBulkFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    void this.loadBulkFile(f);
    input.value = "";
  }

  async loadBulkFile(file: File) {
    this.lastError.set("");

    const lower = file.name.toLowerCase();
    const isCsv = lower.endsWith(".csv") || (file.type || "").includes("csv");
    const isXlsx =
      lower.endsWith(".xlsx") || lower.endsWith(".xls") || lower.endsWith(".xlsm") || lower.endsWith(".xlsb");

    if (!isCsv && !isXlsx) {
      this.lastError.set("Upload a CSV or Excel file (.csv, .xlsx/.xls).");
      return;
    }

    this.fileName.set(file.name);
    this.fileSize.set(file.size);
    this.importMode.set(isCsv ? "csv" : "excel");

    try {
      const rows = isCsv ? await this.readCsvAsRows(file) : await this.readExcelAsRows(file);
      const invs = this.rowsToInvoices(rows).slice(0, this.maxInvoices);

      if (!invs.length) {
        this.lastError.set("No invoices found. Please check your file columns / data.");
        return;
      }

      // default select all
      const sel: Record<string, boolean> = {};
      invs.forEach((inv) => {
        const no = inv?.invoice?.invoiceNo;
        if (no) sel[no] = true;
      });
      this.selectedForPrint.set(sel);

      this.invoices.set(invs);
      this.activeIndex.set(0);
      this.mode.set("bulk");
      this.model.set(invs[0]);

      this.cancelEditItem();
      await this.ensureQrForEditor();
    } catch {
      this.lastError.set("Import failed. Please check file format and try again.");
    }
  }

  // -----------------------------
  // Bulk remembered file (File System Access API)
  // -----------------------------
  async pickBulkFileViaPicker() {
    this.lastError.set("");
    const anyWin = window as any;
    if (!anyWin?.showOpenFilePicker) {
      this.lastError.set("Your browser doesn’t support remembering files. Please use the normal file picker.");
      return;
    }
    try {
      const [handle] = await anyWin.showOpenFilePicker({
        multiple: false,
        types: [
          {
            description: "CSV / Excel",
            accept: {
              "text/csv": [".csv"],
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
              "application/vnd.ms-excel": [".xls"],
            },
          },
        ],
      });
      if (!handle) return;

      await this.idbSet(REMEMBER_HANDLE_KEY, handle);
      const file = await handle.getFile();
      await this.loadBulkFile(file);
    } catch {
      // cancelled
    }
  }

  canLoadRememberedFile() {
    const anyWin = window as any;
    return !!anyWin?.showOpenFilePicker;
  }

  async loadRememberedBulkFile() {
    this.lastError.set("");
    try {
      const handle = await this.idbGet(REMEMBER_HANDLE_KEY);
      if (!handle) {
        this.lastError.set("No remembered file found. Use “Pick file” first.");
        return;
      }

      const perm = await handle.queryPermission?.({ mode: "read" });
      if (perm !== "granted") {
        const req = await handle.requestPermission?.({ mode: "read" });
        if (req !== "granted") {
          this.lastError.set("Permission not granted. Please pick the file again.");
          return;
        }
      }
      const file = await handle.getFile();
      await this.loadBulkFile(file);
    } catch {
      this.lastError.set("Unable to load remembered file. Please pick again.");
    }
  }

  private idbOpen(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(REMEMBER_HANDLE_DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(REMEMBER_HANDLE_STORE)) db.createObjectStore(REMEMBER_HANDLE_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  private async idbSet(key: string, val: any) {
    const db = await this.idbOpen();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(REMEMBER_HANDLE_STORE, "readwrite");
      tx.objectStore(REMEMBER_HANDLE_STORE).put(val, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }
  private async idbGet(key: string) {
    const db = await this.idbOpen();
    const value = await new Promise<any>((resolve, reject) => {
      const tx = db.transaction(REMEMBER_HANDLE_STORE, "readonly");
      const req = tx.objectStore(REMEMBER_HANDLE_STORE).get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return value;
  }

  // -----------------------------
  // Bulk list actions
  // -----------------------------
  setActive(i: number) {
    const max = this.invoices().length - 1;
    const idx = Math.max(0, Math.min(i, max));
    this.activeIndex.set(idx);
    const inv = this.invoices()[idx];
    if (inv) {
      this.model.set(inv);
      this.cancelEditItem();
      void this.ensureQrForEditor();
    }
  }

  clearBulkButKeepSingle() {
    this.invoices.set([]);
    this.activeIndex.set(0);
    this.fileName.set("");
    this.fileSize.set(0);
    this.mode.set("single");
    this.selectedForPrint.set({});
    this.model.set(this.defaultModel());
    this.cancelEditItem();
    void this.ensureQrForEditor();
  }

  private syncEditorToBulk() {
    if (!this.hasBulk() || this.mode() !== "bulk") return;
    const idx = this.activeIndex();
    const list = [...this.invoices()];
    if (!list[idx]) return;
    list[idx] = this.model();
    this.invoices.set(list);
  }

  // -----------------------------
  // Editor mutations
  // -----------------------------
  setInvoice<K extends keyof InvoiceModel["invoice"]>(key: K, val: InvoiceModel["invoice"][K]) {
    const m = this.model();
    this.model.set({ ...m, invoice: { ...m.invoice, [key]: val } });
    this.syncEditorToBulk();
    void this.ensureQrForEditor();
  }
  setSeller<K extends keyof Party>(key: K, val: Party[K]) {
    const m = this.model();
    this.model.set({ ...m, seller: { ...m.seller, [key]: val } });
    this.syncEditorToBulk();
    void this.ensureQrForEditor();
  }
  setClient<K extends keyof Party>(key: K, val: Party[K]) {
    const m = this.model();
    this.model.set({ ...m, client: { ...m.client, [key]: val } });
    this.syncEditorToBulk();
    void this.ensureQrForEditor();
  }

  addItem() {
    const m = this.model();
    const next = [...m.items, this.defaultItem()];
    this.model.set({ ...m, items: next });
    this.syncEditorToBulk();

    // auto-open edit on newly added item (premium UX)
    const added = next[next.length - 1];
    if (added) this.startEditItem(added);

    void this.ensureQrForEditor();
  }
  removeItem(id: string) {
    const m = this.model();
    const next = m.items.filter((x) => x.id !== id);
    this.model.set({ ...m, items: next.length ? next : [this.defaultItem()] });
    this.syncEditorToBulk();

    if (this.editingItemId() === id) this.cancelEditItem();

    void this.ensureQrForEditor();
  }
  updateItem(id: string, patch: Partial<LineItem>) {
    const m = this.model();
    const next = m.items.map((it) => (it.id === id ? { ...it, ...patch } : it));
    this.model.set({ ...m, items: next });
    this.syncEditorToBulk();
    void this.ensureQrForEditor();
  }
  duplicateItem(id: string) {
    const m = this.model();
    const found = m.items.find((x) => x.id === id);
    if (!found) return;
    const copy: LineItem = { ...found, id: uid() };
    this.model.set({ ...m, items: [...m.items, copy] });
    this.syncEditorToBulk();
    void this.ensureQrForEditor();
  }

  resetAll() {
    this.lastError.set("");
    this.cancelEditItem();

    if (this.hasBulk() && this.mode() === "bulk") {
      const idx = this.activeIndex();
      const list = [...this.invoices()];
      if (!list[idx]) return;
      const keepNo = list[idx].invoice.invoiceNo;

      const fresh = this.defaultModel();
      fresh.invoice.invoiceNo = keepNo || fresh.invoice.invoiceNo;

      list[idx] = fresh;
      this.invoices.set(list);
      this.model.set(fresh);
      void this.ensureQrForEditor();
      return;
    }

    this.mode.set("single");
    this.invoices.set([]);
    this.selectedForPrint.set({});
    this.model.set(this.defaultModel());
    void this.ensureQrForEditor();
  }

  // -----------------------------
  // Money + calculations
  // -----------------------------
  lineGross(it: LineItem) {
    const qty = Math.max(0, asNum(it.qty, 0));
    const rate = Math.max(0, asNum(it.rate, 0));
    return this.round2(qty * rate);
  }
  lineDiscount(it: LineItem) {
    const pct = clampPct(it.discountPct);
    return this.round2((this.lineGross(it) * pct) / 100);
  }
  lineNet(it: LineItem) {
    return this.round2(Math.max(0, this.lineGross(it) - this.lineDiscount(it)));
  }

  calcGrandTotalFrom(m: InvoiceModel) {
    const items = m.items || [];
    const subtotal = items.reduce((sum, it) => {
      const qty = Math.max(0, Number(it.qty || 0));
      const rate = Math.max(0, Number(it.rate || 0));
      const gross = qty * rate;
      const disc = (gross * Math.max(0, Math.min(100, Number(it.discountPct || 0)))) / 100;
      return sum + Math.max(0, gross - disc);
    }, 0);

    const invDisc = (subtotal * Math.max(0, Math.min(100, Number(m.invoice.invoiceDiscountPct || 0)))) / 100;
    const taxable = Math.max(0, subtotal - invDisc);

    const pct = Math.max(0, Math.min(100, Number(m.invoice.taxPct || 0)));
    if (m.invoice.taxMode === "exclusive") {
      const tax = (taxable * pct) / 100;
      return this.round2(taxable + tax + Math.max(0, Number(m.invoice.shipping || 0)));
    }
    return this.round2(taxable + Math.max(0, Number(m.invoice.shipping || 0)));
  }

  private round2(n: number) {
    return Math.round((n + Number.EPSILON) * 100) / 100;
  }

  formatMoney(n: number) {
    const c = this.model().invoice.currency;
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

  // -----------------------------
  // QR
  // -----------------------------
  async ensureQrForEditor() {
    if (!this.qrEnabled()) return;
    const m = { ...this.model() };
    m.qrDataUrl = await this.buildQr(m);
    this.model.set(m);
    this.syncEditorToBulk();
  }

  private async buildQr(m: InvoiceModel) {
    const payload = {
      invoiceNo: m.invoice.invoiceNo,
      issueDate: m.invoice.issueDate,
      dueDate: m.invoice.dueDate,
      seller: m.seller?.name,
      client: m.client?.name,
      total: this.calcGrandTotalFrom(m),
      currency: m.invoice.currency,
    };
    const text = JSON.stringify(payload);
    const size = Math.max(80, Math.min(240, asNum(this.qrSize(), 120)));
    return await QRCode.toDataURL(text, { errorCorrectionLevel: "M", margin: 1, width: size });
  }

  // -----------------------------
  // Export/Import JSON
  // -----------------------------
  downloadJson() {
    this.lastError.set("");
    try {
      const payload = this.hasBulk()
        ? { kind: "bulkInvoices", version: 1, invoices: this.invoices(), exportedAt: new Date().toISOString() }
        : this.model();

      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
      const name = this.hasBulk()
        ? `bulk-invoices-${new Date().getFullYear()}`
        : `invoice-${this.model().invoice.invoiceNo || "export"}`;
      this.saveBlob(blob, `${this.safeName(name)}.json`);
    } catch {
      this.lastError.set("Export failed. Try again.");
    }
  }

  onImportJsonFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    void this.importJsonFile(f);
    input.value = "";
  }

  async importJsonFile(file: File) {
    this.lastError.set("");
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);

      if (parsed?.kind === "bulkInvoices" && Array.isArray(parsed?.invoices)) {
        const invs: InvoiceModel[] = parsed.invoices.slice(0, this.maxInvoices);
        if (!invs.length) {
          this.lastError.set("This bulk file has no invoices.");
          return;
        }
        this.invoices.set(invs);
        this.activeIndex.set(0);
        this.mode.set("bulk");
        this.model.set(invs[0]);

        const sel: Record<string, boolean> = {};
        invs.forEach((inv) => {
          const no = inv?.invoice?.invoiceNo;
          if (no) sel[no] = true;
        });
        this.selectedForPrint.set(sel);

        this.cancelEditItem();
        await this.ensureQrForEditor();
        return;
      }

      if (!parsed || parsed.version !== 2 || !parsed.invoice) {
        this.lastError.set("Invalid invoice JSON format.");
        return;
      }

      this.invoices.set([]);
      this.mode.set("single");
      this.selectedForPrint.set({});
      this.model.set(parsed as InvoiceModel);
      this.cancelEditItem();
      await this.ensureQrForEditor();
    } catch {
      this.lastError.set("Import failed. Please select a valid invoice JSON file.");
    }
  }

  // -----------------------------
  // Seller/Customer templates + IndexedDB profiles
  // -----------------------------
  downloadPartyTemplate(kind: "seller" | "client") {
    const file = kind === "seller" ? "seller-template.csv" : "customer-template.csv";
    const csv =
      "name,email,phone,address,taxId\n" +
      (kind === "seller"
        ? "My Business,seller@example.com,+60 12 345 6789,\"Line 1\\nCity\\nPostcode\",MY-GST-123\n"
        : "Customer Name,customer@example.com,+60 11 222 3333,\"Line 1\\nCity\\nPostcode\",\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    this.saveBlob(blob, file);
  }

  onImportPartyFile(ev: Event, kind: "seller" | "client") {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    void this.importPartyFile(f, kind);
    input.value = "";
  }

  async importPartyFile(file: File, kind: "seller" | "client") {
    this.lastError.set("");
    try {
      const lower = file.name.toLowerCase();
      const isCsv = lower.endsWith(".csv") || (file.type || "").includes("csv");
      const rows = isCsv ? await this.readCsvAsRows(file) : await this.readExcelAsRows(file);
      if (!rows.length) {
        this.lastError.set("Template file is empty.");
        return;
      }

      const r = rows[0] as Record<string, any>;

      const party: Party = {
        name: asStr(pickVal(r, "name", "Name", "businessName", "customerName")),
        email: asStr(pickVal(r, "email", "Email")),
        phone: asStr(pickVal(r, "phone", "Phone")),
        address: asStr(pickVal(r, "address", "Address")),
        taxId: asStr(pickVal(r, "taxId", "TaxId", "gst", "vat")),
      };

      if (!party.name && !party.address) {
        this.lastError.set("Template missing required values (name/address).");
        return;
      }

      if (kind === "seller") {
        this.setSeller("name", party.name);
        this.setSeller("email", party.email);
        this.setSeller("phone", party.phone);
        this.setSeller("address", party.address);
        this.setSeller("taxId", party.taxId);
        await this.profileSet(SELLER_LAST_KEY, party);
      } else {
        this.setClient("name", party.name);
        this.setClient("email", party.email);
        this.setClient("phone", party.phone);
        this.setClient("address", party.address);
        this.setClient("taxId", party.taxId);
        await this.profileSet(CLIENT_LAST_KEY, party);
      }

      this.lastError.set("");
    } catch {
      this.lastError.set("Unable to import template. Try CSV/Excel with columns name,email,phone,address,taxId.");
    }
  }

  async savePartyToIdb(kind: "seller" | "client") {
    this.lastError.set("");
    try {
      const party = kind === "seller" ? this.model().seller : this.model().client;

      if (!asStr(party.name) || !asStr(party.address)) {
        this.lastError.set("Name and Address are required to save.");
        return;
      }

      await this.profileSet(kind === "seller" ? SELLER_LAST_KEY : CLIENT_LAST_KEY, { ...party });
    } catch {
      this.lastError.set("Unable to save locally.");
    }
  }

  async clearSavedParty(kind: "seller" | "client") {
    this.lastError.set("");
    try {
      await this.profileDel(kind === "seller" ? SELLER_LAST_KEY : CLIENT_LAST_KEY);
    } catch {
      // ignore
    }
  }

  private async restoreLastProfilesToForm() {
    try {
      const seller = (await this.profileGet(SELLER_LAST_KEY)) as Party | null;
      const client = (await this.profileGet(CLIENT_LAST_KEY)) as Party | null;

      const m = this.model();

      if (seller && (!asStr(m.seller.name) || m.seller.name === "Your Business Name")) {
        this.model.set({ ...this.model(), seller: { ...m.seller, ...seller } });
      }
      if (client && (!asStr(m.client.name) || m.client.name === "Client Name")) {
        this.model.set({ ...this.model(), client: { ...m.client, ...client } });
      }

      this.syncEditorToBulk();
    } catch {
      // ignore
    }
  }

  private profileOpen(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(PROFILE_DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(PROFILE_STORE)) db.createObjectStore(PROFILE_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  private async profileSet(key: string, val: any) {
    const db = await this.profileOpen();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PROFILE_STORE, "readwrite");
      tx.objectStore(PROFILE_STORE).put(val, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }

  private async profileGet(key: string) {
    const db = await this.profileOpen();
    const value = await new Promise<any>((resolve, reject) => {
      const tx = db.transaction(PROFILE_STORE, "readonly");
      const req = tx.objectStore(PROFILE_STORE).get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return value;
  }

  private async profileDel(key: string) {
    const db = await this.profileOpen();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PROFILE_STORE, "readwrite");
      tx.objectStore(PROFILE_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }

  // -----------------------------
  // Bulk import helpers
  // -----------------------------
  private async readExcelAsRows(file: File): Promise<Record<string, any>[]> {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array" });
    const firstSheet = wb.SheetNames[0];
    const ws = wb.Sheets[firstSheet];
    return XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: "" }) || [];
  }

  private async readCsvAsRows(file: File): Promise<Record<string, any>[]> {
    const text = await file.text();
    const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const lines = normalized.split("\n").filter((l) => l.trim().length > 0);
    if (lines.length < 2) return [];

    const sep = this.detectDelimiter(lines[0]);
    const parsed = this.parseCsv(normalized, sep);
    const header = parsed[0].map((h) => asStr(h));
    const data = parsed.slice(1);

    return data
      .filter((r) => r.some((c) => asStr(c).length > 0))
      .map((r) => {
        const obj: Record<string, any> = {};
        header.forEach((k, i) => (obj[k] = r[i] ?? ""));
        return obj;
      });
  }

  private rowsToInvoices(rows: Record<string, any>[]): InvoiceModel[] {
    const key = (obj: Record<string, any>, ...names: string[]) => {
      for (const n of names) if (Object.prototype.hasOwnProperty.call(obj, n)) return obj[n];
      return "";
    };

    const groups = new Map<string, Record<string, any>[]>();
    for (const r of rows) {
      const invNo = asStr(key(r, "invoiceNo", "InvoiceNo", "invoice_no", "Invoice #", "Invoice"));
      if (!invNo) continue;
      if (!groups.has(invNo)) groups.set(invNo, []);
      groups.get(invNo)!.push(r);
    }

    const out: InvoiceModel[] = [];

    for (const [invoiceNo, list] of groups.entries()) {
      if (out.length >= this.maxInvoices) break;

      const head = list[0];
      const base = this.defaultModel();

      base.invoice.invoiceNo = invoiceNo;
      base.invoice.issueDate = asStr(key(head, "issueDate", "IssueDate", "issue_date")) || todayISO();
      base.invoice.dueDate = asStr(key(head, "dueDate", "DueDate", "due_date")) || todayISO();

      const c = asStr(key(head, "currency", "Currency")).toUpperCase();
      base.invoice.currency = (c as Currency) || base.invoice.currency;

      const tm = asStr(key(head, "taxMode", "TaxMode")).toLowerCase();
      base.invoice.taxMode = (tm as TaxMode) || base.invoice.taxMode;

      base.invoice.taxPct = clampPct(key(head, "taxPct", "Taxpct", "TaxPct", "GST%", "VAT%")) || base.invoice.taxPct;
      base.invoice.invoiceDiscountPct = clampPct(key(head, "invoiceDiscountPct", "InvoiceDiscountPct"));
      base.invoice.shipping = Math.max(0, asNum(key(head, "shipping", "Shipping"), 0));
      base.invoice.notes = asStr(key(head, "notes", "Notes")) || base.invoice.notes;
      base.invoice.terms = asStr(key(head, "terms", "Terms")) || base.invoice.terms;

      base.seller = {
        name: asStr(key(head, "sellerName", "SellerName")) || base.seller.name,
        email: asStr(key(head, "sellerEmail", "SellerEmail")) || "",
        phone: asStr(key(head, "sellerPhone", "SellerPhone")) || "",
        address: asStr(key(head, "sellerAddress", "SellerAddress")) || base.seller.address,
        taxId: asStr(key(head, "sellerTaxId", "SellerTaxId", "sellerGST", "sellerVAT")) || "",
      };

      base.client = {
        name: asStr(key(head, "clientName", "ClientName")) || base.client.name,
        email: asStr(key(head, "clientEmail", "ClientEmail")) || "",
        phone: asStr(key(head, "clientPhone", "ClientPhone")) || "",
        address: asStr(key(head, "clientAddress", "ClientAddress")) || base.client.address,
        taxId: asStr(key(head, "clientTaxId", "ClientTaxId", "clientGST", "clientVAT")) || "",
      };

      const items: LineItem[] = list
        .map((r) => {
          const desc = asStr(key(r, "itemDesc", "ItemDesc", "description", "Desc"));
          const qty = Math.max(0, asNum(key(r, "qty", "Qty", "quantity"), 1));
          const rate = Math.max(0, asNum(key(r, "rate", "Rate", "price"), 0));
          if (!desc && qty === 0 && rate === 0) return null;

          return {
            id: uid(),
            code: asStr(key(r, "itemCode", "ItemCode", "code", "productCode")) || "",
            desc: desc || "Item",
            hsn: asStr(key(r, "itemHSN", "ItemHSN", "hsn", "sku")),
            qty,
            rate,
            unit: asStr(key(r, "itemUnit", "ItemUnit", "unit")) || "pcs",
            discountPct: clampPct(key(r, "itemDiscountPct", "ItemDiscountPct", "discountPct", "Disc%")),
          } as LineItem;
        })
        .filter(Boolean) as LineItem[];

      base.items = items.length ? items : [this.defaultItem()];
      out.push(base);
    }

    return out;
  }

  private detectDelimiter(headerLine: string) {
    const candidates = [",", ";", "\t", "|"];
    let best = ",";
    let bestScore = -1;
    for (const sep of candidates) {
      const n = this.smartSplit(headerLine, sep).length;
      const score = n > 1 ? n : 0;
      if (score > bestScore) {
        bestScore = score;
        best = sep;
      }
    }
    return best;
  }

  private smartSplit(line: string, sep: string): string[] {
    const parts: string[] = [];
    let cur = "";
    let q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') q = !q;
      if (!q && ch === sep) {
        parts.push(cur);
        cur = "";
      } else {
        cur += ch;
      }
    }
    parts.push(cur);
    return parts;
  }

  private parseCsv(raw: string, sep: string): string[][] {
    const out: string[][] = [];
    let row: string[] = [];
    let cell = "";
    let inQuotes = false;

    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i];

      if (inQuotes) {
        if (ch === '"') {
          const next = raw[i + 1];
          if (next === '"') {
            cell += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          cell += ch;
        }
        continue;
      }

      if (ch === '"') {
        inQuotes = true;
        continue;
      }

      if (ch === sep) {
        row.push(cell.trim());
        cell = "";
        continue;
      }

      if (ch === "\n") {
        row.push(cell.trim());
        out.push(row);
        row = [];
        cell = "";
        continue;
      }

      cell += ch;
    }

    row.push(cell.trim());
    out.push(row);

    const max = out.reduce((m, r) => Math.max(m, r.length), 0);
    return out.map((r) => (r.length < max ? [...r, ...Array(max - r.length).fill("")] : r));
  }

  // -----------------------------
  // Defaults + utils
  // -----------------------------
  private defaultItem(): LineItem {
    return {
      id: uid(),
      code: "P-001",
      desc: "Service / Product",
      hsn: "",
      qty: 1,
      rate: 0,
      unit: "pcs",
      discountPct: 0,
    };
  }

  private defaultModel(): InvoiceModel {
    const issue = todayISO();
    const due = todayISO();
    return {
      version: 2,
      meta: { createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      invoice: {
        invoiceNo: `INV-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 9000) + 1000)}`,
        issueDate: issue,
        dueDate: due,
        currency: "MYR",
        taxMode: "exclusive",
        taxPct: 0,
        invoiceDiscountPct: 0,
        shipping: 0,
        notes: "Thank you for your business!",
        terms: "Payment due by the due date. Late payments may incur a fee.",
      },
      seller: {
        name: "Your Business Name",
        email: "you@example.com",
        phone: "+60",
        address: "Address line 1\nCity, State\nPostal code",
        taxId: "",
      },
      client: {
        name: "Client Name",
        email: "client@example.com",
        phone: "",
        address: "Client address line 1\nCity, State\nPostal code",
        taxId: "",
      },
      items: [this.defaultItem()],
      qrDataUrl: "",
    };
  }

  private saveBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  private safeName(name: string) {
    return (name || "export")
      .replace(/[\/\\?%*:|"<>]/g, "-")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120);
  }

  private formatBytes(bytes: number) {
    if (!bytes || bytes < 0) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    let n = bytes;
    let i = 0;
    while (n >= 1024 && i < units.length - 1) {
      n = n / 1024;
      i++;
    }
    const val = i === 0 ? String(Math.round(n)) : n.toFixed(2);
    return `${val} ${units[i]}`;
  }
}
