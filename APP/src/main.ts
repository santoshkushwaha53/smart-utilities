// src/main.ts
import { importProvidersFrom, APP_INITIALIZER } from '@angular/core';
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

// ✅ NEW: pre-define the memory driver BEFORE bootstrap
import { defineMemoryDriver, MEMORY_DRIVER_NAME } from './app/services/memory-driver';

// (keep your service imports even if not used here)
import { StorageInitService } from './app/services/storage-init.service';

// keep your existing helper if you want (not used below)
// function initStorageFactory(storageInit: StorageInitService) {
//   return () => storageInit.init();
// }

(async () => {
  // Define custom memory driver so Ionic Storage can use it during bootstrap
  try {
    await defineMemoryDriver();
  } catch (e) {
    // ignore; if it's already defined this will no-op
    console.warn('[Storage] defineMemoryDriver warning:', e);
  }

  if (!environment.production && 'serviceWorker' in navigator) {
    const regs = await navigator.serviceWorker.getRegistrations();
    regs.forEach(r => r.unregister());
  }

  await bootstrapApplication(AppComponent, {
    providers: [
      // Angular core
      provideAnimations(),
      provideRouter(routes),
      provideHttpClient(withInterceptors([authInterceptor])),

      // Ionic standalone (no AppModule needed)
      provideIonicAngular(),

      // ✅ Ionic Storage: include memory driver FIRST so setDriver never throws
      importProvidersFrom(
        IonicStorageModule.forRoot({
          name: '__horoscope_ai',
          driverOrder: [MEMORY_DRIVER_NAME as any, 'indexeddb', 'localstorage'],
        })
      ),

      // Your existing session hydration initializer (unchanged)
      {
        provide: APP_INITIALIZER,
        useFactory: (s: AuthSessionService) => () => s.hydrate(),
        deps: [AuthSessionService],
        multi: true,
      },
    ],
  });
})().catch(console.error);
