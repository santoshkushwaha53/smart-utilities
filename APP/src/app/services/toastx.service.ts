// src/app/services/toastx.service.ts
import { Injectable, inject } from '@angular/core';
import { ToastController } from '@ionic/angular/standalone';

export type ToastxType = 'info' | 'success' | 'warning' | 'danger';

export type ToastxOptions = {
  message?: string | null;
  title?: string | null;
  type?: ToastxType;          // can be undefined
  duration?: number;
  position?: 'top' | 'middle' | 'bottom';
  buttons?: any[];
};

@Injectable({ providedIn: 'root' })
export class ToastxService {
  private toast = inject(ToastController);

  private clean(v: unknown): string {
    const s = (v ?? '').toString().trim();
    return s === 'undefined' || s === 'null' ? '' : s;
  }

  private async present(o: ToastxOptions) {
    const message = this.clean(o.message);
    const title = this.clean(o.title);

    const t = await this.toast.create({
      // ✅ only set header if it exists
      ...(title ? { header: title } : {}),
      // ✅ message always a string
      message: message || 'Done.',
      duration: o.duration ?? 2200,
      position: o.position ?? 'bottom',
      // ✅ type default
      cssClass: `toastx toastx-${o.type ?? 'info'}`,
      ...(o.buttons?.length ? { buttons: o.buttons } : {}),
    });

    await t.present();
    return t;
  }

  info(message: string, opts: Omit<ToastxOptions, 'message' | 'type'> = {}) {
    return this.present({ ...opts, type: 'info', message });
  }
  success(message: string, opts: Omit<ToastxOptions, 'message' | 'type'> = {}) {
    return this.present({ ...opts, type: 'success', message });
  }
  warning(message: string, opts: Omit<ToastxOptions, 'message' | 'type'> = {}) {
    return this.present({ ...opts, type: 'warning', message });
  }
  danger(message: string, opts: Omit<ToastxOptions, 'message' | 'type'> = {}) {
    return this.present({ ...opts, type: 'danger', message });
  }

  confirm(message: string, opts: Omit<ToastxOptions, 'message'> = {}): Promise<boolean> {
    return new Promise(async (resolve) => {
      let resolved = false;

      const t = await this.present({
        ...opts,
        message,
        type: opts.type ?? 'warning',
        duration: 8000,
        buttons: [
          {
            text: 'Cancel',
            role: 'cancel',
            handler: () => {
              resolved = true;
              resolve(false);
            },
          },
          {
            text: 'Continue',
            handler: () => {
              resolved = true;
              resolve(true);
            },
          },
        ],
      });

      t.onDidDismiss().then(() => {
        if (!resolved) resolve(false);
      });
    });
  }
}
