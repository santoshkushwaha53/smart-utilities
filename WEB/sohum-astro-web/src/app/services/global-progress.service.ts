// src/app/shared/global-progress/global-progress.service.ts
import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export interface GlobalProgressState {
  visible: boolean;
  title?: string;
  message?: string;
  progress?: number | null; // null = indeterminate
}

@Injectable({ providedIn: 'root' })
export class GlobalProgressService {
  private readonly _state$ = new BehaviorSubject<GlobalProgressState>({
    visible: false,
    title: '',
    message: '',
    progress: null,
  });

  readonly state$ = this._state$.asObservable();

  /** minimum time the overlay should stay visible */
  private readonly minVisibleMs = 500;
  private lastShowTime = 0;

  show(opts: { title?: string; message?: string; progress?: number | null } = {}) {
    const { title, message, progress = null } = opts;
    this.lastShowTime = Date.now();

    this._state$.next({
      visible: true,
      title: title ?? 'Working…',
      message: message ?? 'Please wait while we sync with the cosmos…',
      progress,
    });
  }

  setProgress(progress: number, message?: string) {
    const clamped = Math.max(0, Math.min(100, progress));
    const current = this._state$.value;
    if (!current.visible) return;

    this._state$.next({
      ...current,
      progress: clamped,
      message: message ?? current.message,
    });
  }

  hide() {
    const elapsed = Date.now() - this.lastShowTime;

    // if not visible, nothing to do
    if (!this._state$.value.visible) return;

    if (elapsed < this.minVisibleMs) {
      const delay = this.minVisibleMs - elapsed;
      setTimeout(() => this.forceHide(), delay);
    } else {
      this.forceHide();
    }
  }

  private forceHide() {
    if (!this._state$.value.visible) return;

    this._state$.next({
      visible: false,
      title: '',
      message: '',
      progress: null,
    });
  }
}
