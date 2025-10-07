import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';

@Component({
  selector: 'app-palm-reading',
  standalone: true,
  imports: [CommonModule, IonicModule],
  templateUrl: './palm-reading.page.html',
  styleUrls: ['./palm-reading.page.scss']
})
export class PalmReadingPage {
  right: string | null = null;
  left: string | null = null;

  loading = false;
  showResult = false as boolean;
  result: {
    summary: string[];
    scores: { love: number; intellect: number; vitality: number; destiny: number };
  } | null = null;

  async capture(side: 'right'|'left') {
    const photo = await Camera.getPhoto({
      quality: 70,
      width: 1200,
      correctOrientation: true,
      resultType: CameraResultType.DataUrl,
      source: CameraSource.Prompt, // offers Camera or Gallery on all platforms
      promptLabelHeader: `Scan ${side} palm`,
      promptLabelPhoto: 'Use photo',
      promptLabelPicture: 'Take photo'
    });

    const dataUrl = photo.dataUrl ?? (photo.base64String ? `data:image/${photo.format};base64,${photo.base64String}` : null);
    if (!dataUrl) return;

    if (side === 'right') this.right = dataUrl;
    else this.left = dataUrl;
  }

  remove(side: 'right'|'left') {
    if (side === 'right') this.right = null;
    else this.left = null;
  }

  get ready() { return !!this.right && !!this.left; }

  async analyze() {
    if (!this.ready) return;
    this.loading = true;

    // ▼ Placeholder on-device “analysis” (deterministic from image length)
    const f = (s: string) => s.length % 100;
    const heart = (f(this.right!) + 2 * f(this.left!)) % 100;     // love / emotions
    const head  = (2 * f(this.right!) + f(this.left!)) % 100;     // intellect
    const life  = (3 * f(this.right!) + f(this.left!)) % 100;     // vitality
    const fate  = (f(this.right!) + 2 * f(this.left!)) % 100;     // destiny

    this.result = {
      summary: this.makeSummary(heart, head, life, fate),
      scores:  { love: heart, intellect: head, vitality: life, destiny: fate }
    };

    this.loading = false;
    this.showResult = true;
  }

  private makeSummary(heart: number, head: number, life: number, fate: number) {
    const bucket = (v: number) => v > 75 ? 'very strong' : v > 55 ? 'strong' : v > 35 ? 'balanced' : v > 20 ? 'subtle' : 'faint';
    return [
      `Heart line appears ${bucket(heart)} → warm connections & relationship flow.`,
      `Head line appears ${bucket(head)} → clarity, planning, and learning pace.`,
      `Life line appears ${bucket(life)} → stamina & lifestyle rhythms.`,
      `Fate line appears ${bucket(fate)} → career flow & purpose direction.`
    ];
  }

  closeResult(){ this.showResult = false; }
}
