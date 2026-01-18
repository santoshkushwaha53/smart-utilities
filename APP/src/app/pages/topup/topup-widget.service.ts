import { Injectable } from '@angular/core';
import { ModalController } from '@ionic/angular';
import type { TopupConfig } from './topup.types';

@Injectable({ providedIn: 'root' })
export class TopupWidgetService {
  constructor(private modal: ModalController) {}

  async open(cfg: TopupConfig) {
    // ✅ Dynamic import prevents circular module references
    const { TopupPage } = await import('./topup.page');

    const m = await this.modal.create({
      component: TopupPage,
      componentProps: { cfg },
      cssClass: 'topup-modal',
      backdropDismiss: true,
      showBackdrop: true,
    });

    await m.present();
    return m.onWillDismiss(); // { data, role }
  }
}
