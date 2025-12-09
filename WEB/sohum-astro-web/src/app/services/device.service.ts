import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class DeviceService {

  isMobileBrowser(): boolean {
    return /Android|iPhone|iPad|iPod|Opera Mini|IEMobile|Mobile/i.test(
      navigator.userAgent
    );
  }

  isDesktopBrowser(): boolean {
    return !this.isMobileBrowser();
  }

  isInMobileApp(): boolean {
    return /Capacitor|cordova|ionic/i.test(navigator.userAgent);
  }

  isPWA(): boolean {
    return window.matchMedia('(display-mode: standalone)').matches ||
           (window.navigator as any).standalone === true;
  }

  getPlatformType(): string {
    if (this.isInMobileApp()) return 'mobile-app';
    if (this.isPWA()) return 'pwa';
    if (this.isMobileBrowser()) return 'mobile-browser';
    return 'desktop-browser';
  }
}
