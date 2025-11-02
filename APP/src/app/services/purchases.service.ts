// src/app/core/services/purchases.service.ts
import { Injectable } from '@angular/core';

declare const store: any; // from cordova-plugin-purchase

type PlanId = 'sohum.weekly' | 'sohum.monthly' | 'sohum.yearly';

@Injectable({ providedIn: 'root' })
export class PurchasesService {
  initialized = false;

  init() {
    if (this.initialized || typeof store === 'undefined') return;

    // 1) Register products exactly as created in App Store Connect & Play Console
    store.register([
      { id: 'sohum.weekly',  type: store.PAID_SUBSCRIPTION || store.SUBSCRIPTION },
      { id: 'sohum.monthly', type: store.PAID_SUBSCRIPTION || store.SUBSCRIPTION },
      { id: 'sohum.yearly',  type: store.PAID_SUBSCRIPTION || store.SUBSCRIPTION },
    ]);

    // 2) Lifecycle handlers
    store.when('product').updated((p: any) => console.log('IAP product', p.id, p.state));
    store.when('subscription').approved((p: any) => { try { p.verify(); } catch {} p.finish(); });
    store.when('subscription').owned((p: any) => this.syncEntitlement(true));
    store.when('product').cancelled(() => this.syncEntitlement(false));
    store.error((e: any) => console.log('[IAP] error', e));

    store.refresh(); // fetch products & previous purchases
    this.initialized = true;
  }

  buy(plan: PlanId) {
    store.order(plan);
  }

  restore() {
    store.refresh();
  }

  private syncEntitlement(isEntitled: boolean) {
    // TODO: call your API to persist entitlement and refresh UI/cache
    console.log('entitled:', isEntitled);
  }
}
