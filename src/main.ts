// FILE: src/main.ts
import {
  bootstrapApplication,
  provideClientHydration,
  withEventReplay,
} from "@angular/platform-browser";
import { provideRouter, TitleStrategy, withInMemoryScrolling } from "@angular/router";
import { provideHttpClient, withFetch } from "@angular/common/http";

import { App } from "./app/app";
import { routes } from "./app/app.routes";
import { AppTitleStrategy } from "./app/pages/dev-tools/shared/seo/app-title-strategy";

bootstrapApplication(App, {
  providers: [
    provideRouter(
      routes,
      withInMemoryScrolling({
        // ✅ Always go to top when opening a new page/route
        scrollPositionRestoration: "top",
        // ✅ Allow #anchor jumps if you ever use them
        anchorScrolling: "enabled",
      })
    ),

    provideHttpClient(withFetch()),

    { provide: TitleStrategy, useClass: AppTitleStrategy },

    provideClientHydration(withEventReplay()),
  ],
}).catch((err) => console.error(err));
