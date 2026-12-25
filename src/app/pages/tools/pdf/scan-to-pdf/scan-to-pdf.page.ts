/// <reference lib="dom" />

import { CommonModule } from '@angular/common';
import { Component, ElementRef, OnDestroy, ViewChild, signal } from '@angular/core';
import { RouterModule } from '@angular/router';
import { PDFDocument } from 'pdf-lib';

interface ImageItem { id: string; name: string; dataUrl: string; size: number; }

const uid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);

@Component({
  standalone: true,
  selector: 'app-scan-to-pdf',
  imports: [CommonModule, RouterModule],
  templateUrl: './scan-to-pdf.page.html',
  styleUrls: ['./scan-to-pdf.page.scss'],
})
export class ScanToPdfPage implements OnDestroy {
  @ViewChild('videoEl') videoEl?: ElementRef<HTMLVideoElement>;

  images = signal<ImageItem[]>([]);
  busy = signal(false);
  done = signal(false);
  error = signal('');
  progressPct = signal(0);
  statusText = signal('');
  showCamera = signal(false);
  cameraStream = signal<MediaStream | null>(null);

  private outBlob: Blob | null = null;

  prettyBytes(b: number): string {
    if (b < 1024) return b + 'B';
    if (b < 1048576) return (b / 1024).toFixed(1) + 'KB';
    return (b / 1048576).toFixed(1) + 'MB';
  }

  totalSize() { return this.images().reduce((a, i) => a + i.size, 0); }

  onDragOver(ev: DragEvent) { ev.preventDefault(); ev.stopPropagation(); }
  onDrop(ev: DragEvent) {
    ev.preventDefault(); ev.stopPropagation();
    const files = ev.dataTransfer?.files;
    if (files?.length) this.loadImages(Array.from(files));
  }

  onPick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    // input.files is a live FileList tied to the input: resetting input.value
    // immediately clears it too, so snapshot the files into a plain array first.
    const files = input.files ? Array.from(input.files) : [];
    input.value = '';
    if (files.length) this.loadImages(files);
  }

  loadImages(files: File[]) {
    for (const f of files) {
      if (!f.type.startsWith('image/')) continue;
      const reader = new FileReader();
      reader.onload = (e) => {
        this.images.update(imgs => [...imgs, { id: uid(), name: f.name, dataUrl: e.target!.result as string, size: f.size }]);
      };
      reader.readAsDataURL(f);
    }
    this.done.set(false);
    this.outBlob = null;
  }

  removeImage(id: string) {
    this.images.update(imgs => imgs.filter(i => i.id !== id));
  }

  moveUp(index: number) {
    if (index === 0) return;
    this.images.update(imgs => {
      const arr = [...imgs];
      [arr[index - 1], arr[index]] = [arr[index], arr[index - 1]];
      return arr;
    });
  }

  moveDown(index: number) {
    const imgs = this.images();
    if (index >= imgs.length - 1) return;
    this.images.update(arr => {
      const a = [...arr];
      [a[index], a[index + 1]] = [a[index + 1], a[index]];
      return a;
    });
  }

  async openCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      this.cameraStream.set(stream);
      this.showCamera.set(true);
      setTimeout(() => {
        if (this.videoEl?.nativeElement) {
          this.videoEl.nativeElement.srcObject = stream;
        }
      }, 100);
    } catch (err: any) {
      this.error.set('Camera access denied: ' + (err?.message || err));
    }
  }

  captureFrame() {
    const video = this.videoEl?.nativeElement;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(video, 0, 0);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    const name = `capture-${Date.now()}.jpg`;
    this.images.update(imgs => [...imgs, { id: uid(), name, dataUrl, size: Math.round(dataUrl.length * 0.75) }]);
    this.done.set(false);
    this.outBlob = null;
  }

  stopCamera() {
    const stream = this.cameraStream();
    if (stream) stream.getTracks().forEach(t => t.stop());
    this.cameraStream.set(null);
    this.showCamera.set(false);
  }

  async convert() {
    if (!this.images().length || this.busy()) return;
    this.busy.set(true);
    this.done.set(false);
    this.error.set('');
    this.progressPct.set(0);
    this.statusText.set('Building PDF…');

    try {
      const pdfDoc = await PDFDocument.create();
      const imgs = this.images();

      for (let i = 0; i < imgs.length; i++) {
        this.progressPct.set(Math.round((i / imgs.length) * 90));
        this.statusText.set(`Embedding image ${i + 1} of ${imgs.length}…`);
        await new Promise(r => setTimeout(r, 0));

        const dataUrl = imgs[i].dataUrl;
        const bytes = this.dataUrlToBytes(dataUrl);
        let embeddedImage;
        if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) {
          embeddedImage = await pdfDoc.embedJpg(bytes);
        } else {
          embeddedImage = await pdfDoc.embedPng(bytes);
        }

        const page = pdfDoc.addPage([embeddedImage.width, embeddedImage.height]);
        page.drawImage(embeddedImage, { x: 0, y: 0, width: embeddedImage.width, height: embeddedImage.height });
      }

      this.progressPct.set(95);
      this.statusText.set('Saving…');
      await new Promise(r => setTimeout(r, 20));
      const pdfBytes = await pdfDoc.save();
      this.outBlob = new Blob([pdfBytes], { type: 'application/pdf' });
      this.progressPct.set(100);
      this.done.set(true);
    } catch (err: any) {
      this.error.set('Conversion failed: ' + (err?.message || err));
    } finally {
      this.busy.set(false);
    }
  }

  private dataUrlToBytes(dataUrl: string): Uint8Array {
    const base64 = dataUrl.split(',')[1];
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  download() {
    if (!this.outBlob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(this.outBlob);
    a.download = `scan-${Date.now()}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  reset() {
    this.images.set([]);
    this.done.set(false);
    this.error.set('');
    this.progressPct.set(0);
    this.statusText.set('');
    this.outBlob = null;
    this.stopCamera();
  }

  closeModal() { if (this.done()) this.busy.set(false); }

  ngOnDestroy() { this.stopCamera(); }
}
