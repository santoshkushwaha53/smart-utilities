import { Injectable, Inject, PLATFORM_ID } from "@angular/core";
import { isPlatformBrowser } from "@angular/common";
import { BehaviorSubject } from "rxjs";

export type AppTheme = "dark" | "light";

@Injectable({ providedIn: "root" })
export class ThemeService {
  private readonly key = "theme";
  private readonly isBrowser: boolean;

  private readonly _theme: BehaviorSubject<AppTheme>;
  theme$;

  constructor(@Inject(PLATFORM_ID) platformId: Object) {
    this.isBrowser = isPlatformBrowser(platformId);

    // ✅ SSR-safe: never touch localStorage on server
    const initial: AppTheme = this.read();
    this._theme = new BehaviorSubject<AppTheme>(initial);
    this.theme$ = this._theme.asObservable();

    // ✅ If you also apply theme classes somewhere else, keep it there.
    // This service only manages the value.
  }

  private read(): AppTheme {
    if (!this.isBrowser) return "light"; // ✅ default light for SSR

    try {
      const v = (localStorage.getItem(this.key) as AppTheme) || "light";
      return v === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  }

  setTheme(t: AppTheme) {
    const theme: AppTheme = t === "dark" ? "dark" : "light";

    if (this.isBrowser) {
      try {
        localStorage.setItem(this.key, theme);
      } catch {}
    }

    this._theme.next(theme);
  }

  toggle() {
    this.setTheme(this._theme.value === "dark" ? "light" : "dark");
  }

  get current(): AppTheme {
    return this._theme.value;
  }
}
