import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AfterViewInit, Component, ElementRef, ViewChild, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import JsBarcode from 'jsbarcode';
import { jsPDF } from 'jspdf';
import { SeoService } from '../../shared/seo/seo.service';

interface BarcodeFormatOption {
  label: string;
  value: BarcodeFormat;
  slug: string;
  hint: string;
  placeholder: string;
  bestFor: string;
  sampleUses: string[];
}

type BarcodeFormat =
  | 'CODE128'
  | 'CODE39'
  | 'EAN13'
  | 'EAN8'
  | 'UPC'
  | 'ITF14'
  | 'codabar';

type SheetType =
  | 'single'
  | '2x5'
  | '3x8'
  | '4x10'
  | 'shelf'
  | 'price';

interface SheetOption {
  value: SheetType;
  label: string;
  hint: string;
  columns: number;
  rows: number;
}

interface QuickPreset {
  title: string;
  subtitle: string;
  format: BarcodeFormat;
  value: string;
  label: string;
  productName: string;
  sku: string;
  price: string;
  category: string;
}

interface BulkRow {
  productName: string;
  value: string;
  sku: string;
  price: string;
  category: string;
  copies: number;
  label: string;
  format: BarcodeFormat;
}

type BusyAction =
  | 'png'
  | 'svg'
  | 'pdf'
  | 'sheet-pdf'
  | 'bulk-pdf'
  | 'excel'
  | null;

type DownloadState = 'working' | 'done' | '';

@Component({
  selector: 'app-barcode-generator-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './barcode-generator-page.component.html',
  styleUrls: ['./barcode-generator-page.component.scss']
})
export class BarcodeGeneratorPageComponent implements AfterViewInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private seo = inject(SeoService);
  @ViewChild('barcodeSvg', { static: false }) barcodeSvgRef?: ElementRef<SVGSVGElement>;

  protected readonly formatOptions: BarcodeFormatOption[] = [
    {
      label: 'Code 128',
      value: 'CODE128',
      slug: 'code128',
      hint: 'Best all-round barcode for inventory, internal labels, and logistics.',
      placeholder: 'Example: SMART-UTIL-2026',
      bestFor: 'Inventory labels, internal product IDs, warehouse bins, logistics tags',
      sampleUses: ['Inventory', 'Warehouse', 'Internal SKU']
    },
    {
      label: 'Code 39',
      value: 'CODE39',
      slug: 'code39',
      hint: 'Popular for warehouse, asset tracking, and industrial systems.',
      placeholder: 'Example: WAREHOUSE123',
      bestFor: 'Asset labels, industrial equipment, office inventory, legacy systems',
      sampleUses: ['Asset Tag', 'Warehouse Rack', 'Equipment']
    },
    {
      label: 'EAN-13',
      value: 'EAN13',
      slug: 'ean13',
      hint: 'Retail barcode used globally for packaged products.',
      placeholder: '13 digits, example: 5901234123457',
      bestFor: 'Retail packaging, store shelves, FMCG products, consumer goods',
      sampleUses: ['Retail Shelf', 'Product Box', 'Store Ready']
    },
    {
      label: 'EAN-8',
      value: 'EAN8',
      slug: 'ean8',
      hint: 'Compact retail barcode for small products.',
      placeholder: '8 digits, example: 55123457',
      bestFor: 'Small retail items, mini packaging, cosmetics, compact labels',
      sampleUses: ['Small Pack', 'Mini Shelf Tag', 'Compact Retail']
    },
    {
      label: 'UPC-A',
      value: 'UPC',
      slug: 'upc',
      hint: 'Common retail barcode, especially in North America.',
      placeholder: '12 digits, example: 123456789999',
      bestFor: 'Retail checkout labels, packaged products, POS-ready consumer goods',
      sampleUses: ['Checkout', 'Retail POS', 'North America']
    },
    {
      label: 'ITF-14',
      value: 'ITF14',
      slug: 'itf14',
      hint: 'Shipping cartons and outer packaging labels.',
      placeholder: '14 digits, example: 12345678901231',
      bestFor: 'Shipping cartons, outer boxes, case packs, supply-chain packaging',
      sampleUses: ['Shipping Carton', 'Outer Box', 'Logistics']
    },
    {
      label: 'Codabar',
      value: 'codabar',
      slug: 'codabar',
      hint: 'Used in libraries, labs, healthcare, and legacy systems.',
      placeholder: 'Example: A123456B',
      bestFor: 'Library labels, medical samples, lab workflows, older scanners',
      sampleUses: ['Library', 'Healthcare', 'Lab Sample']
    }
  ];

  protected readonly sheetOptions: SheetOption[] = [
    { value: 'single', label: 'Single Label', hint: 'One large label for single barcode export.', columns: 1, rows: 1 },
    { value: '2x5', label: 'A4 2 × 5', hint: '10 larger stickers on one A4 sheet.', columns: 2, rows: 5 },
    { value: '3x8', label: 'A4 3 × 8', hint: '24 medium stickers on one A4 sheet.', columns: 3, rows: 8 },
    { value: '4x10', label: 'A4 4 × 10', hint: '40 compact stickers on one A4 sheet.', columns: 4, rows: 10 },
    { value: 'shelf', label: 'Shelf Tag', hint: 'Wide retail shelf-style cards.', columns: 2, rows: 4 },
    { value: 'price', label: 'Price Tag', hint: 'Compact price tags for small item shelves.', columns: 3, rows: 5 }
  ];

  protected readonly presets: QuickPreset[] = [
    {
      title: 'Retail Product',
      subtitle: 'Store-ready barcode label for packaged retail products.',
      format: 'EAN13',
      value: '5901234123457',
      label: 'Retail Shelf Label',
      productName: 'Smart Bottle 500ml',
      sku: 'RTL-500-21',
      price: '$24.99',
      category: 'Retail'
    },
    {
      title: 'Grocery Item',
      subtitle: 'Compact label idea for grocery counters and daily essentials.',
      format: 'UPC',
      value: '123456789999',
      label: 'Grocery Price Tag',
      productName: 'Fresh Market Cereal',
      sku: 'GRC-993',
      price: '$6.40',
      category: 'Grocery'
    },
    {
      title: 'Warehouse Label',
      subtitle: 'Fast scan layout for storage racks and stock bins.',
      format: 'CODE128',
      value: 'SKU-SMART-2048',
      label: 'Warehouse Label',
      productName: 'Shelf Bin A2 Product',
      sku: 'WH-A2-2048',
      price: '$58.00',
      category: 'Warehouse'
    },
    {
      title: 'Asset Tag',
      subtitle: 'Internal Code 39 label for office assets and devices.',
      format: 'CODE39',
      value: 'LAPTOP-INV-21',
      label: 'Asset Tracking Label',
      productName: 'Office Laptop Unit',
      sku: 'AST-2109',
      price: '$899.00',
      category: 'Asset'
    },
    {
      title: 'Shipping Box',
      subtitle: 'Carton-ready ITF-14 format for shipping and logistics.',
      format: 'ITF14',
      value: '12345678901231',
      label: 'Shipping Carton Label',
      productName: 'Outbound Box Pack',
      sku: 'SHP-BOX-14',
      price: '$0.00',
      category: 'Shipping'
    },
    {
      title: 'Shelf Tag',
      subtitle: 'Simple in-store label with price and scan-ready code.',
      format: 'EAN8',
      value: '55123457',
      label: 'Shelf Price Label',
      productName: 'Mini Product Pack',
      sku: 'SHF-118',
      price: '$8.99',
      category: 'Shelf'
    }
  ];

  protected form = {
    format: 'CODE128' as BarcodeFormat,
    value: 'SMART-UTIL-2026',
    label: 'SmartUtilitiesAI Product Label',
    productName: 'SmartUtilitiesAI Demo Product',
    sku: 'SKU-2048',
    price: '$24.99',
    category: 'General',
    copies: 6,
    sheetType: '3x8' as SheetType,
    width: 2,
    height: 96,
    margin: 12,
    displayValue: true,
    lineColor: '#111827',
    background: '#ffffff'
  };

  protected status = {
    valid: true,
    message: 'Barcode ready to download or print.',
    suggestion: 'Code 128 is a great default for business labels.',
    scanHint: 'Looks good for screen preview and sticker printing.',
    autoHint: 'Auto-detect suggestions will appear as you type.'
  };

  protected generatedAt = '';
  protected bulkRows: BulkRow[] = [];
  protected busyAction: BusyAction = null;
  protected downloadState: DownloadState = '';
  protected isBusy = false;

  private lastAutoDetectFormat: BarcodeFormat | null = null;
  private feedbackTimer: number | null = null;

  protected readonly studioSteps = [
    { no: '1', title: 'Pick Barcode Type', text: 'Choose the barcode format and open the right SEO-friendly tool URL.' },
    { no: '2', title: 'Fill Label Data', text: 'Add product details, sheet style, copies, and scan-safe settings.' },
    { no: '3', title: 'Preview & Export', text: 'Check the live preview, then export PNG, PDF, A4 sheet, or CSV.' }
  ];

  ngAfterViewInit(): void {
    this.route.paramMap.subscribe((pm) => {
      const slug = (pm.get('type') || 'code128').toLowerCase();
      this.applyFormatFromSlug(slug);
    });
    queueMicrotask(() => this.renderBarcode());
  }

  protected get formatHint(): string {
    return this.formatOptions.find((item) => item.value === this.form.format)?.hint || '';
  }

  protected get currentFormatOption(): BarcodeFormatOption {
    return this.formatOptions.find((item) => item.value === this.form.format) || this.formatOptions[0];
  }

  protected get currentBestFor(): string {
    return this.currentFormatOption.bestFor;
  }

  protected get currentSampleUses(): string[] {
    return this.currentFormatOption.sampleUses;
  }

  protected get placeholder(): string {
    return this.formatOptions.find((item) => item.value === this.form.format)?.placeholder || 'Enter barcode value';
  }

  protected get selectedSheet(): SheetOption {
    return this.sheetOptions.find((item) => item.value === this.form.sheetType) || this.sheetOptions[0];
  }

  protected get selectedSheetLabel(): string {
    return this.selectedSheet.label;
  }

  protected get currentSheetHint(): string {
    return this.selectedSheet.hint;
  }

  protected get currentFormatSlug(): string {
    return this.formatOptions.find((item) => item.value === this.form.format)?.slug || 'code128';
  }

  protected get currentFormatLabel(): string {
    return this.formatOptions.find((item) => item.value === this.form.format)?.label || 'Code 128';
  }

  protected get totalBulkCopies(): number {
    return this.bulkRows.reduce((sum, row) => sum + Math.max(1, row.copies || 1), 0);
  }

  protected get canExportExcel(): boolean {
    return this.bulkRows.length > 0 || !!this.form.value.trim();
  }

  protected get seoTypeLinks(): BarcodeFormatOption[] {
    return this.formatOptions;
  }

  protected get previewTone(): string {
    if (!this.status.valid) return 'Check your value';
    if (this.form.width < 2 || this.form.height < 70 || this.form.margin < 8) return 'Almost print-ready';
    return 'Print-ready';
  }

  protected onFieldChange(): void {
    this.renderBarcode();
  }

  protected onValueInput(): void {
    this.autoSuggestFormat();
    this.renderBarcode();
  }

  protected onManualFormatChange(): void {
    this.lastAutoDetectFormat = null;
    this.syncRouteToFormat();
    this.renderBarcode();
  }

  protected toggleReadableValue(): void {
    this.form.displayValue = !this.form.displayValue;
    this.renderBarcode();
  }

  protected sanitizeCopies(): void {
    const safe = Number.isFinite(Number(this.form.copies)) ? Number(this.form.copies) : 1;
    this.form.copies = Math.min(500, Math.max(1, Math.round(safe)));
    this.renderBarcode();
  }

  protected applyPreset(preset: QuickPreset): void {
    this.form.format = preset.format;
    this.form.value = preset.value;
    this.form.label = preset.label;
    this.form.productName = preset.productName;
    this.form.sku = preset.sku;
    this.form.price = preset.price;
    this.form.category = preset.category;
    this.lastAutoDetectFormat = preset.format;
    this.syncRouteToFormat();
    this.renderBarcode();
  }

  protected openFormatLink(format: BarcodeFormatOption): void {
    this.form.format = format.value;
    this.lastAutoDetectFormat = format.value;
    this.syncRouteToFormat();
    this.renderBarcode();
  }

  protected useBulkRow(row: BulkRow): void {
    this.form.format = row.format;
    this.form.value = row.value;
    this.form.label = row.label;
    this.form.productName = row.productName;
    this.form.sku = row.sku;
    this.form.price = row.price;
    this.form.category = row.category;
    this.form.copies = Math.max(1, row.copies || 1);
    this.lastAutoDetectFormat = row.format;
    this.renderBarcode();
  }

  protected clearBulkRows(): void {
    this.bulkRows = [];
  }

  protected loadSampleCsvRows(): void {
    this.bulkRows = [
      {
        productName: 'Smart Bottle 500ml',
        value: '5901234123457',
        sku: 'RTL-500-21',
        price: '$24.99',
        category: 'Retail',
        copies: 4,
        label: 'Retail Shelf Label',
        format: 'EAN13'
      },
      {
        productName: 'Warehouse Bin A2',
        value: 'SKU-SMART-2048',
        sku: 'WH-A2-2048',
        price: '$58.00',
        category: 'Warehouse',
        copies: 6,
        label: 'Warehouse Label',
        format: 'CODE128'
      },
      {
        productName: 'Office Laptop Unit',
        value: 'LAPTOP-INV-21',
        sku: 'AST-2109',
        price: '$899.00',
        category: 'Asset',
        copies: 2,
        label: 'Asset Tracking Label',
        format: 'CODE39'
      }
    ];
  }

  protected onCsvSelected(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      this.bulkRows = this.parseCsvToRows(text);
      if (input) input.value = '';
    };
    reader.readAsText(file);
  }

  protected downloadSvg(): void {
    const svg = this.barcodeSvgRef?.nativeElement;
    if (!svg || this.isBusy || !this.status.valid) return;

    this.startBusy('svg');

    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svg);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    this.downloadFromUrl(url, `${this.safeFileName()}.svg`);

    window.setTimeout(() => {
      URL.revokeObjectURL(url);
      this.finishBusy();
    }, 700);
  }

  protected downloadPng(): void {
    const svg = this.barcodeSvgRef?.nativeElement;
    if (!svg || this.isBusy || !this.status.valid) return;

    this.startBusy('png');

    this.svgToCanvas(svg)
      .then((canvas) => {
        canvas.toBlob((pngBlob) => {
          if (!pngBlob) {
            this.finishBusy();
            return;
          }

          const pngUrl = URL.createObjectURL(pngBlob);
          this.downloadFromUrl(pngUrl, `${this.safeFileName()}.png`);

          window.setTimeout(() => {
            URL.revokeObjectURL(pngUrl);
            this.finishBusy();
          }, 700);
        }, 'image/png');
      })
      .catch(() => this.finishBusy());
  }

  protected downloadPdf(): void {
    const svg = this.barcodeSvgRef?.nativeElement;
    if (!svg || this.isBusy || !this.status.valid) return;

    this.startBusy('pdf');

    this.svgToCanvas(svg)
      .then((canvas) => {
        const dataUrl = canvas.toDataURL('image/png');
        const pdf = new jsPDF({
          orientation: 'landscape',
          unit: 'pt',
          format: [canvas.width, canvas.height + 110]
        });

        pdf.setFillColor(255, 255, 255);
        pdf.rect(0, 0, canvas.width, canvas.height + 110, 'F');
        pdf.addImage(dataUrl, 'PNG', 0, 20, canvas.width, canvas.height - 40);
        pdf.setTextColor(17, 24, 39);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(18);
        pdf.text(this.form.productName || 'Product Name', 24, canvas.height + 32);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(13);
        pdf.text(
          `SKU: ${this.form.sku || 'SKU-0001'}   Price: ${this.form.price || '$0.00'}   Category: ${this.form.category || 'General'}`,
          24,
          canvas.height + 56
        );
        pdf.text(this.form.label || 'Barcode Label', 24, canvas.height + 80);
        pdf.save(`${this.safeFileName()}.pdf`);
        this.finishBusy();
      })
      .catch(() => this.finishBusy());
  }

  protected downloadStickerSheetPdf(): void {
    if (!this.status.valid || this.isBusy) return;

    this.startBusy('sheet-pdf');

    const pdf = this.createStickerSheetPdf([
      {
        productName: this.form.productName,
        value: this.form.value,
        sku: this.form.sku,
        price: this.form.price,
        category: this.form.category,
        copies: this.form.copies,
        label: this.form.label,
        format: this.form.format
      }
    ]);

    pdf.save(`${this.safeFileName()}-sheet.pdf`);
    this.finishBusy();
  }

  protected downloadBulkSheetPdf(): void {
    if (!this.bulkRows.length || this.isBusy) return;

    this.startBusy('bulk-pdf');
    const pdf = this.createStickerSheetPdf(this.bulkRows);
    pdf.save(`smartutilitiesai-bulk-barcodes.pdf`);
    this.finishBusy();
  }

  protected downloadExcelCompatibleCsv(): void {
    if (!this.canExportExcel || this.isBusy) return;

    this.startBusy('excel');

    const rows = this.bulkRows.length
      ? this.bulkRows
      : [
          {
            productName: this.form.productName,
            value: this.form.value,
            sku: this.form.sku,
            price: this.form.price,
            category: this.form.category,
            copies: this.form.copies,
            label: this.form.label,
            format: this.form.format
          }
        ];

    const csv = [
      ['Product Name', 'Barcode Value', 'SKU', 'Price', 'Category', 'Copies', 'Format', 'Label'].join(','),
      ...rows.map((row) =>
        [
          row.productName,
          row.value,
          row.sku,
          row.price,
          row.category,
          String(row.copies),
          row.format,
          row.label
        ]
          .map((cell) => this.csvEscape(cell))
          .join(',')
      )
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    this.downloadFromUrl(url, 'smartutilitiesai-barcodes.csv');

    window.setTimeout(() => {
      URL.revokeObjectURL(url);
      this.finishBusy();
    }, 700);
  }

  protected printBarcode(): void {
    const svg = this.barcodeSvgRef?.nativeElement;
    if (!svg || this.isBusy || !this.status.valid) return;

    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svg);
    const printWindow = window.open('', '_blank', 'width=900,height=700');
    if (!printWindow) return;

    printWindow.document.write(`
      <html>
        <head>
          <title>Print Barcode</title>
          <style>
            body {
              font-family: Arial, sans-serif;
              padding: 24px;
              text-align: center;
              background: #ffffff;
              color: #111827;
            }
            .card {
              max-width: 860px;
              margin: 0 auto;
              border: 1px solid #e5e7eb;
              border-radius: 20px;
              padding: 24px;
            }
            .topline {
              display: flex;
              justify-content: space-between;
              gap: 12px;
              flex-wrap: wrap;
              margin-bottom: 14px;
              font-size: 12px;
              font-weight: bold;
            }
            .pill {
              display: inline-block;
              padding: 6px 10px;
              border-radius: 999px;
              background: #f3f4f6;
            }
            h1 {
              font-size: 24px;
              margin-bottom: 8px;
            }
            h2 {
              font-size: 16px;
              margin: 0 0 18px;
              color: #4b5563;
              font-weight: 600;
            }
            p {
              color: #4b5563;
              margin-bottom: 24px;
            }
            svg {
              width: 100%;
              height: auto;
            }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="topline">
              <span class="pill">SKU: ${this.escapeHtml(this.form.sku || 'SKU-0001')}</span>
              <span class="pill">${this.escapeHtml(this.form.price || '$0.00')}</span>
              <span class="pill">${this.escapeHtml(this.form.category || 'General')}</span>
            </div>
            <h1>${this.escapeHtml(this.form.productName || 'Product Name')}</h1>
            <h2>${this.escapeHtml(this.form.label || 'Barcode Label')}</h2>
            <p>${this.escapeHtml(this.form.value)}</p>
            ${source}
          </div>
          <script>
            window.onload = () => window.print();
          <\/script>
        </body>
      </html>
    `);

    printWindow.document.close();
  }

  protected printStickerSheet(): void {
    if (!this.status.valid) return;

    const pdf = this.createStickerSheetPdf([
      {
        productName: this.form.productName,
        value: this.form.value,
        sku: this.form.sku,
        price: this.form.price,
        category: this.form.category,
        copies: this.form.copies,
        label: this.form.label,
        format: this.form.format
      }
    ]);

    pdf.autoPrint();
    const blobUrl = pdf.output('bloburl');
    window.open(blobUrl, '_blank');
  }

  private renderBarcode(): void {
    const svg = this.barcodeSvgRef?.nativeElement;
    if (!svg) return;

    const value = this.form.value.trim();
    const validation = this.validateInput(this.form.format, value);

    this.status.valid = validation.valid;
    this.status.message = validation.message;
    this.status.suggestion = this.getSuggestion(value);
    this.status.scanHint = this.getScanHint();
    this.status.autoHint = this.getAutoHint(value);

    if (!validation.valid) {
      svg.innerHTML = '';
      this.generatedAt = '';
      return;
    }

    try {
      JsBarcode(svg, value, {
        format: this.form.format,
        lineColor: this.form.lineColor,
        background: this.form.background,
        width: this.form.width,
        height: this.form.height,
        margin: this.form.margin,
        displayValue: this.form.displayValue,
        fontOptions: 'bold',
        fontSize: 18,
        textMargin: 8
      });

      this.generatedAt = new Date().toLocaleString();
    } catch {
      this.status.valid = false;
      this.status.message = 'This value is not valid for the selected barcode type.';
      svg.innerHTML = '';
      this.generatedAt = '';
    }
  }

  private validateInput(format: BarcodeFormat, value: string): { valid: boolean; message: string } {
    if (!value) {
      return { valid: false, message: 'Enter a value to generate your barcode.' };
    }

    switch (format) {
      case 'EAN13':
        return /^\d{13}$/.test(value)
          ? { valid: true, message: 'EAN-13 value is valid and ready.' }
          : { valid: false, message: 'EAN-13 requires exactly 13 digits.' };

      case 'EAN8':
        return /^\d{8}$/.test(value)
          ? { valid: true, message: 'EAN-8 value is valid and ready.' }
          : { valid: false, message: 'EAN-8 requires exactly 8 digits.' };

      case 'UPC':
        return /^\d{12}$/.test(value)
          ? { valid: true, message: 'UPC-A value is valid and ready.' }
          : { valid: false, message: 'UPC-A requires exactly 12 digits.' };

      case 'ITF14':
        return /^\d{14}$/.test(value)
          ? { valid: true, message: 'ITF-14 value is valid and ready.' }
          : { valid: false, message: 'ITF-14 requires exactly 14 digits.' };

      case 'CODE39':
        return /^[0-9A-Z\-. $\/+%]+$/.test(value)
          ? { valid: true, message: 'Code 39 value is valid and ready.' }
          : { valid: false, message: 'Code 39 supports uppercase letters, digits, and basic symbols.' };

      case 'codabar':
        return /^[A-D][0-9\-$:/.+]+[A-D]$/i.test(value)
          ? { valid: true, message: 'Codabar value is valid and ready.' }
          : { valid: false, message: 'Codabar usually starts and ends with A, B, C, or D.' };

      default:
        return { valid: true, message: 'Barcode ready to download or print.' };
    }
  }

  private getSuggestion(value: string): string {
    if (/^\d{8}$/.test(value)) return 'This looks like an EAN-8 barcode value.';
    if (/^\d{12}$/.test(value)) return 'This looks like a UPC-A barcode value.';
    if (/^\d{13}$/.test(value)) return 'This looks like an EAN-13 barcode value.';
    if (/^\d{14}$/.test(value)) return 'This looks like an ITF-14 barcode value.';
    if (/^[0-9A-Z\-. $\/+%]+$/.test(value)) return 'This value also fits well with Code 39.';
    return 'Code 128 remains the safest default for flexible business data.';
  }

  private getAutoHint(value: string): string {
    if (!value) {
      return 'Auto-detect suggestions will appear as you type.';
    }
    if (/^\d{8}$/.test(value)) {
      return `Auto-detect suggests EAN-8. ${this.form.format === 'EAN8' ? 'Current format matches.' : 'Switching can improve validation.'}`;
    }
    if (/^\d{12}$/.test(value)) {
      return `Auto-detect suggests UPC-A. ${this.form.format === 'UPC' ? 'Current format matches.' : 'Switching can improve validation.'}`;
    }
    if (/^\d{13}$/.test(value)) {
      return `Auto-detect suggests EAN-13. ${this.form.format === 'EAN13' ? 'Current format matches.' : 'Switching can improve validation.'}`;
    }
    if (/^\d{14}$/.test(value)) {
      return `Auto-detect suggests ITF-14. ${this.form.format === 'ITF14' ? 'Current format matches.' : 'Switching can improve validation.'}`;
    }
    return 'Manual formats like Code 128 and Code 39 work well for flexible internal labels.';
  }

  private getScanHint(): string {
    if (this.form.width < 2) return 'Thin bars may fail on weak printers or low-quality scanners.';
    if (this.form.height < 70) return 'Increase barcode height for better scan reliability.';
    if (this.form.margin < 8) return 'A slightly larger margin can improve scanner detection.';
    return 'Looks good for screen preview and sticker printing.';
  }

  private autoSuggestFormat(): void {
    const value = this.form.value.trim();
    let suggested: BarcodeFormat | null = null;

    if (/^\d{8}$/.test(value)) {
      suggested = 'EAN8';
    } else if (/^\d{12}$/.test(value)) {
      suggested = 'UPC';
    } else if (/^\d{13}$/.test(value)) {
      suggested = 'EAN13';
    } else if (/^\d{14}$/.test(value)) {
      suggested = 'ITF14';
    }

    if (suggested && this.lastAutoDetectFormat !== suggested) {
      this.form.format = suggested;
      this.lastAutoDetectFormat = suggested;
      this.syncRouteToFormat();
    }
  }

  private applyFormatFromSlug(slug: string): void {
    const found = this.formatOptions.find((item) => item.slug === slug);
    if (!found) {
      if (slug !== 'code128') {
        this.router.navigate(['/barcode', 'code128']);
      }
      this.updateSeo();
      return;
    }

    if (this.form.format !== found.value) {
      this.form.format = found.value;
      this.lastAutoDetectFormat = found.value;
      this.renderBarcode();
    }

    this.updateSeo();
  }

  private syncRouteToFormat(): void {
    const slug = this.currentFormatSlug;
    const current = (this.route.snapshot.paramMap.get('type') || '').toLowerCase();
    if (current !== slug) {
      this.router.navigate(['/barcode', slug], { replaceUrl: true });
    }
    this.updateSeo();
  }

  private updateSeo(): void {
    const format = this.formatOptions.find((item) => item.value === this.form.format) || this.formatOptions[0];
    const label = format.label;
    this.seo.apply({
      title: `${label} Barcode Generator — SmartUtilitiesAI`,
      description: `Create ${label} barcodes with live preview, PNG, PDF, A4 sticker sheets, and bulk CSV export in your browser.`,
      canonicalPath: `/barcode/${format.slug}`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: `${label} Barcode Generator`,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        description: `Generate ${label} barcodes, printable labels, and sticker sheets locally in your browser.`,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }
      }
    });
  }

  private startBusy(action: BusyAction): void {
    this.isBusy = true;
    this.busyAction = action;
    this.downloadState = 'working';
    this.clearFeedbackTimer();
  }

  private finishBusy(): void {
    this.isBusy = false;
    this.busyAction = null;
    this.downloadState = 'done';

    this.feedbackTimer = window.setTimeout(() => {
      this.downloadState = '';
      this.feedbackTimer = null;
    }, 1800);
  }

  private clearFeedbackTimer(): void {
    if (this.feedbackTimer !== null) {
      window.clearTimeout(this.feedbackTimer);
      this.feedbackTimer = null;
    }
  }

  private svgToCanvas(svg: SVGSVGElement): Promise<HTMLCanvasElement> {
    return new Promise((resolve, reject) => {
      const serializer = new XMLSerializer();
      const source = serializer.serializeToString(svg);
      const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);

      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = image.width || 1400;
        canvas.height = image.height || 500;

        const context = canvas.getContext('2d');
        if (!context) {
          URL.revokeObjectURL(url);
          reject(new Error('Canvas context unavailable'));
          return;
        }

        context.fillStyle = this.form.background;
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0);

        URL.revokeObjectURL(url);
        resolve(canvas);
      };

      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('SVG render failed'));
      };

      image.src = url;
    });
  }

  private createStickerSheetPdf(rows: BulkRow[]): jsPDF {
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();

    const margin = 24;
    const gap = 12;
    const sheet = this.selectedSheet;

    const columns = Math.max(1, sheet.columns);
    const rowsPerPage = Math.max(1, sheet.rows);

    const labelWidth = (pageWidth - margin * 2 - gap * (columns - 1)) / columns;
    const labelHeight = (pageHeight - margin * 2 - gap * (rowsPerPage - 1)) / rowsPerPage;

    const items: BulkRow[] = [];
    rows.forEach((row) => {
      const copies = Math.max(1, row.copies || 1);
      for (let i = 0; i < copies; i += 1) {
        items.push({ ...row });
      }
    });

    items.forEach((item, index) => {
      const slot = index % (columns * rowsPerPage);
      if (index > 0 && slot === 0) {
        pdf.addPage();
      }

      const col = slot % columns;
      const rowIndex = Math.floor(slot / columns);

      const x = margin + col * (labelWidth + gap);
      const y = margin + rowIndex * (labelHeight + gap);

      pdf.setFillColor(255, 255, 255);
      pdf.roundedRect(x, y, labelWidth, labelHeight, 14, 14, 'F');
      pdf.setDrawColor(229, 231, 235);
      pdf.roundedRect(x, y, labelWidth, labelHeight, 14, 14);

      pdf.setTextColor(17, 24, 39);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(11);
      pdf.text(item.productName || 'Product Name', x + 12, y + 18);

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.text(`SKU: ${item.sku || 'SKU-0001'}`, x + 12, y + 34);
      pdf.text(`${item.price || '$0.00'}  •  ${item.category || 'General'}`, x + 12, y + 46);

      const barcodeSvg = this.generateBarcodeSvgMarkup(item);
      const barcodeData = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(barcodeSvg)}`;
      pdf.addImage(barcodeData, 'SVG', x + 12, y + 56, labelWidth - 24, Math.max(42, labelHeight - 90));

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8);
      pdf.text(item.label || 'Barcode Label', x + 12, y + labelHeight - 18);
    });

    return pdf;
  }

  private parseCsvToRows(text: string): BulkRow[] {
    const lines = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (lines.length < 2) return [];

    const headers = this.splitCsvLine(lines[0]).map((header) => header.trim().toLowerCase());

    const getIndex = (...names: string[]): number =>
      headers.findIndex((header) => names.includes(header));

    const productNameIndex = getIndex('productname', 'product_name', 'name');
    const valueIndex = getIndex('barcodevalue', 'barcode_value', 'value', 'barcode');
    const skuIndex = getIndex('sku', 'itemcode', 'item_code');
    const priceIndex = getIndex('price', 'mrp', 'sellingprice', 'selling_price');
    const categoryIndex = getIndex('category', 'type');
    const copiesIndex = getIndex('copies', 'qty', 'quantity');
    const labelIndex = getIndex('label', 'labeltitle', 'label_title');
    const formatIndex = getIndex('format', 'barcodetype', 'barcode_type');

    return lines.slice(1).map((line) => {
      const cells = this.splitCsvLine(line);

      const rawFormat = this.readCell(cells, formatIndex).toUpperCase();
      const parsedFormat = this.normalizeFormat(rawFormat, this.readCell(cells, valueIndex));

      const copies = Math.max(1, Number(this.readCell(cells, copiesIndex)) || 1);

      return {
        productName: this.readCell(cells, productNameIndex) || 'Imported Product',
        value: this.readCell(cells, valueIndex),
        sku: this.readCell(cells, skuIndex),
        price: this.readCell(cells, priceIndex),
        category: this.readCell(cells, categoryIndex) || 'General',
        copies,
        label: this.readCell(cells, labelIndex) || 'Imported Barcode Label',
        format: parsedFormat
      };
    }).filter((row) => !!row.value);
  }

  private splitCsvLine(line: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i += 1) {
      const char = line[i];
      const next = line[i + 1];

      if (char === '"' && inQuotes && next === '"') {
        current += '"';
        i += 1;
        continue;
      }

      if (char === '"') {
        inQuotes = !inQuotes;
        continue;
      }

      if (char === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
        continue;
      }

      current += char;
    }

    result.push(current.trim());
    return result;
  }

  private readCell(cells: string[], index: number): string {
    return index >= 0 && index < cells.length ? cells[index].trim() : '';
  }

  private normalizeFormat(rawFormat: string, value: string): BarcodeFormat {
    const accepted: BarcodeFormat[] = ['CODE128', 'CODE39', 'EAN13', 'EAN8', 'UPC', 'ITF14', 'codabar'];

    if ((accepted as string[]).includes(rawFormat)) {
      return rawFormat as BarcodeFormat;
    }

    if (/^\d{8}$/.test(value)) return 'EAN8';
    if (/^\d{12}$/.test(value)) return 'UPC';
    if (/^\d{13}$/.test(value)) return 'EAN13';
    if (/^\d{14}$/.test(value)) return 'ITF14';
    return 'CODE128';
  }

  private generateBarcodeSvgMarkup(item: BulkRow): string {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

    JsBarcode(svg, item.value, {
      format: item.format,
      lineColor: '#111827',
      background: '#ffffff',
      width: 1.5,
      height: 52,
      margin: 4,
      displayValue: true,
      fontOptions: 'bold',
      fontSize: 12,
      textMargin: 4
    });

    return new XMLSerializer().serializeToString(svg);
  }

  private downloadFromUrl(url: string, fileName: string): void {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
  }

  private safeFileName(): string {
    return (this.form.productName || this.form.label || this.form.value || 'barcode')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'barcode';
  }

  private csvEscape(value: string): string {
    const safe = String(value ?? '');
    return `"${safe.replace(/"/g, '""')}"`;
  }

  private escapeHtml(value: string): string {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    };

    return String(value).replace(/[&<>"']/g, (char) => map[char]);
  }
}
