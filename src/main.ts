import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { APP_INITIALIZER } from '@angular/core';

import { routes } from './app/app.routes';
import { AppComponent } from './app/app.component';

import { AuthSessionService } from './app/services/auth-session.service';
import { authInterceptor } from './app/services/auth.interceptor';
import { addIcons } from 'ionicons';
import { chevronBackOutline } from 'ionicons/icons';

addIcons({
  'chevron-back-outline': chevronBackOutline
});
export function hydrateSessionFactory(sess: AuthSessionService) {
  return () => sess.hydrate();
}

bootstrapApplication(AppComponent, {
  providers: [
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor])),
    provideIonicAngular(),
    {
      provide: APP_INITIALIZER,
      useFactory: hydrateSessionFactory,
      deps: [AuthSessionService],
      multi: true,
    },
  ],
}).catch(err => console.error(err));
