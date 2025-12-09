// src/app/services/apk-upload.service.ts
import { Injectable } from '@angular/core';
import { HttpClient, HttpEvent } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export type UploadCategory = 'android-apk' | 'ios-ipa' | 'json-data' | 'image-asset';

export interface ApkInfo {
  fileName: string;
  fileSizeBytes: number;
  uploadedAt?: string;
  downloadUrl?: string; // e.g. "/uploads/android-apk/1234_app.apk"
}

@Injectable({ providedIn: 'root' })
export class ApkUploadService {
  private baseUrl = `${environment.apiBase}/admin/files`;

  constructor(private http: HttpClient) {}

  uploadApk(file: File, category: UploadCategory): Observable<HttpEvent<any>> {
    const formData = new FormData();
    formData.append('file', file);

    return this.http.post<any>(`${this.baseUrl}/upload`, formData, {
      params: { category },
      reportProgress: true,
      observe: 'events',
    });
  }

  getCurrentApk(category: UploadCategory): Observable<ApkInfo | null> {
    return this.http.get<ApkInfo | null>(`${this.baseUrl}/current`, {
      params: { category },
    });
  }

  deleteCurrentApk(category: UploadCategory): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/current`, {
      params: { category },
    });
  }

  // -------- DOWNLOAD URL HELPERS --------

  /** API base is like "http://localhost:4000/api" → we want "http://localhost:4000" */
  private getApiRoot(): string {
    return environment.apiBase.replace(/\/api\/?$/, '');
  }

  /** Build full URL for file download. */
  getFullDownloadUrl(info: ApkInfo | null): string | null {
    if (!info || !info.downloadUrl) return null;

    const url = info.downloadUrl;

    // already absolute (just in case backend ever returns full URL)
    if (url.startsWith('http://') || url.startsWith('https://')) {
      return url;
    }

    // relative → prefix with API root (http://localhost:4000)
    return `${this.getApiRoot()}${url}`;
  }
}
