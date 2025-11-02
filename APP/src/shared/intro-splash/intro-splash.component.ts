// src/shared/intro-splash/intro-splash.component.ts
import { Component, EventEmitter, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LottieComponent, AnimationOptions } from 'ngx-lottie';

@Component({
  selector: 'app-intro-splash',
  standalone: true,
  imports: [CommonModule, LottieComponent], // ⬅️ not LottieModule
  template: `
  <div class="intro-overlay" [class.fade-out]="done">
    <div class="intro-center">
      <ng-lottie
        *ngIf="useLottie"
        [options]="lottieOpts"
        (animationCreated)="onCreated($event)"
        (complete)="onComplete()">
      </ng-lottie>

      <div *ngIf="!useLottie" class="chakra-fallback">
        <div class="ring outer"></div>
        <div class="ring mid"></div>
        <div class="ring inner"></div>
        <div class="brand">SOHUM<span>ASTRO</span>AI</div>
      </div>
    </div>
  </div>
  `,
  styleUrls: ['./intro-splash.component.scss']
})
export class IntroSplashComponent {
  @Output() finished = new EventEmitter<void>();

  useLottie = true;
  done = false;

  lottieOpts: AnimationOptions = {
    path: 'assets/lottie/sohum-horoscope-intro.json',
    loop: false,
    autoplay: true,
    renderer: 'svg'
  };

  onCreated(_: any) {}
  onComplete() {
    this.done = true;
    setTimeout(() => this.finished.emit(), 180);
  }
}
