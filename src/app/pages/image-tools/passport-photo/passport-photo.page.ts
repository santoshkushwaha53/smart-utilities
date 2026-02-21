import { CommonModule } from "@angular/common";
import { Component, ElementRef, ViewChild, computed, OnDestroy, OnInit } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import Cropper from "cropperjs";

import { ShareWidgetComponent, SharePayload } from "../../../shared/share-widget.component";
import { ImageToolsQuicknavComponent } from '../../../shared/image-tools-quicknav/image-tools-quicknav.component';
type BgMode = "keep" | "white" | "blue" | "color" | "image";

type Preset = {
  id: string;
  label: string;
  shortLabel?: string;
  mmW: number;
  mmH: number;
  pxW: number;
  pxH: number;
  note?: string;
};

type CountryDoc = {
  id: string;                 // "passport" | "visa" | "id" etc
  label: string;              // display
  presetId: string;           // must match a preset id
  bgDefault?: BgMode;
  requirements?: string[];
};

type CountrySpecV2 = {
  id: string;
  name: string;
  flag?: string;
  docs: CountryDoc[];
};

/** Back-compat: your old flat format */
type CountrySpecV1 = {
  id: string;
  name: string;
  flag?: string;
  presetId: string;
  bgDefault: BgMode;
  requirements: string[];
};

@Component({
  standalone: true,
  selector: "app-passport-photo",
  imports: [CommonModule, FormsModule, RouterLink, ShareWidgetComponent,ImageToolsQuicknavComponent],
  templateUrl: "./passport-photo.page.html",
  styleUrls: ["./passport-photo.page.scss"],
})
export class PassportPhotoPage implements OnInit, OnDestroy {
  @ViewChild("fileInput") fileInput!: ElementRef<HTMLInputElement>;
  @ViewChild("imgEl") imgEl!: ElementRef<HTMLImageElement>;
  @ViewChild("bgInput") bgInput!: ElementRef<HTMLInputElement>;

  /* ---------------- Presets ---------------- */
  private BASE_PRESETS: Preset[] = [
    { id: "in_passport_35x45", label: "India Passport (35×45 mm)", shortLabel: "India 35×45", mmW: 35, mmH: 45, pxW: 413, pxH: 531, note: "Common passport size." },
    { id: "in_2x2", label: "2×2 inch (Square)", shortLabel: "2×2 Inch", mmW: 51, mmH: 51, pxW: 600, pxH: 600, note: "Common for many visas." },

    { id: "my_passport_35x50", label: "Malaysia Passport (35×50 mm)", shortLabel: "MY 35×50", mmW: 35, mmH: 50, pxW: 413, pxH: 590, note: "White background required (typical)." },

    { id: "uae_visa_35x45", label: "UAE / Dubai Visa (35×45 mm)", shortLabel: "UAE 35×45", mmW: 35, mmH: 45, pxW: 413, pxH: 531, note: "Verify portal requirements." },

    { id: "sa_evisa_200x200", label: "Saudi eVisa (200×200 px)", shortLabel: "Saudi 200", mmW: 0, mmH: 0, pxW: 200, pxH: 200, note: "Common eVisa upload size." },

    { id: "sg_ica_400x514", label: "Singapore ICA Upload (400×514 px)", shortLabel: "SG 400×514", mmW: 0, mmH: 0, pxW: 400, pxH: 514, note: "Digital upload size used in some ICA services." },
    { id: "sg_visa_35x45", label: "Singapore Visa (35×45 mm)", shortLabel: "SG 35×45", mmW: 35, mmH: 45, pxW: 413, pxH: 531 },

    { id: "cn_visa_33x48", label: "China Visa (33×48 mm)", shortLabel: "CN 33×48", mmW: 33, mmH: 48, pxW: 390, pxH: 567, note: "Verify portal requirements." },

    { id: "exam_200x230", label: "Exam / Portal (200×230 px)", shortLabel: "200×230", mmW: 0, mmH: 0, pxW: 200, pxH: 230, note: "Digital upload size." },
  ];

  /** Custom preset (user-defined) */
  customEnabled = false;
  customLabel = "Custom Size";
  customMmW = 35;
  customMmH = 45;
  customPxW = 413;
  customPxH = 531;
  customPresetId = "custom_user_size";

  /** Build list so template always has correct options */
  get PRESETS(): Preset[] {
    const customPreset: Preset = {
      id: this.customPresetId,
      label: this.customLabel,
      shortLabel: "Custom",
      mmW: this.customMmW || 0,
      mmH: this.customMmH || 0,
      pxW: this.customPxW,
      pxH: this.customPxH,
      note: "User-defined custom size.",
    };

    return this.customEnabled ? [...this.BASE_PRESETS, customPreset] : this.BASE_PRESETS;
  }

  presetId = this.BASE_PRESETS[0].id;
  preset = computed(() => this.PRESETS.find((p) => p.id === this.presetId) ?? this.PRESETS[0]);

  /* ---------------- Countries (JSON driven) ---------------- */
  COUNTRIES: CountrySpecV2[] = [];

  /** Country + doc selectors */
  countryId = "custom";
  docId = "passport";

  /** Custom country/doc content */
  customCountryName = "Custom";
  customCountryFlag = "✨";
  customDocLabel = "Passport / Visa";
  customRequirementsText =
    "Plain background\nFace centered\nNo heavy shadows\nNo filters\nLook straight";

  selectedCountry = computed(() => {
    const found = this.COUNTRIES.find((c) => c.id === this.countryId);
    return found ?? this.COUNTRIES[0] ?? this.makeFallbackCountry();
  });

  selectedDoc = computed(() => {
    const c = this.selectedCountry();
    const found = c.docs.find((d) => d.id === this.docId);
    return found ?? c.docs[0];
  });

  requirementsList = computed(() => {
    const d = this.selectedDoc();
    return Array.isArray(d.requirements) ? d.requirements : [];
  });

  /* ---------------- UI state ---------------- */
  srcUrl: string | null = null;
  outUrl: string | null = null;
  outFile: File | null = null;

  busy = false;
  toast = "";
  error = "";

  isDrag = false;
  showHelp = false;

  /* ---------------- Cropper ---------------- */
  cropper: Cropper | null = null;

  zoomEnabled = false;
  zoomFactor = 1;
  rotateDeg = 0;
  showGrid = true;

  /* ---------------- Background ---------------- */
  bgMode: BgMode = "white";
  bgColor = "#ffffff";
  bgImgUrl: string | null = null;
  bgImgEl: HTMLImageElement | null = null;

  /* ---------------- Enhance ---------------- */
  enhanceEnabled = false;
  brightness = 1.0;
  contrast = 1.0;
  saturation = 1.0;
  clarity = 0.0;

  /* ---------------- Output ---------------- */
  outFormat: "image/jpeg" | "image/png" | "image/webp" = "image/jpeg";
  jpegQuality = 0.9;

  sharePayload: SharePayload | null = null;

  async ngOnInit() {
    await this.loadCountriesJson();
    // ensure defaults apply even if JSON missing
    this.applyCountryDefaults();
  }

  ngOnDestroy(): void {
    this.destroyCropper();
    this.revokeUrls();
    this.revokeBgUrl();
  }

  /* ---------------- JSON load (SAFE path + back-compat) ---------------- */
  private async loadCountriesJson() {
    this.COUNTRIES = [this.makeCustomCountry()]; // always include custom

    try {
      // ✅ IMPORTANT: no leading slash (works with baseHref + Vercel)
      const res = await fetch("assets/passport/countries.json", { cache: "no-store" });
      if (!res.ok) throw new Error(`countries.json not found (${res.status})`);

      const raw = await res.json();
      const list = Array.isArray(raw) ? raw : [];

      const normalized: CountrySpecV2[] = [];

      for (const item of list) {
        // V2 format
        if (item?.id && item?.name && Array.isArray(item?.docs)) {
          normalized.push({
            id: String(item.id),
            name: String(item.name),
            flag: item.flag ? String(item.flag) : "",
            docs: (item.docs as any[])
              .filter((d) => d?.id && d?.presetId)
              .map((d) => ({
                id: String(d.id),
                label: String(d.label ?? d.id),
                presetId: String(d.presetId),
                bgDefault: (d.bgDefault as BgMode) ?? "white",
                requirements: Array.isArray(d.requirements) ? d.requirements.map(String) : [],
              })),
          });
          continue;
        }

        // V1 format (back-compat)
        if (item?.id && item?.name && item?.presetId) {
          const v1 = item as CountrySpecV1;
          normalized.push({
            id: String(v1.id),
            name: String(v1.name),
            flag: v1.flag ? String(v1.flag) : "",
            docs: [
              {
                id: "passport",
                label: "Passport",
                presetId: String(v1.presetId),
                bgDefault: (v1.bgDefault as BgMode) ?? "white",
                requirements: Array.isArray(v1.requirements) ? v1.requirements.map(String) : [],
              },
            ],
          });
        }
      }

      if (normalized.length) {
        this.COUNTRIES = [this.makeCustomCountry(), ...normalized];
      }
    } catch {
      // keep Custom only
      this.COUNTRIES = [this.makeCustomCountry()];
    }
  }

  private makeFallbackCountry(): CountrySpecV2 {
    return {
      id: "fallback",
      name: "Fallback",
      flag: "📷",
      docs: [
        {
          id: "passport",
          label: "Passport",
          presetId: this.presetId,
          bgDefault: "white",
          requirements: ["Select preset and upload photo."],
        },
      ],
    };
  }

  private makeCustomCountry(): CountrySpecV2 {
    return {
      id: "custom",
      name: this.customCountryName,
      flag: this.customCountryFlag,
      docs: [
        {
          id: this.docId || "passport",
          label: this.customDocLabel,
          presetId: this.customEnabled ? this.customPresetId : this.presetId,
          bgDefault: this.bgMode,
          requirements: this.customRequirementsText
            .split("\n")
            .map((x) => x.trim())
            .filter(Boolean),
        },
      ],
    };
  }

  /* ---------------- Selectors ---------------- */
  setCountry(id: string) {
    this.countryId = id;

    // reset doc if country changed
    const c = this.COUNTRIES.find((x) => x.id === id);
    if (c?.docs?.length) this.docId = c.docs[0].id;

    this.applyCountryDefaults();
  }

  setDoc(id: string) {
    this.docId = id;
    this.applyCountryDefaults();
  }

  private applyCountryDefaults() {
    const d = this.selectedDoc();

    // Background default from JSON doc
    if (d?.bgDefault) this.bgMode = d.bgDefault;

    // Preset default from JSON doc
    if (d?.presetId) {
      // if doc preset points to custom but custom not enabled -> enable it
      if (d.presetId === this.customPresetId) this.customEnabled = true;
      this.presetId = d.presetId;
    }

    if (this.cropper) {
      const p = this.preset();
      this.cropper.setAspectRatio(p.pxW / p.pxH);
      this.autoFitSmart();
    }

    this.clearOutput();
  }

  /* ---------------- Custom inputs ---------------- */
  onCustomChanged() {
    // keep custom country always first updated
    this.COUNTRIES[0] = this.makeCustomCountry();
    this.countryId = "custom";
    this.applyCountryDefaults();
  }

  onCustomSizeChanged() {
    // ensure px values are valid
    this.customPxW = Math.max(50, Math.round(this.customPxW || 0));
    this.customPxH = Math.max(50, Math.round(this.customPxH || 0));

    if (this.customEnabled) {
      this.presetId = this.customPresetId;
      if (this.cropper) {
        const p = this.preset();
        this.cropper.setAspectRatio(p.pxW / p.pxH);
        this.autoFitSmart();
      }
    }
    this.clearOutput();
    this.onCustomChanged();
  }

  /* ---------------- UI helpers ---------------- */
  presetIcon(id: string) {
    if (id === this.customPresetId) return "✨";
    if (id.startsWith("in_")) return "🇮🇳";
    if (id.startsWith("my_")) return "🇲🇾";
    if (id.startsWith("uae_")) return "🇦🇪";
    if (id.startsWith("sa_")) return "🇸🇦";
    if (id.startsWith("sg_")) return "🇸🇬";
    if (id.startsWith("cn_")) return "🇨🇳";
    if (id.includes("visa")) return "🛂";
    if (id.includes("passport")) return "📘";
    return "📷";
  }

  bgModeLabel() {
    switch (this.bgMode) {
      case "keep": return "Keep";
      case "white": return "White";
      case "blue": return "Light Blue";
      case "color": return "Custom Color";
      case "image": return "Background Image";
    }
  }

  outLabel() {
    return this.outFormat === "image/jpeg" ? "JPG" : this.outFormat === "image/png" ? "PNG" : "WEBP";
  }

  imgFilter() {
    if (!this.enhanceEnabled) return "none";
    const clarityBoost = 1 + this.clarity * 0.15;
    return `brightness(${this.brightness}) contrast(${this.contrast * clarityBoost}) saturate(${this.saturation})`;
  }

  toggleHelp() { this.showHelp = !this.showHelp; }

  /* ---------------- Upload ---------------- */
  openFilePicker() { if (!this.busy) this.fileInput?.nativeElement?.click(); }

  onDropKey(ev: KeyboardEvent) {
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      this.openFilePicker();
    }
  }

  onDragOver(ev: DragEvent) { ev.preventDefault(); this.isDrag = true; }
  onDragLeave(ev: DragEvent) { ev.preventDefault(); this.isDrag = false; }

  onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.isDrag = false;
    const f = ev.dataTransfer?.files?.[0];
    if (f) this.loadFile(f);
  }

  pick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    if (f) this.loadFile(f);
    input.value = "";
  }

  /* ---------------- Preset change ---------------- */
  setPreset(id: string) {
    this.presetId = id;

    if (id === this.customPresetId) this.customEnabled = true;

    if (this.cropper) {
      const p = this.preset();
      this.cropper.setAspectRatio(p.pxW / p.pxH);
      this.autoFitSmart();
      this.clearOutput();
    }

    if (this.countryId === "custom") this.onCustomChanged();
  }

  /* ---------------- Auto-fit (same as before) ---------------- */
  async autoFitNow() {
    if (!this.cropper) return;
    await this.autoFitSmart(true);
  }

  private async autoFitSmart(_force = false) {
    if (!this.cropper) return;

    this.rotateDeg = 0;
    this.zoomFactor = 1;

    (this.cropper as any).options.zoomOnWheel = !!this.zoomEnabled;
    (this.cropper as any).options.zoomOnTouch = !!this.zoomEnabled;

    if (!this.zoomEnabled) this.cropper.zoomTo(1);

    this.fitCropBoxToCanvas();

    const didFace = await this.tryFaceCenter();
    if (!didFace) this.centerCrop();

    this.clearOutput();
  }

  private fitCropBoxToCanvas() {
    if (!this.cropper) return;

    const canvas = this.cropper.getCanvasData();
    const p = this.preset();
    const aspect = p.pxW / p.pxH;

    const pad = 0.06;
    const maxW = canvas.width * (1 - pad * 2);
    const maxH = canvas.height * (1 - pad * 2);

    let w = maxW;
    let h = w / aspect;
    if (h > maxH) { h = maxH; w = h * aspect; }

    const left = canvas.left + (canvas.width - w) / 2;
    const top = canvas.top + (canvas.height - h) / 2;

    this.cropper.setCropBoxData({ left, top, width: w, height: h });
  }

  private async tryFaceCenter(): Promise<boolean> {
    const anyWin = window as any;
    if (!anyWin.FaceDetector || !this.imgEl?.nativeElement || !this.cropper) return false;

    try {
      const detector = new anyWin.FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
      const img = this.imgEl.nativeElement;

      const faces = await detector.detect(img);
      const f = faces?.[0];
      if (!f?.boundingBox) return false;

      const bb = f.boundingBox as DOMRectReadOnly;
      const data = this.cropper.getData(true);

      const fx = bb.x + bb.width / 2;
      const fy = bb.y + bb.height / 2;

      const targetX = fx;
      const targetY = fy - bb.height * 0.15;

      this.cropper.setData({
        x: targetX - data.width / 2,
        y: targetY - data.height / 2,
        width: data.width,
        height: data.height,
      });

      return true;
    } catch {
      return false;
    }
  }

  /* ---------------- Background ---------------- */
  setBgMode(mode: BgMode) {
    this.bgMode = mode;
    this.clearOutput();
    if (this.countryId === "custom") this.onCustomChanged();
  }

  openBgPicker() { if (!this.busy) this.bgInput?.nativeElement?.click(); }

  pickBg(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;

    if (!f.type.startsWith("image/")) {
      this.error = "Please select an image file for background (PNG/JPG/WEBP).";
      input.value = "";
      return;
    }

    this.revokeBgUrl();
    this.bgImgUrl = URL.createObjectURL(f);

    const img = new Image();
    img.onload = () => { this.bgImgEl = img; this.clearOutput(); };
    img.onerror = () => { this.bgImgEl = null; this.error = "Could not load background image."; };
    img.src = this.bgImgUrl;

    input.value = "";
  }

  clearBgImage() {
    this.revokeBgUrl();
    this.bgImgUrl = null;
    this.bgImgEl = null;
    this.clearOutput();
  }

  private revokeBgUrl() { if (this.bgImgUrl?.startsWith("blob:")) URL.revokeObjectURL(this.bgImgUrl); }

  /* ---------------- Enhance ---------------- */
  onEnhanceToggle() { this.clearOutput(); }
  onEnhanceChange() { this.clearOutput(); }

  resetEnhance() {
    this.enhanceEnabled = false;
    this.brightness = 1.0;
    this.contrast = 1.0;
    this.saturation = 1.0;
    this.clarity = 0.0;
    this.clearOutput();
  }

  /* ---------------- Cropper lifecycle ---------------- */
  async loadFile(file: File) {
    this.error = "";
    this.toast = "";
    this.clearOutput();

    if (!file.type.startsWith("image/")) {
      this.error = "Please select an image file (PNG/JPG/WEBP).";
      return;
    }

    this.destroyCropper();
    this.revokeUrls();

    this.zoomEnabled = false;
    this.zoomFactor = 1;
    this.rotateDeg = 0;

    this.srcUrl = URL.createObjectURL(file);
    setTimeout(() => this.initCropper(), 0);
  }

  initCropper() {
    const img = this.imgEl?.nativeElement;
    if (!img) return;

    const p = this.preset();
    const aspect = p.pxW / p.pxH;

    this.cropper = new Cropper(img, {
      viewMode: 1,
      dragMode: "move",
      autoCrop: true,
      autoCropArea: 0.85,
      responsive: true,
      background: false,
      guides: true,
      center: true,
      highlight: true,
      movable: true,
      zoomable: true,
      zoomOnWheel: false,
      zoomOnTouch: false,
      rotatable: true,
      scalable: false,
      aspectRatio: aspect,
      toggleDragModeOnDblclick: false,
      ready: async () => { await this.autoFitSmart(); },
    });
  }

  applyZoomCapability() {
    if (!this.cropper) return;

    (this.cropper as any).options.zoomOnWheel = !!this.zoomEnabled;
    (this.cropper as any).options.zoomOnTouch = !!this.zoomEnabled;

    if (!this.zoomEnabled) {
      this.zoomFactor = 1;
      this.cropper.zoomTo(1);
    }
    this.clearOutput();
  }

  destroyCropper() {
    try { this.cropper?.destroy(); } catch {}
    this.cropper = null;
  }

  revokeUrls() {
    if (this.srcUrl?.startsWith("blob:")) URL.revokeObjectURL(this.srcUrl);
    if (this.outUrl?.startsWith("blob:")) URL.revokeObjectURL(this.outUrl);
    this.srcUrl = null;
    this.outUrl = null;
  }

  resetAll() {
    if (this.busy) return;

    this.destroyCropper();
    this.revokeUrls();

    this.outFile = null;
    this.sharePayload = null;

    this.zoomEnabled = false;
    this.zoomFactor = 1;
    this.rotateDeg = 0;

    this.showHelp = false;
    this.toast = "";
    this.error = "";

    this.resetEnhance();
  }

  /* ---------------- View controls ---------------- */
  fitToScreen() { if (!this.cropper) return; this.zoomFactor = 1; this.cropper.zoomTo(1); this.clearOutput(); }

  centerCrop() {
    if (!this.cropper) return;

    const data = this.cropper.getData(true);
    const imgData = this.cropper.getImageData();
    const cx = imgData.naturalWidth / 2;
    const cy = imgData.naturalHeight / 2;

    this.cropper.setData({
      x: cx - data.width / 2,
      y: cy - data.height / 2,
      width: data.width,
      height: data.height,
    });
  }

  onZoomInput() { if (!this.cropper || !this.zoomEnabled) return; this.cropper.zoomTo(this.zoomFactor); this.clearOutput(); }

  rotateBy(deg: number) { if (!this.cropper) return; this.rotateDeg = (this.rotateDeg + deg) % 360; this.cropper.rotate(deg); this.clearOutput(); }

  onRotateInput() { if (!this.cropper) return; this.cropper.rotateTo(this.rotateDeg); this.clearOutput(); }

  resetView() {
    if (!this.cropper) return;

    this.rotateDeg = 0;
    this.zoomFactor = 1;

    this.cropper.reset();
    const p = this.preset();
    this.cropper.setAspectRatio(p.pxW / p.pxH);

    if (!this.zoomEnabled) {
      (this.cropper as any).options.zoomOnWheel = false;
      (this.cropper as any).options.zoomOnTouch = false;
      this.cropper.zoomTo(1);
    }
    this.clearOutput();
  }

  /* ---------------- Output ---------------- */
  onOutFormatChange() { this.clearOutput(); }

  clearOutput() {
    if (this.outUrl?.startsWith("blob:")) URL.revokeObjectURL(this.outUrl);
    this.outUrl = null;
    this.outFile = null;
    this.sharePayload = null;
    this.toast = "";
  }

  /* ---------------- Export (same as your version) ---------------- */
  async export() {
    if (!this.cropper || this.busy) return;

    this.busy = true;
    this.error = "";
    this.toast = "";

    try {
      const p = this.preset();

      const cropped = this.cropper.getCroppedCanvas({
        width: p.pxW,
        height: p.pxH,
        imageSmoothingEnabled: true,
        imageSmoothingQuality: "high",
      });

      const finalCanvas = document.createElement("canvas");
      finalCanvas.width = p.pxW;
      finalCanvas.height = p.pxH;
      const ctx = finalCanvas.getContext("2d")!;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";

      const forceBg =
        this.bgMode !== "keep" ||
        this.outFormat === "image/jpeg" ||
        this.outFormat === "image/webp";

      if (forceBg) {
        if (this.bgMode === "image" && this.bgImgEl) {
          const bg = this.bgImgEl;
          const cw = finalCanvas.width, ch = finalCanvas.height;
          const ir = bg.width / bg.height;
          const cr = cw / ch;

          let dw = cw, dh = ch, dx = 0, dy = 0;
          if (ir > cr) { dh = ch; dw = ch * ir; dx = (cw - dw) / 2; }
          else { dw = cw; dh = cw / ir; dy = (ch - dh) / 2; }

          ctx.drawImage(bg, dx, dy, dw, dh);
        } else {
          const fill =
            this.bgMode === "blue"
              ? "rgb(210, 230, 255)"
              : this.bgMode === "color"
              ? this.bgColor
              : "rgb(255,255,255)";
          ctx.fillStyle = fill;
          ctx.fillRect(0, 0, finalCanvas.width, finalCanvas.height);
        }
      }

      if (this.enhanceEnabled) {
        const clarityBoost = 1 + this.clarity * 0.15;
        ctx.filter = `brightness(${this.brightness}) contrast(${this.contrast * clarityBoost}) saturate(${this.saturation})`;
      } else {
        ctx.filter = "none";
      }

      ctx.drawImage(cropped, 0, 0);

      if (this.enhanceEnabled && this.clarity > 0.001) {
        this.applyClarity(ctx, finalCanvas.width, finalCanvas.height, this.clarity);
      }

      const blob: Blob = await new Promise((resolve, reject) => {
        finalCanvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("Export failed."))),
          this.outFormat,
          this.outFormat === "image/jpeg" ? this.jpegQuality : undefined
        );
      });

      const ext = this.outFormat === "image/jpeg" ? "jpg" : this.outFormat === "image/png" ? "png" : "webp";
      const safeName = this.preset().id.replace(/[^a-z0-9_-]/gi, "_");
      const fileName = `smartutilities_${safeName}_${p.pxW}x${p.pxH}.${ext}`;

      this.outFile = new File([blob], fileName, { type: this.outFormat });
      this.outUrl = URL.createObjectURL(this.outFile);

      this.sharePayload = {
        title: "Passport / Visa Photo",
        text: `Preset: ${this.preset().label} • Size: ${p.pxW}×${p.pxH}px`,
        url: window.location.href,
        file: this.outFile,
      };

      this.toast = "Export ready. You can download or share now.";
    } catch (e: any) {
      this.error = e?.message ?? "Something went wrong while exporting.";
    } finally {
      this.busy = false;
    }
  }

  private applyClarity(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number) {
    const a = Math.min(1, Math.max(0, amount));
    if (a <= 0) return;

    const tmp = document.createElement("canvas");
    tmp.width = w;
    tmp.height = h;
    const tctx = tmp.getContext("2d")!;
    tctx.drawImage(ctx.canvas, 0, 0);

    tctx.filter = `blur(${(1.2 - a) * 1.2}px)`;
    tctx.drawImage(tmp, 0, 0);
    tctx.filter = "none";

    const orig = ctx.getImageData(0, 0, w, h);
    const blur = tctx.getImageData(0, 0, w, h);

    const od = orig.data;
    const bd = blur.data;
    const strength = 0.6 * a;

    for (let i = 0; i < od.length; i += 4) {
      od[i] = this.clamp(od[i] + (od[i] - bd[i]) * strength);
      od[i + 1] = this.clamp(od[i + 1] + (od[i + 1] - bd[i + 1]) * strength);
      od[i + 2] = this.clamp(od[i + 2] + (od[i + 2] - bd[i + 2] ) * strength);
    }

    ctx.putImageData(orig, 0, 0);
  }

  private clamp(v: number) { return Math.max(0, Math.min(255, v)); }

  downloadExported() {
    if (!this.outFile || this.busy) return;

    const a = document.createElement("a");
    a.href = this.outUrl!;
    a.download = this.outFile.name;
    document.body.appendChild(a);
    a.click();
    a.remove();

    this.toast = "Downloaded.";
    setTimeout(() => (this.toast = ""), 1400);
  }
  // ✅ Manual zoom buttons (template uses these)
zoomIn() {
  if (this.busy) return;

  // If you use a Cropper instance, keep this line
  const c: any = (this as any).cropper;
  if (!c) return;

  // Turn on zoom feature if disabled
  if (!this.zoomEnabled) {
    this.zoomEnabled = true;
    if (typeof (this as any).applyZoomCapability === "function") {
      (this as any).applyZoomCapability();
    }
  }

  // Increase factor + apply
  this.zoomFactor = Math.min(3, Math.round((Number(this.zoomFactor) + 0.1) * 100) / 100);
  if (typeof c.zoomTo === "function") c.zoomTo(this.zoomFactor);
  if (typeof (this as any).clearOutput === "function") (this as any).clearOutput();
}

zoomOut() {
  if (this.busy) return;

  const c: any = (this as any).cropper;
  if (!c) return;

  if (!this.zoomEnabled) {
    this.zoomEnabled = true;
    if (typeof (this as any).applyZoomCapability === "function") {
      (this as any).applyZoomCapability();
    }
  }

  this.zoomFactor = Math.max(0.6, Math.round((Number(this.zoomFactor) - 0.1) * 100) / 100);
  if (typeof c.zoomTo === "function") c.zoomTo(this.zoomFactor);
  if (typeof (this as any).clearOutput === "function") (this as any).clearOutput();
}
}
