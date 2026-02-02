import { ApplicationConfig, provideBrowserGlobalErrorListeners, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { TitleStrategy } from "@angular/router";
import { routes } from './app.routes';
import { AppTitleStrategy } from "../app/pages/dev-tools/shared/seo/app-title-strategy";
export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    { provide: TitleStrategy, useClass: AppTitleStrategy }
  ]
};