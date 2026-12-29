import { Component, ElementRef, OnDestroy, effect, inject, signal, viewChild } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { ActivatedRoute, RouterLink } from "@angular/router";
import { FormsModule } from "@angular/forms";
import { NgTemplateOutlet } from "@angular/common";

import { QR_CATALOG, QrCatalogItem, QrSlug } from "./qr-catalog";
import { QrService } from "../../shared/seo/qr.service";
import { FIELDS, Field, HEADLINES, Model, payload, problem, subline } from "./qr-payload";
import { DESIGNS, Design, SIZES, Size, Art, codeImage, drawArt, scannable } from "./qr-art";

const SAMPLE = "https://smartutilitiesai.com/tools/qr";

@Component({
  standalone: true,
  selector: "app-qr-detail",
  imports: [FormsModule, RouterLink, NgTemplateOutlet],
  templateUrl: "./qr-detail.page.html",
  styleUrls: ["./qr-detail.page.scss"],
})
export class QrDetailPage implements OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly seo = inject(QrService);
  private readonly params = toSignal(this.route.paramMap, { requireSync: true });
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>("art");

  readonly designs = DESIGNS;
  readonly sizes = SIZES;
  readonly types = QR_CATALOG.map((c) => ({ slug: c.slug, label: c.title.replace(/ ?(QR Code Generator|QR Code|QR|Generator)\b.*$/i, "").replace(/ \(.*/, "") || c.title, icon: c.icon }));

  item: QrCatalogItem = QR_CATALOG[0];
  fields: Field[] = [];
  model: Model = {};
  headline = "";
  design: Design = DESIGNS[0];
  size: Size = SIZES[0];
  logo = "";
  color = "";
  credit = true;

  readonly ready = signal(false);
  readonly hint = signal("");
  readonly toast = signal("");
  readonly busy = signal(false);
  private readonly tick = signal(0);
  private timer = 0;
  private drawing: Promise<void> = Promise.resolve();

  constructor() {
    effect(() => {
      const slug = this.params().get("slug") as QrSlug;
      this.load(QR_CATALOG.find((x) => x.slug === slug) ?? QR_CATALOG[0]);
    }, { allowSignalWrites: true });
    effect(() => {
      this.tick();
      if (this.canvas()) this.draw();
    }, { allowSignalWrites: true });
  }

  ngOnDestroy(): void {
    window.clearTimeout(this.timer);
  }

  private load(item: QrCatalogItem) {
    this.item = item;
    this.fields = FIELDS[item.slug];
    this.model = item.slug === "wifi" ? { security: "WPA" } : {};
    this.headline = HEADLINES[item.slug];

    this.seo.setTitle(item.seoTitle || item.title);
    this.seo.setDescription(item.desc || "");
    this.seo.setCanonical(location.origin + "/tools/qr/" + item.slug);
    this.seo.setJsonLd({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: (item.faq ?? []).map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    });
    this.changed();
  }

  changed() {
    const wrong = problem(this.item.slug, this.model);
    this.ready.set(!wrong);
    this.hint.set(wrong);
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.tick.update((n) => n + 1), 150);
  }

  private art(): Art {
    const ok = this.ready();
    return {
      design: this.design, size: this.size, logo: this.logo, color: this.color && scannable(this.color) ? this.color : "", credit: this.credit,
      data: ok ? payload(this.item.slug, this.model) : SAMPLE,
      headline: this.headline.trim() || HEADLINES[this.item.slug],
      subline: subline(this.item.slug, this.model),
    };
  }

  private draw() {
    const el = this.canvas()!.nativeElement;
    const art = this.art();
    this.drawing = this.drawing.then(() => drawArt(el, art)).catch(() => this.say("That is too much to fit in one code. Shorten the text."));
  }

  get hasExtra(): boolean {
    return this.fields.some((f) => f.extra);
  }

  get weakColor(): boolean {
    return !!this.color && !scannable(this.color);
  }

  pickLogo(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      this.logo = String(reader.result);
      this.changed();
    };
    reader.readAsDataURL(file);
  }

  private say(text: string) {
    this.toast.set(text);
    window.setTimeout(() => this.toast.set(""), 3500);
  }

  private get name() {
    return `${this.item.slug}-qr-${this.size.id}`;
  }

  /** the design exactly as shown, after any pending change has been drawn */
  private async png(): Promise<Blob> {
    window.clearTimeout(this.timer);
    this.draw();
    await this.drawing;
    return new Promise((done, fail) => this.canvas()!.nativeElement.toBlob((b) => (b ? done(b) : fail()), "image/png"));
  }

  private save(blob: Blob, file: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = file;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  private async run(job: () => Promise<void>) {
    if (!this.ready() || this.busy()) return;
    this.busy.set(true);
    try {
      await job();
    } catch {
      this.say("That did not work. Please try again.");
    } finally {
      this.busy.set(false);
    }
  }

  share() {
    return this.run(async () => {
      const file = new File([await this.png()], `${this.name}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: this.headline }).catch((e) => {
          if (e?.name !== "AbortError") throw e;
        });
      } else {
        this.save(file, file.name);
        window.open(`https://wa.me/?text=${encodeURIComponent(this.headline + " (QR image attached)")}`, "_blank", "noopener");
        this.say("Image saved. Attach it in WhatsApp.");
      }
    });
  }

  downloadPng() {
    return this.run(async () => this.save(await this.png(), `${this.name}.png`));
  }

  downloadPdf() {
    return this.run(async () => {
      const bytes = await (await this.png()).arrayBuffer();
      const { PDFDocument } = await import("pdf-lib");
      const pdf = await PDFDocument.create();
      const img = await pdf.embedPng(bytes);
      const page = pdf.addPage([595, 842]);
      const scale = this.size.id === "post" ? 420 / img.width : Math.min(595 / img.width, 842 / img.height);
      const width = img.width * scale, height = img.height * scale;
      page.drawImage(img, { x: (595 - width) / 2, y: (842 - height) / 2, width, height });
      this.save(new Blob([(await pdf.save()) as BlobPart], { type: "application/pdf" }), `${this.name}.pdf`);
    });
  }

  downloadSvg() {
    return this.run(async () => {
      const a = this.art();
      this.save(await codeImage(a.data, a.design, a.color, a.logo, "svg"), `${this.item.slug}-qr.svg`);
    });
  }

  /** stamp the code in a corner of the person's own photo or PDF */
  placeOn(ev: Event, corner: "left" | "right") {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    return this.run(async () => {
      const a = this.art();
      const code = await codeImage(a.data, a.design, a.color, a.logo, "png");
      const tile = document.createElement("canvas");
      tile.width = tile.height = 1140;
      const t = tile.getContext("2d")!;
      t.fillStyle = "#ffffff";
      t.fillRect(0, 0, 1140, 1140);
      t.drawImage(await createImageBitmap(code), 58, 58, 1024, 1024);
      const blob = await new Promise<Blob>((done) => tile.toBlob((b) => done(b!), "image/png"));

      if (file.type === "application/pdf") {
        const { PDFDocument } = await import("pdf-lib");
        const pdf = await PDFDocument.load(await file.arrayBuffer());
        const page = pdf.getPages()[0];
        const { width, height } = page.getSize();
        const side = Math.min(width, height) * 0.2, m = side * 0.15;
        page.drawImage(await pdf.embedPng(await blob.arrayBuffer()), { x: corner === "left" ? m : width - side - m, y: m, width: side, height: side });
        this.save(new Blob([(await pdf.save()) as BlobPart], { type: "application/pdf" }), `with-qr-${file.name}`);
      } else {
        const photo = await createImageBitmap(file);
        const c = document.createElement("canvas");
        c.width = photo.width;
        c.height = photo.height;
        const x = c.getContext("2d")!;
        x.drawImage(photo, 0, 0);
        const side = Math.min(c.width, c.height) * 0.26, m = side * 0.15;
        x.drawImage(tile, corner === "left" ? m : c.width - side - m, c.height - side - m, side, side);
        this.save(await new Promise<Blob>((done) => c.toBlob((b) => done(b!), "image/png")), "photo-with-qr.png");
      }
      this.say("Saved with your code on it.");
    });
  }

  async copy() {
    if (!this.ready()) return;
    try {
      await navigator.clipboard.writeText(payload(this.item.slug, this.model));
      this.say("Copied.");
    } catch {
      this.say("Copy is blocked in this browser.");
    }
  }

  useMyLocation() {
    navigator.geolocation?.getCurrentPosition(
      (p) => {
        this.model["address"] = `${p.coords.latitude.toFixed(6)},${p.coords.longitude.toFixed(6)}`;
        this.changed();
      },
      () => this.say("Location was not shared. Type the address instead.")
    );
  }
}
