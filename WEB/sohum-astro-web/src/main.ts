// src/main.ts
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, withInMemoryScrolling } from '@angular/router';

import { AppComponent } from './app/app.component';
import { routes } from './app/app.routes';
import { SigninMicroRootComponent } from './app/signin-micro/signin-micro.component';
import { appConfig } from './app/app.config';
import { provideHttpClient } from '@angular/common/http'; 
// Build router with scroll restoration
const router = provideRouter(
  routes,
  withInMemoryScrolling({
    scrollPositionRestoration: 'top',  // always scroll to top on route change
    anchorScrolling: 'enabled',        // allow #anchor scrolling
  })
);

// Main SPA bootstrap
bootstrapApplication(AppComponent, {
  ...appConfig,
  providers: [
    ...(appConfig.providers || []),
    router,
     provideHttpClient(),    
  ],
}).catch(err => console.error(err));

// Micro sign-in app (overlay)
bootstrapApplication(SigninMicroRootComponent).catch(err => console.error(err));
