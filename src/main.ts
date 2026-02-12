// FILE: src/main.ts
import {
  bootstrapApplication,
  provideClientHydration,
  withEventReplay,
} from "@angular/platform-browser";
import { provideRouter, TitleStrategy } from "@angular/router";
import { provideHttpClient, withFetch } from "@angular/common/http";

import { App } from "./app/app"; // <-- your root component is App
import { routes } from "./app/app.routes";
import { AppTitleStrategy } from "./app/pages/dev-tools/shared/seo/app-title-strategy";

bootstrapApplication(App, {
  providers: [
    provideRouter(routes),
    provideHttpClient(withFetch()),

    { provide: TitleStrategy, useClass: AppTitleStrategy },
    provideClientHydration(withEventReplay()),
  ],
}).catch((err) => console.error(err));
