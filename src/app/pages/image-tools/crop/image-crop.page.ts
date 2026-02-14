import { CommonModule } from '@angular/common';
import { Component, ElementRef, ViewChild, ViewEncapsulation } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import Cropper from 'cropperjs';

import { ShareWidgetComponent, SharePayload } from '../../../shared/share-widget.component';
import { ImageToolsQuicknavComponent } from '../../../shared/image-tools-quicknav/image-tools-quicknav.component';
type OutFormat = 'image/png' | 'image/jpeg' | 'image/webp';
type AspectKey = 'free' | '1:1' | '4:3' | '16:9' | '3:4' | '9:16';
type Mode = 'crop' | 'move';

@Component({
  standalone: true,
  selector: 'app-image-crop',
  imports: [CommonModule, FormsModule, RouterModule, ShareWidgetComponent,ImageToolsQuicknavComponent],
  templateUrl: './image-crop.page.html',
  styleUrl: './image-crop.page.scss',
  encapsulation: ViewEncapsulation.None,
})
export class ImageCropPage {
  @ViewChild('imgEl', { static: false }) imgEl?: ElementRef<HTMLImageElement>;
  @ViewChild('fileInput', { static: false }) fileInput?: ElementRef<HTMLInputElement>;

  busy = false;
  toast = '';
  error = '';
  isDrag = false;

  file?: File;
  srcUrl: string | null = null;

  outUrl: string | null = null;
  outFile: File | null = null;
  outFilename = '';

  sharePayload: SharePayload = {
    title: 'Crop & Rotate',
    text: 'Edited image from SmartUtilities.',
    url: location.href,
    file: null,
  };

  private cropper?: any;

  outFormat: OutFormat = 'image/jpeg';
  jpegQuality = 0.9;

  aspect: AspectKey = 'free';
  grid = true;

  rotateDeg = 0;

  // Slider zoom: 1 = fit
  zoomFactor = 1;
  private baseRatio = 1;

  private flipX = 1;
  private flipY = 1;

  // ✅ default mode: edit crop (more “standard”)
  mode: Mode = 'crop';

  // ---------- Drop / Browse ----------
  openFilePicker() {
    if (this.srcUrl) return;
    this.fileInput?.nativeElement?.click();
  }

  onDropKey(ev: KeyboardEvent) {
    if (this.srcUrl) return;
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      this.openFilePicker();
    }
  }

  onDragOver(ev: DragEvent) { ev.preventDefault(); this.isDrag = true; }
  onDragLeave(ev: DragEvent) { ev.preventDefault(); this.isDrag = false; }

  async onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.isDrag = false;
    const f = ev.dataTransfer?.files?.[0];
    if (!f || !f.type.startsWith('image/')) return;
    await this.loadFile(f);
  }

  async pick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    await this.loadFile(f);
  }

  // ---------- Reset ----------
  resetAll() {
    this.error = '';
    this.toast = '';
    this.busy = false;

    this.destroyCropper();

    if (this.srcUrl) URL.revokeObjectURL(this.srcUrl);
    if (this.outUrl) URL.revokeObjectURL(this.outUrl);

    this.file = undefined;
    this.srcUrl = null;

    this.outUrl = null;
    this.outFile = null;
    this.outFilename = '';

    this.aspect = 'free';
    this.grid = true;

    this.rotateDeg = 0;
    this.zoomFactor = 1;
    this.baseRatio = 1;

    this.flipX = 1;
    this.flipY = 1;

    this.mode = 'crop';

    this.sharePayload = {
      title: 'Crop & Rotate',
      text: 'Edited image from SmartUtilities.',
      url: location.href,
      file: null,
    };
  }

  clearOutput() {
    this.outFile = null;
    this.outFilename = '';
    this.sharePayload = {
      title: 'Crop & Rotate',
      text: 'Edited image from SmartUtilities.',
      url: location.href,
      file: null,
    };

    if (this.outUrl) {
      URL.revokeObjectURL(this.outUrl);
      this.outUrl = null;
    }
  }

  // ---------- Load ----------
  async loadFile(f: File) {
    this.resetAll();
    this.file = f;
    this.srcUrl = URL.createObjectURL(f);

    if (f.type === 'image/png') this.outFormat = 'image/png';
    else if (f.type === 'image/webp') this.outFormat = 'image/webp';
    else this.outFormat = 'image/jpeg';

    setTimeout(() => this.initCropper(), 0);
    this.toastMsg('Image loaded ✅');
  }

  // ---------- Cropper ----------
  private initCropper() {
    if (!this.imgEl?.nativeElement || !this.srcUrl) return;

    this.destroyCropper();

    const img = this.imgEl.nativeElement;
    const CropperCtor = Cropper as any;

    this.cropper = new CropperCtor(img, {
      responsive: true,
      background: false,
      guides: this.grid,

      // ✅ key fix: standard behavior
      dragMode: this.mode,     // 'crop' or 'move'
      autoCrop: true,
      autoCropArea: 0.7,
      viewMode: 1,

      cropBoxMovable: true,
      cropBoxResizable: true,
      movable: true,
      zoomable: true,
      rotatable: true,
      scalable: true,

      // ✅ make interaction “less slippery”
      toggleDragModeOnDblclick: false,

      ready: () => {
  // ✅ reset to cropper default positioning
  this.cropper?.reset?.();

  // ✅ base ratio but NEVER upscale
  this.baseRatio = this.computeBaseRatioNoUpscale();

  // ✅ apply transforms WITHOUT zooming in
  this.cropper?.rotateTo?.(this.rotateDeg);
  this.cropper?.scaleX?.(this.flipX);
  this.cropper?.scaleY?.(this.flipY);

  // ✅ do NOT auto zoom-in: keep 1x (or fit if image is larger)
  this.zoomFactor = 1;
  this.cropper?.zoomTo?.(this.baseRatio);

  // ✅ smart: only once, don't keep forcing later
  this.centerCropOnce();
},

    } as any);

 setTimeout(() => {
  if (!this.cropper) return;

  // ✅ re-check after layout settles, still no upscale
  this.baseRatio = this.computeBaseRatioNoUpscale();
  this.zoomFactor = 1;

  // ✅ keep same rule: never > 1
  this.cropper?.zoomTo?.(this.baseRatio);
}, 120);

  }

  private destroyCropper() {
    try { this.cropper?.destroy?.(); } catch {}
    this.cropper = undefined;
  }

  private didCenterOnce = false;
  private centerCropOnce() {
    if (!this.cropper || this.didCenterOnce) return;

    const c = this.cropper.getContainerData?.();
    if (!c) return;

    const w = Math.round(c.width * 0.45);
    const h = Math.round(c.height * 0.45);

    this.cropper.setCropBoxData?.({
      left: Math.round((c.width - w) / 2),
      top: Math.round((c.height - h) / 2),
      width: w,
      height: h,
    });

    this.didCenterOnce = true;
  }

  // ---------- UX helpers ----------
  toggleMode() {
    if (!this.cropper) return;

    this.mode = this.mode === 'crop' ? 'move' : 'crop';

    // Cropper has setDragMode
    this.cropper.setDragMode?.(this.mode);

    this.toastMsg(this.mode === 'crop' ? 'Edit Crop mode ✅' : 'Move Image mode ✅');
  }

  cropNow() {
    // This doesn't force anything — it just marks as ready for export/download
    if (!this.cropper) return;
    this.toastMsg('Crop selection ready ✅');
    this.clearOutput();
  }

fitToScreen() {
  if (!this.cropper) return;

  this.cropper.reset?.();
  this.baseRatio = this.computeBaseRatioNoUpscale();
  this.zoomFactor = 1;

  this.cropper.zoomTo?.(this.baseRatio);
}


  recenterCrop() {
    if (!this.cropper) return;

    const c = this.cropper.getContainerData?.();
    if (!c) return;

    const w = Math.round(c.width * 0.45);
    const h = Math.round(c.height * 0.45);

    this.cropper.setCropBoxData?.({
      left: Math.round((c.width - w) / 2),
      top: Math.round((c.height - h) / 2),
      width: w,
      height: h,
    });
  }

  // ---------- Controls ----------
  setAspect(a: AspectKey) {
    this.aspect = a;
    this.clearOutput();
    if (!this.cropper) return;

    const ratio =
      a === 'free' ? NaN :
      a === '1:1' ? 1 :
      a === '4:3' ? 4 / 3 :
      a === '16:9' ? 16 / 9 :
      a === '3:4' ? 3 / 4 :
      9 / 16;

    this.cropper.setAspectRatio?.(ratio);
  }

  toggleGrid() {
    if (!this.srcUrl) return;
    this.clearOutput();

    // Rebuild cropper to apply guides
    setTimeout(() => this.initCropper(), 0);
  }

  rotateBy(delta: number) {
    this.rotateDeg = this.clamp(this.rotateDeg + delta, -180, 180);
    this.onRotateInput();
  }

  onRotateInput() {
    this.clearOutput();
    if (!this.cropper) return;
    this.rotateDeg = this.clamp(this.rotateDeg, -180, 180);
    this.cropper.rotateTo?.(this.rotateDeg);
  }

  onZoomInput() {
    this.clearOutput();
    if (!this.cropper) return;

    this.zoomFactor = this.clamp(this.zoomFactor, 0.5, 3);

    // ✅ smooth zoom: apply in animation frame
    requestAnimationFrame(() => this.applyZoomFactor());
  }
private applyZoomFactor() {
  if (!this.cropper) return;
  const target = this.baseRatio * this.zoomFactor;
  this.cropper.zoomTo?.(target);
}


  flipH() {
    this.clearOutput();
    if (!this.cropper) return;
    this.flipX = this.flipX === 1 ? -1 : 1;
    this.cropper.scaleX?.(this.flipX);
  }

  flipV() {
    this.clearOutput();
    if (!this.cropper) return;
    this.flipY = this.flipY === 1 ? -1 : 1;
    this.cropper.scaleY?.(this.flipY);
  }

  resetView() {
    if (!this.cropper) return;
    this.clearOutput();

    this.rotateDeg = 0;
    this.flipX = 1;
    this.flipY = 1;

    this.cropper.reset?.();

    const imgData = this.cropper.getImageData?.();
    this.baseRatio = imgData?.ratio || 1;

    this.zoomFactor = 1;
    this.applyZoomFactor();

    this.cropper.rotateTo?.(0);
    this.cropper.scaleX?.(1);
    this.cropper.scaleY?.(1);
  }

  // ---------- Export + Download (cropped) ----------
  async export() {
    this.error = '';
    this.toast = '';
    this.clearOutput();

    if (!this.cropper || !this.file) {
      this.error = 'Please choose an image first.';
      return;
    }

    this.busy = true;
    try {
      const { blob, filename } = await this.buildCroppedBlob();
      this.outFilename = filename;
      this.outFile = new File([blob], filename, { type: this.outFormat });

      if (this.outUrl) URL.revokeObjectURL(this.outUrl);
      this.outUrl = URL.createObjectURL(blob);

      this.sharePayload = {
        title: 'Crop & Rotate',
        text: `Edited image ready.`,
        url: location.href,
        file: this.outFile,
      };

      this.toastMsg('Export ready ✅');
    } catch (e: any) {
      this.error = e?.message ? String(e.message) : 'Export failed. Try again.';
    } finally {
      this.busy = false;
    }
  }

  async downloadCropped() {
    this.error = '';
    this.toast = '';

    if (!this.cropper || !this.file) {
      this.error = 'Please choose an image first.';
      return;
    }

    this.busy = true;
    try {
      const { blob, filename } = await this.buildCroppedBlob();

      // download immediately
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      this.toastMsg('Downloaded ✅');
    } catch (e: any) {
      this.error = e?.message ? String(e.message) : 'Download failed. Try again.';
    } finally {
      this.busy = false;
    }
  }

  private async buildCroppedBlob(): Promise<{ blob: Blob; filename: string }> {
    const canvas: HTMLCanvasElement | null =
      this.cropper.getCroppedCanvas?.({
        imageSmoothingEnabled: true,
        imageSmoothingQuality: 'high',
        fillColor: this.outFormat === 'image/jpeg' ? '#ffffff' : undefined,
      });

    if (!canvas) throw new Error('Export not supported.');

    const blob: Blob = await new Promise((resolve, reject) => {
      const q = this.outFormat === 'image/jpeg' ? this.clamp01(this.jpegQuality) : undefined;
      canvas.toBlob(
        b => (b ? resolve(b) : reject(new Error('Export failed'))),
        this.outFormat,
        q
      );
    });

    const ext = this.outFormat === 'image/png' ? 'png' : this.outFormat === 'image/webp' ? 'webp' : 'jpg';
    const base = this.file?.name ? this.file.name.replace(/\.[^/.]+$/, '') : 'edited';
    const filename = `${base}-cropped.${ext}`;

    return { blob, filename };
  }

  // ---------- Helpers ----------
  private toastMsg(msg: string) {
    this.toast = msg;
    window.clearTimeout((this as any)._toastT);
    (this as any)._toastT = window.setTimeout(() => (this.toast = ''), 1600);
  }

  private clamp(v: number, min: number, max: number): number {
    if (!Number.isFinite(v)) return min;
    return Math.max(min, Math.min(max, v));
  }

  private clamp01(v: any): number {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0.9;
    return Math.max(0, Math.min(1, n));
  }
  private computeBaseRatioNoUpscale(): number {
  const imgData = this.cropper?.getImageData?.();
  const r = imgData?.ratio || 1;
  // ✅ IMPORTANT: never auto-zoom larger than 1x
  return Math.min(r, 1);
}

}
