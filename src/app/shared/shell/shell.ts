import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { HeaderComponent } from '../header/header';
import { FooterComponent } from '../footer/footer';
import { SocialFloatComponent } from '../social-float/social-float';
import { CommonModule } from '@angular/common';
import { AdsenseComponent } from '../../shared/adsense/adsense.component';

@Component({
  standalone: true,
  selector: 'app-shell',
  imports: [
    RouterOutlet,
    HeaderComponent,
    FooterComponent,
    SocialFloatComponent,
    AdsenseComponent,CommonModule
  ],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class ShellComponent {

  // ✅ Master switch
  adsEnabled = true;

  // ✅ Show rails only if you really want them
  showSideAds = false;

  // ✅ Bottom ad enabled
  showBottomAd = true;

  // ✅ AdSense IDs (replace with real)
  adClient = 'ca-pub-XXXXXXXXXXXXXXX';

  bottomSlot = '1234567890';
  leftSlot   = '1111111111';
  rightSlot  = '2222222222';

  // ✅ This becomes true only if AdSense actually injects an iframe
  bottomAdFilled = false;

  get hasSideAds(): boolean {
    return this.adsEnabled && this.showSideAds && !!this.leftSlot && !!this.rightSlot;
  }

  get hasBottomAd(): boolean {
    return this.adsEnabled && this.showBottomAd && !!this.bottomSlot;
  }
}
