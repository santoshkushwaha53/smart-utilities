import { inject, PLATFORM_ID } from "@angular/core";
import { isPlatformBrowser } from "@angular/common";

export function safeLocalStorage(): Storage | null {
  const platformId = inject(PLATFORM_ID);
  if (!isPlatformBrowser(platformId)) return null;

  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
