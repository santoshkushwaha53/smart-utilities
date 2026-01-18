// src/app/plugins/plan-picker/plan-picker.plugin.ts
import { Injectable } from '@angular/core';
import { ModalController } from '@ionic/angular/standalone';

import { PlanPickerSheetComponent } from './plan-picker.sheet';
import { SubscriptionPlan } from '../../app/models/subscription.models';

@Injectable({ providedIn: 'root' })
export class PlanPickerPlugin {
  constructor(private modalCtrl: ModalController) {}

  async open(): Promise<SubscriptionPlan | null> {
    const modal = await this.modalCtrl.create({
      component: PlanPickerSheetComponent,
      componentProps: { title: 'AI Cosmic Plans' },
      cssClass: 'plan-picker-overlay',
      backdropDismiss: true,
      showBackdrop: true,
      breakpoints: [0, 0.6, 0.9],
      initialBreakpoint: 0.9
    });

    await modal.present();
    const { data, role } = await modal.onWillDismiss<SubscriptionPlan | null>();
    return role === 'selected' ? (data || null) : null;
  }
}
