import { CommonModule } from "@angular/common";
import { Component, ElementRef, ViewChild, signal, computed, OnDestroy } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import Cropper from "cropperjs";

// If you already have ShareWidgetComponent used elsewhere, keep same import path as your project.
import { ShareWidgetComponent, SharePayload } from "../../../shared/share-widget.component";

type BgMode = "keep" | "white" | "blue";

type Preset = {
  id: string;
  label: string;
  mmW: number;
  mmH: number;
  pxW: number;
  pxH: number;
  note?: string;
};

@Component({
  standalone: true,
  selector: "app-passport-photo",
  imports: [CommonModule, FormsModule, RouterLink, ShareWidgetComponent],
  templateUrl: "./passport-photo.page.html",
  styleUrl: "./passport-photo.page.scss",
})
export class PassportPhotoPage implements OnDestroy {
  @ViewChild("fileInput") fileInput!: ElementRef<HTMLInputElement>;
  @ViewChild("imgEl") imgEl!: ElementRef<HTMLImageElement>;

  // ✅ Common passport/photo presets (px values chosen for good print clarity)
  // Tip: You can adjust these later if your target users demand specific portal sizes.
  PRESETS: Preset[] = [
    // India passport commonly 35x45mm. Pixels here are ~300 DPI equivalent-ish use.
    { id: "in_passport_35x45", label: "India Passport (35×45 mm)", mmW: 35, mmH: 45, pxW: 413, pxH: 531 },
    // Very common "passport photo" format for many use cases in India
    { id: "in_passport_2x2", label: "Passport (2×2 inch)", mmW: 51, mmH: 51, pxW: 600, pxH: 600 },
    // US visa / many overseas: 2x2 inch square
    { id: "us_visa_2x2", label: "US Visa (2×2 inch)", mmW: 51, mmH: 51, pxW: 600, pxH: 600 },
    // Simple “ID / registry” portrait (3.5x4.5 cm)
    { id: "registry_35x45", label: "Registry / ID (35×45 mm)", mmW: 35, mmH: 45, pxW: 413, pxH: 531 },
    // Some exam portals ask 200x230-ish; providing a common small digital option
    { id: "exam_200x230", label: "Exam Form (200×230 px)", mmW: 0, mmH: 0, pxW: 200, pxH: 230, note: "Digital upload size" },
  ];

  presetId = this.PRESETS[0].id;
  preset = computed(() => this.PRESETS.find((p) => p.id === this.presetId) ?? this.PRESETS[0]);

  // UI
  srcUrl: string | null = null;
  outUrl: string | null = null;
  outFile: File | null = null;

  busy = false;
  toast = "";
  error = "";

  isDrag = false;
  showHelp = false;

  // Cropper controls
  cropper: Cropper | null = null;
  zoomFactor = 1;
  rotateDeg = 0;

  showGrid = true;

  // Output
  bgMode: BgMode = "white";
  outFormat: "image/jpeg" | "image/png" | "image/webp" = "image/jpeg";
  jpegQuality = 0.9;

  // Share payload (same pattern as your other tools)
  sharePayload: SharePayload | null = null;

  ngOnDestroy(): void {
    this.destroyCropper();
    this.revokeUrls();
  }

  toggleHelp() {
    this.showHelp = !this.showHelp;
  }

  openFilePicker() {
    if (this.busy) return;
    this.fileInput?.nativeElement?.click();
  }

  onDropKey(ev: KeyboardEvent) {
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      this.openFilePicker();
    }
  }

  onDragOver(ev: DragEvent) {
    ev.preventDefault();
    this.isDrag = true;
  }
  onDragLeave(ev: DragEvent) {
    ev.preventDefault();
    this.isDrag = false;
  }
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

  setPreset(id: string) {
    this.presetId = id;
    // update aspect ratio on cropper if loaded
    if (this.cropper) {
      const p = this.preset();
      const aspect = p.pxW / p.pxH;
      this.cropper.setAspectRatio(aspect);
      // keep crop nicely centered after change
      this.centerCrop();
      this.clearOutput();
    }
  }

  setBgMode(mode: BgMode) {
    this.bgMode = mode;
    this.clearOutput();
  }

  bgModeLabel() {
    return this.bgMode === "keep" ? "Keep" : this.bgMode === "white" ? "White" : "Light Blue";
  }

  outLabel() {
    return this.outFormat === "image/jpeg" ? "JPG" : this.outFormat === "image/png" ? "PNG" : "WEBP";
  }

  toggleGrid() {
    // Cropper grid lines are shown by default via dashed lines; we emulate "grid on/off"
    // by toggling a CSS class on the editor container.
    const el = this.imgEl?.nativeElement?.closest(".editor");
    if (el) el.classList.toggle("gridOff", !this.showGrid);
  }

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

    this.srcUrl = URL.createObjectURL(file);

    // Wait for image render
    setTimeout(() => this.initCropper(), 0);
  }

  initCropper() {
    const img = this.imgEl?.nativeElement;
    if (!img) return;

    const p = this.preset();
    const aspect = p.pxW / p.pxH;

    // Prevent "auto zoom too big" feeling: we use viewMode 1 and autoCropArea ~0.9
    this.cropper = new Cropper(img, {
      viewMode: 1,
      dragMode: "move",
      autoCrop: true,
      autoCropArea: 0.9,
      responsive: true,
      background: false,
      guides: true,
      center: true,
      highlight: true,
      movable: true,
      zoomable: true,
      rotatable: true,
      scalable: false,
      aspectRatio: aspect,
      toggleDragModeOnDblclick: false,
      ready: () => {
        this.fitToScreen();
        this.centerCrop();
        this.toggleGrid(); // apply current grid setting
      },
    });
  }

  destroyCropper() {
    try {
      this.cropper?.destroy();
    } catch {}
    this.cropper = null;
  }

  revokeUrls() {
    // only revoke object URLs we created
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
    this.zoomFactor = 1;
    this.rotateDeg = 0;
    this.toast = "";
    this.error = "";
    this.showHelp = false;
  }

  fitToScreen() {
    if (!this.cropper) return;
    // Reset zoom to a comfortable “fit” feeling
    this.cropper.zoomTo(1);
    this.zoomFactor = 1;
  }

  centerCrop() {
    if (!this.cropper) return;
    const data = this.cropper.getData(true);
    const imgData = this.cropper.getImageData();
    // Center crop box roughly within the image
    const cx = imgData.naturalWidth / 2;
    const cy = imgData.naturalHeight / 2;
    this.cropper.setData({
      x: cx - data.width / 2,
      y: cy - data.height / 2,
      width: data.width,
      height: data.height,
    });
  }

  onZoomInput() {
    if (!this.cropper) return;
    // zoomTo expects ratio relative; good enough for UI
    this.cropper.zoomTo(this.zoomFactor);
    this.clearOutput();
  }

  rotateBy(deg: number) {
    if (!this.cropper) return;
    this.rotateDeg = (this.rotateDeg + deg) % 360;
    this.cropper.rotate(deg);
    this.clearOutput();
  }

  onRotateInput() {
    if (!this.cropper) return;
    // set absolute rotate by resetting then applying
    this.cropper.rotateTo(this.rotateDeg);
    this.clearOutput();
  }

  resetView() {
    if (!this.cropper) return;
    this.rotateDeg = 0;
    this.zoomFactor = 1;
    this.cropper.reset();
    // re-apply aspect ratio
    const p = this.preset();
    this.cropper.setAspectRatio(p.pxW / p.pxH);
    this.clearOutput();
  }

  clearOutput() {
    if (this.outUrl?.startsWith("blob:")) URL.revokeObjectURL(this.outUrl);
    this.outUrl = null;
    this.outFile = null;
    this.sharePayload = null;
    this.toast = "";
  }

  async export() {
    if (!this.cropper || this.busy) return;

    this.busy = true;
    this.error = "";
    this.toast = "";
    try {
      const p = this.preset();

      // Always export EXACT size based on preset pxW/pxH
      const cropped = this.cropper.getCroppedCanvas({
        width: p.pxW,
        height: p.pxH,
        imageSmoothingEnabled: true,
        imageSmoothingQuality: "high",
      });

      // Background fill (behind)
      const finalCanvas = document.createElement("canvas");
      finalCanvas.width = p.pxW;
      finalCanvas.height = p.pxH;
      const ctx = finalCanvas.getContext("2d")!;

      // If PNG with transparency and bgMode is keep, we keep transparent.
      // Otherwise we fill background.
      const needsBgFill =
        this.bgMode !== "keep" ||
        this.outFormat === "image/jpeg" ||
        this.outFormat === "image/webp";

      if (needsBgFill) {
        const fill =
          this.bgMode === "blue"
            ? "rgb(210, 230, 255)" // light blue
            : "rgb(255,255,255)"; // white default
        ctx.fillStyle = fill;
        ctx.fillRect(0, 0, finalCanvas.width, finalCanvas.height);
      }

      // Draw cropped image on top
      ctx.drawImage(cropped, 0, 0);

      const blob: Blob = await new Promise((resolve, reject) => {
        finalCanvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("Export failed."))),
          this.outFormat,
          this.outFormat === "image/jpeg" ? this.jpegQuality : undefined
        );
      });

      const ext =
        this.outFormat === "image/jpeg" ? "jpg" : this.outFormat === "image/png" ? "png" : "webp";

      const safeName = this.preset().id.replace(/[^a-z0-9_-]/gi, "_");
      const fileName = `smartutilities_${safeName}_${p.pxW}x${p.pxH}.${ext}`;

      this.outFile = new File([blob], fileName, { type: this.outFormat });
      this.outUrl = URL.createObjectURL(this.outFile);

      this.sharePayload = {
  title: "Passport / ID Photo",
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
}
