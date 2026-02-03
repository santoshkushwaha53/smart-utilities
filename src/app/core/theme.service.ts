import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export type AppTheme = 'dark' | 'light';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly key = 'theme';

  private readonly _theme = new BehaviorSubject<AppTheme>(this.read());
  theme$ = this._theme.asObservable();

  private read(): AppTheme {
    const v = (localStorage.getItem(this.key) as AppTheme) || 'light'; // ✅ default light
    return v === 'dark' ? 'dark' : 'light';
  }

  setTheme(t: AppTheme) {
    localStorage.setItem(this.key, t);
    this._theme.next(t);
  }

  toggle() {
    this.setTheme(this._theme.value === 'dark' ? 'light' : 'dark');
  }

  get current(): AppTheme {
    return this._theme.value;
  }
}
