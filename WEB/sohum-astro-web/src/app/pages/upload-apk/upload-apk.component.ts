import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClientModule, HttpEventType } from '@angular/common/http';
import { Router } from '@angular/router';
import { ApkUploadService, ApkInfo, UploadCategory } from '../../services/apk-upload.service';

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

  // current file on server
  currentApk = signal<ApkInfo | null>(null);
  isLoadingInfo = signal(false);
  isDeleting = signal(false);

  // ===== NEW: file type handling =====
  selectedType: UploadCategory = 'android-apk';

  readonly fileTypeOptions: {
    value: UploadCategory;
    label: string;
    title: string;
    subtitle: string;
    hint: string;
    accept: string;
    allowedText: string;
    uploadButton: string;
    deleteButton: string;
  }[] = [
    {
      value: 'android-apk',
      label: 'Android App (.apk)',
      title: 'Upload Android APK',
      subtitle: 'Upload the latest Android build so users can download it.',
      hint: 'Used by Android users to install the app manually.',
      accept: '.apk',
      allowedText: '.apk',
      uploadButton: 'Upload Android APK',
      deleteButton: 'Delete Android APK',
    },
    {
      value: 'ios-ipa',
      label: 'iOS App (.ipa)',
      title: 'Upload iOS IPA',
      subtitle: 'Upload the latest iOS build (.ipa) for internal distribution.',
      hint: 'Typically used for enterprise / internal iOS testing.',
      accept: '.ipa',
      allowedText: '.ipa',
      uploadButton: 'Upload iOS IPA',
      deleteButton: 'Delete iOS IPA',
    },
    {
      value: 'json-data',
      label: 'JSON Config (.json)',
      title: 'Upload JSON Config',
      subtitle: 'Upload configuration or data JSON files used by the app.',
      hint: 'Example: feature flags, config JSON, static data.',
      accept: '.json',
      allowedText: '.json',
      uploadButton: 'Upload JSON file',
      deleteButton: 'Delete JSON file',
    },
    {
      value: 'image-asset',
      label: 'Image Asset (png/jpg/webp/svg)',
      title: 'Upload Image Assets',
      subtitle: 'Upload images used in the app (icons, banners, splash, etc.).',
      hint: 'Supported: .png, .jpg, .jpeg, .webp, .svg',
      accept: 'image/*',
      allowedText: '.png, .jpg, .jpeg, .webp, .svg',
      uploadButton: 'Upload Image',
      deleteButton: 'Delete Image',
    },
  ];

  constructor(
    private apkUploadService: ApkUploadService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.loadCurrentApk();
  }

  // ===== Helpers for selected type meta =====
  private getSelectedMeta() {
    return this.fileTypeOptions.find((o) => o.value === this.selectedType)!;
  }

  getTitleForSelectedType(): string {
    return this.getSelectedMeta().title;
  }

  getSubtitleForSelectedType(): string {
    return this.getSelectedMeta().subtitle;
  }

  getTypeHint(): string {
    return this.getSelectedMeta().hint;
  }

  getAcceptForSelectedType(): string {
    return this.getSelectedMeta().accept;
  }

  getAllowedExtensionsText(): string {
    return this.getSelectedMeta().allowedText;
  }

  getUploadButtonText(): string {
    return this.getSelectedMeta().uploadButton;
  }

  getDeleteButtonText(): string {
    return this.getSelectedMeta().deleteButton;
  }

  getLabelForSelectedType(): string {
    return this.getSelectedMeta().label;
  }

  onTypeChanged() {
    // clear any selected file & messages when changing type
    this.clearFile();
    this.loadCurrentApk();
  }

  // ===== Load / Get current file by type =====
  loadCurrentApk() {
    this.isLoadingInfo.set(true);
    this.apkUploadService.getCurrentApk(this.selectedType).subscribe({
      next: (info) => {
        this.currentApk.set(info);
        this.isLoadingInfo.set(false);
      },
      error: (err) => {
        console.error(err);
        this.currentApk.set(null);
        this.isLoadingInfo.set(false);
      },
    });
  }

  // ===== File selection + validation =====
  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    this.message.set(null);
    this.error.set(null);
    this.uploadProgress.set(null);

    if (file && !this.isValidFileForCurrentType(file)) {
      this.error.set(this.getInvalidFileMessage());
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

    if (!this.isValidFileForCurrentType(file)) {
      this.error.set(this.getInvalidFileMessage());
      return;
    }

    this.selectedFile.set(file);
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
  }

  private isValidFileForCurrentType(file: File): boolean {
    const name = file.name.toLowerCase();

    switch (this.selectedType) {
      case 'android-apk':
        return name.endsWith('.apk');
      case 'ios-ipa':
        return name.endsWith('.ipa');
      case 'json-data':
        return name.endsWith('.json');
      case 'image-asset':
        return (
          name.endsWith('.png') ||
          name.endsWith('.jpg') ||
          name.endsWith('.jpeg') ||
          name.endsWith('.webp') ||
          name.endsWith('.svg')
        );
      default:
        return false;
    }
  }

  private getInvalidFileMessage(): string {
    switch (this.selectedType) {
      case 'android-apk':
        return 'Please select a valid Android .apk file.';
      case 'ios-ipa':
        return 'Please select a valid iOS .ipa file.';
      case 'json-data':
        return 'Please select a valid .json file.';
      case 'image-asset':
        return 'Please select a valid image file (.png, .jpg, .jpeg, .webp, .svg).';
      default:
        return 'Invalid file for selected type.';
    }
  }

  clearFile() {
    this.selectedFile.set(null);
    this.uploadProgress.set(null);
    this.message.set(null);
    this.error.set(null);
  }

  // ===== Upload / Delete =====
  upload() {
    const file = this.selectedFile();
    if (!file || this.isUploading()) return;

    this.isUploading.set(true);
    this.uploadProgress.set(0);
    this.message.set(null);
    this.error.set(null);

    this.apkUploadService.uploadApk(file, this.selectedType).subscribe({
      next: (event) => {
        if (event.type === HttpEventType.UploadProgress && event.total) {
          const percent = Math.round((100 * event.loaded) / event.total);
          this.uploadProgress.set(percent);
        } else if (event.type === HttpEventType.Response) {
          this.isUploading.set(false);
          this.uploadProgress.set(100);
          this.message.set('File uploaded successfully.');
          this.selectedFile.set(null);
          this.loadCurrentApk(); // refresh current file info
        }
      },
      error: (err) => {
        console.error(err);
        this.isUploading.set(false);
        this.error.set('Failed to upload file. Please try again.');
      },
    });
  }

  deleteCurrent() {
    if (!this.currentApk() || this.isDeleting()) return;

    this.isDeleting.set(true);
    this.message.set(null);
    this.error.set(null);

    this.apkUploadService.deleteCurrentApk(this.selectedType).subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.currentApk.set(null);
        this.message.set('File deleted successfully.');
      },
      error: (err) => {
        console.error(err);
        this.isDeleting.set(false);
        this.error.set('Failed to delete file. Please try again.');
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
