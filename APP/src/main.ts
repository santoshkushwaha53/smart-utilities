// src/main.ts
import { importProvidersFrom, APP_INITIALIZER, isDevMode } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';

import { provideIonicAngular } from '@ionic/angular/standalone';
import { IonicStorageModule } from '@ionic/storage-angular';

import { AppComponent } from './app/app.component';
import { routes } from './app/app.routes';
import 'swiper/element/bundle';
import { AuthSessionService } from './app/services/auth-session.service';
import { authInterceptor } from './app/services/auth.interceptor';
import { environment } from './environments/environment';

// ✅ NEW: service worker provider for the application builder
import { provideServiceWorker } from '@angular/service-worker';

// ✅ Keep your custom memory driver exactly as you had it
import { defineMemoryDriver, MEMORY_DRIVER_NAME } from './app/services/memory-driver';

// (keep your service imports even if not used here)
import { StorageInitService } from './app/services/storage-init.service';
import { provideLottieOptions } from 'ngx-lottie';
import player from 'lottie-web';
// Optional: old initializer example left here if needed later
// function initStorageFactory(storageInit: StorageInitService) {
//   return () => storageInit.init();
// }
// main.ts
import { addIcons } from 'ionicons';
import {
  refreshOutline, speedometerOutline, trendingUpOutline,
  radioButtonOnOutline, timeOutline, filterOutline, barChartOutline, downloadOutline, arrowUpCircle,
  arrowUpCircleOutline,
  close,
  closeOutline,
  sunnyOutline,
  moonOutline,
} from 'ionicons/icons';
import { registerAppIcons } from './app/icon.registry';
import { cosmicLoaderInterceptor } from './shared/cosmic-loader/cosmic-loader.interceptor';

registerAppIcons();
addIcons({
  'refresh-outline': refreshOutline,
  'close-outline': closeOutline,
  'speedometer-outline': speedometerOutline,
  'trending-up-outline': trendingUpOutline,
  'radio-button-on-outline': radioButtonOnOutline,
  'time-outline': timeOutline,
  'filter-outline': filterOutline,
  'bar-chart-outline': barChartOutline,
  'download-outline': downloadOutline,
   arrowUpCircle,
  arrowUpCircleOutline,
  close,
  closeOutline,
  sunnyOutline,
  moonOutline,
});

(async () => {
  // Define custom memory driver so Ionic Storage can use it during bootstrap
  try {
    await defineMemoryDriver();
  } catch (e) {
    // ignore; if it's already defined this will no-op
    console.warn('[Storage] defineMemoryDriver warning:', e);
  }

  // In dev, make sure no SW is registered to avoid caching confusion
  if (!environment.production && 'serviceWorker' in navigator) {
    const regs = await navigator.serviceWorker.getRegistrations();
    regs.forEach(r => r.unregister());
  }

  await bootstrapApplication(AppComponent, {
    providers: [
      // Angular core
      provideAnimations(),
      provideLottieOptions({ player: () => player }),
      provideRouter(routes),
      provideHttpClient(withInterceptors([authInterceptor])),

      // Ionic (standalone)
      provideIonicAngular(),

      // Ionic Storage with your memory driver
      importProvidersFrom(
        IonicStorageModule.forRoot({
          name: '__horoscope_ai',
          driverOrder: [MEMORY_DRIVER_NAME as any, 'indexeddb', 'localstorage'],
        })
      ),

      // Session hydration (unchanged)
      {
        provide: APP_INITIALIZER,
        useFactory: (s: AuthSessionService) => () => s.hydrate(),
        deps: [AuthSessionService],
        multi: true,
      },

      // ✅ PWA: register Angular service worker in production only
      provideServiceWorker('ngsw-worker.js', {
        enabled: !isDevMode(),
        registrationStrategy: 'registerWhenStable:30000'
      }),
      provideHttpClient(withInterceptors([cosmicLoaderInterceptor]))
    ],
  });
})().catch(console.error);
