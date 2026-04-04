import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  VoiceStudioGenerateRequest,
  VoiceStudioGenerateResponse,
} from '../models/voice-story-studio.models';

@Injectable({
  providedIn: 'root',
})
export class VoiceStoryStudioService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = '/api/voice-story/generate';

  generateAudio(payload: VoiceStudioGenerateRequest): Observable<VoiceStudioGenerateResponse> {
    return this.http.post<VoiceStudioGenerateResponse>(this.endpoint, payload);
  }

  createObjectUrlFromBase64(base64: string, mimeType: string): string {
    const byteCharacters = atob(base64);
    const byteNumbers = new Array(byteCharacters.length);

    for (let i = 0; i < byteCharacters.length; i += 1) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }

    const blob = new Blob([new Uint8Array(byteNumbers)], { type: mimeType });
    return URL.createObjectURL(blob);
  }

  downloadBase64Audio(base64: string, mimeType: string, fileName: string): void {
    const objectUrl = this.createObjectUrlFromBase64(base64, mimeType);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 2000);
  }
}
