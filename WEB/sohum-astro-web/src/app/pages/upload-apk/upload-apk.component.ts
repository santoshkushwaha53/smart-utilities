import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClientModule, HttpEventType } from '@angular/common/http';
import { Router } from '@angular/router';
import { ApkUploadService, ApkInfo } from '../../services/apk-upload.service';

@Component({
  selector: 'app-upload-apk',
  standalone: true,
  imports: [CommonModule, FormsModule, HttpClientModule],
  templateUrl: './upload-apk.component.html',
  styleUrls: ['./upload-apk.component.scss'],
})
export class UploadApkComponent implements OnInit {
  // upload UI state
  selectedFile = signal<File | null>(null);
  uploadProgress = signal<number | null>(null);
  isUploading = signal(false);
  message = signal<string | null>(null);
  error = signal<string | null>(null);

  // current APK on server
  currentApk = signal<ApkInfo | null>(null);
  isLoadingInfo = signal(false);
  isDeleting = signal(false);

  constructor(
    private apkUploadService: ApkUploadService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.loadCurrentApk();
  }

  loadCurrentApk() {
    this.isLoadingInfo.set(true);
    this.apkUploadService.getCurrentApk().subscribe({
      next: info => {
        this.currentApk.set(info);
        this.isLoadingInfo.set(false);
      },
      error: err => {
        console.error(err);
        this.isLoadingInfo.set(false);
      },
    });
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    this.message.set(null);
    this.error.set(null);
    this.uploadProgress.set(null);

    if (file && !file.name.toLowerCase().endsWith('.apk')) {
      this.error.set('Please select a valid .apk file.');
      this.selectedFile.set(null);
      input.value = '';
      return;
    }

    this.selectedFile.set(file);
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();

    this.message.set(null);
    this.error.set(null);
    this.uploadProgress.set(null);

    const file = event.dataTransfer?.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.apk')) {
      this.error.set('Please drop a valid .apk file.');
      return;
    }

    this.selectedFile.set(file);
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
  }

  clearFile() {
    this.selectedFile.set(null);
    this.uploadProgress.set(null);
    this.message.set(null);
    this.error.set(null);
  }

  upload() {
    const file = this.selectedFile();
    if (!file || this.isUploading()) return;

    this.isUploading.set(true);
    this.uploadProgress.set(0);
    this.message.set(null);
    this.error.set(null);

    this.apkUploadService.uploadApk(file).subscribe({
      next: event => {
        if (event.type === HttpEventType.UploadProgress && event.total) {
          const percent = Math.round((100 * event.loaded) / event.total);
          this.uploadProgress.set(percent);
        } else if (event.type === HttpEventType.Response) {
          this.isUploading.set(false);
          this.uploadProgress.set(100);
          this.message.set('APK uploaded successfully.');
          this.selectedFile.set(null);
          this.loadCurrentApk(); // refresh current APK info
        }
      },
      error: err => {
        console.error(err);
        this.isUploading.set(false);
        this.error.set('Failed to upload APK. Please try again.');
      },
    });
  }

  deleteCurrent() {
    if (!this.currentApk() || this.isDeleting()) return;

    this.isDeleting.set(true);
    this.message.set(null);
    this.error.set(null);

    this.apkUploadService.deleteCurrentApk().subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.currentApk.set(null);
        this.message.set('APK deleted successfully.');
      },
      error: err => {
        console.error(err);
        this.isDeleting.set(false);
        this.error.set('Failed to delete APK. Please try again.');
      },
    });
  }

  // back / cancel → dashboard
  goBack() {
    this.router.navigate(['/dashboard']);
  }

  // helper for size display
  sizeMb(bytes: number | undefined | null): string {
    if (!bytes && bytes !== 0) return '-';
    return (bytes / 1024 / 1024).toFixed(2);
  }
}
