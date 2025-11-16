import { Injectable } from '@angular/core';
import {
  HttpClient,
  HttpEvent,
  HttpRequest,
} from '@angular/common/http';
import { Observable } from 'rxjs';

// 👇 exported so the component can `import { ApkInfo } ...`
export interface ApkInfo {
  fileName: string;
  fileSizeBytes: number;
  uploadedAt?: string;   // ISO timestamp from backend (optional)
  downloadUrl?: string;  // e.g. "/upload/app-release.apk"
}

@Injectable({
  providedIn: 'root',
})
export class ApkUploadService {
  // adjust this if your backend endpoint is different
  private readonly baseUrl = '/api/admin/upload-apk';

  constructor(private http: HttpClient) {}

  // POST: upload APK
  uploadApk(file: File): Observable<HttpEvent<any>> {
    const formData = new FormData();
    formData.append('file', file);

    const req = new HttpRequest('POST', this.baseUrl, formData, {
      reportProgress: true,
    });

    return this.http.request(req);
  }

  // GET: current APK info (name, size, uploadedAt, downloadUrl)
  getCurrentApk(): Observable<ApkInfo | null> {
    return this.http.get<ApkInfo | null>(this.baseUrl);
  }

  // DELETE: current APK
  deleteCurrentApk(): Observable<void> {
    return this.http.delete<void>(this.baseUrl);
  }
}
