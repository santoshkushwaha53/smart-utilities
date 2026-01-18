import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { IonicModule, ModalController } from '@ionic/angular';
import type { TopupConfig, TopupPack } from './topup.types';

const DEFAULT_PLANS: TopupPack[] = [
  { id: 'starter',  points: 1000,  price: 9.99,  tag: 'Starter',  desc: 'Perfect for trying out', accent: 'blue'   },
  { id: 'popular',  points: 2500,  price: 19.99, tag: 'POPULAR',  save: 'Save 20%', desc: 'Most chosen', accent: 'orange' },
  { id: 'premium',  points: 5000,  price: 34.99, tag: 'Premium',  save: 'Save 30%', desc: 'Great value', accent: 'purple' },
  { id: 'ultimate', points: 10000, price: 59.99, tag: 'Ultimate', save: 'Save 40%', desc: 'Maximum bundle', accent: 'yellow' },
];

@Component({
  standalone: true,
  selector: 'app-topup',
  imports: [CommonModule, IonicModule],
  template: `
  <ion-content class="tp-content" [fullscreen]="true">
    <div class="topup-root" [style.--gradA]="c.primary" [style.--gradB]="c.secondary">

      <div class="topbar">
        <div class="topbar-title">{{ c.title }}</div>
        <ion-button fill="clear" class="xbtn" (click)="dismiss('close')">
          <ion-icon name="close-outline"></ion-icon>
        </ion-button>
      </div>

      <div class="wrap">
        <div class="header">
          <p class="subtitle">{{ c.subtitle }}</p>

          <div class="balance-card">
            <p class="balance-label">{{ c.balanceLabel }}</p>
            <div class="balance-row">
              <div class="coin">{{ c.currency }}</div>
              <div class="balance-value">{{ nf(c.balance) }} {{ c.pointsLabel }}</div>
            </div>
          </div>
        </div>

        <div class="plans-card">
          <h3 class="plans-title">Select Your Top-up Amount</h3>

          <div class="plans">
            <button
              type="button"
              class="plan-row"
              *ngFor="let p of c.plans"
              [class.selected]="selected?.id === p.id"
              [ngClass]="accentClass(p)"
              (click)="selectPlan(p)"
            >
              <div class="plan-left">
                <div class="plan-icon" [ngClass]="iconClass(p)" aria-hidden="true"></div>

                <div class="plan-text">
                  <div class="plan-top">
                    <div class="plan-points">{{ nf(p.points) }} {{ c.pointsLabel }}</div>
                    <span class="tag" *ngIf="p.tag" [ngClass]="tagClass(p)">{{ p.tag }}</span>
                    <span class="save" *ngIf="p.save">{{ p.save }}</span>
                  </div>
                  <div class="plan-desc">{{ p.desc || '' }}</div>
                </div>
              </div>

              <div class="plan-price">{{ c.currency }}{{ money(p.price) }}</div>
            </button>
          </div>
        </div>

        <div class="summary-card" *ngIf="selected as sp">
          <h3 class="summary-title">Purchase Summary</h3>

          <div class="summary-rows">
            <div class="row"><span>Selected Plan</span><strong>{{ sp.tag || sp.id }}</strong></div>
            <div class="row"><span>{{ c.pointsLabel }}</span><strong>{{ nf(sp.points) }} {{ c.pointsLabel }}</strong></div>
            <div class="row"><span>Current Balance</span><span>{{ nf(c.balance) }} {{ c.pointsLabel }}</span></div>
            <div class="row"><span>New Balance</span><strong class="green">{{ nf(c.balance + sp.points) }} {{ c.pointsLabel }}</strong></div>
            <div class="row total"><span>Total</span><strong class="total-price">{{ c.currency }}{{ money(sp.price) }}</strong></div>
          </div>

          <div class="actions">
            <ion-button fill="outline" expand="block" (click)="selected=null">Cancel</ion-button>
            <ion-button expand="block" (click)="confirm()">Confirm</ion-button>
          </div>
        </div>
      </div>

    </div>
  </ion-content>
  `,
  styles: [`
    :host { display:block; }
    .tp-content { --background: transparent; }

    .topup-root{
      --gradA:#667eea; --gradB:#764ba2;
      min-height:100%;
      background: linear-gradient(135deg, var(--gradA) 0%, var(--gradB) 100%);
      padding: 14px 14px 24px;
    }
    .topbar{ display:flex; align-items:center; justify-content:space-between; color:#fff; padding: 4px 2px 10px; }
    .topbar-title{ font-weight: 900; font-size: 18px; letter-spacing:.2px; }
    .xbtn{ --color:#fff; }
    .wrap{ max-width:720px; margin:0 auto; }

    .header{ text-align:center; padding: 4px 0 14px; }
    .subtitle{ color: rgba(255,255,255,.92); margin: 0 0 12px; }

    .balance-card{ display:inline-block; background:#fff; border-radius:18px; padding: 14px 18px; box-shadow: 0 14px 28px rgba(0,0,0,.18); }
    .balance-label{ color:#6b7280; font-size:12px; margin:0 0 6px; }
    .balance-row{ display:flex; align-items:center; justify-content:center; gap: 10px; }
    .coin{ width:34px; height:34px; border-radius:999px; background: rgba(245,158,11,.2); display:grid; place-items:center; color:#f59e0b; font-weight:900; }
    .balance-value{ font-size:24px; font-weight:900; color:#111827; }

    .plans-card{ background:#fff; border-radius:18px; padding:18px; box-shadow: 0 18px 40px rgba(0,0,0,.20); }
    .plans-title{ text-align:center; margin:0 0 14px; font-size:20px; font-weight:900; color:#111827; }
    .plans{ display:grid; gap: 12px; }

    .plan-row{ width:100%; text-align:left; border:2px solid #e5e7eb; border-radius:16px; padding: 14px; background:#fff; cursor:pointer;
      transition: transform .2s ease, box-shadow .2s ease, border-color .2s ease, background .2s ease;
      display:flex; align-items:center; justify-content:space-between; gap: 14px;
    }
    .plan-row.selected{ transform: scale(1.01); box-shadow: 0 16px 34px rgba(0,0,0,.16); }

    .plan-left{ display:flex; align-items:center; gap: 12px; min-width:0; }
    .plan-text{ min-width:0; }
    .plan-top{ display:flex; align-items:center; flex-wrap:wrap; gap: 8px; margin-bottom:3px; }
    .plan-points{ font-size:16px; font-weight:900; color:#111827; }
    .plan-desc{ font-size:13px; color:#6b7280; }

    .plan-icon{ width:46px; height:46px; border-radius:999px; flex:0 0 auto; background: rgba(59,130,246,.12); }
    .icon-blue{ background: rgba(59,130,246,.12); }
    .icon-orange{ background: rgba(249,115,22,.14); }
    .icon-purple{ background: rgba(168,85,247,.14); }
    .icon-yellow{ background: rgba(245,158,11,.16); }

    .plan-price{ font-size:22px; font-weight:900; color:#111827; flex:0 0 auto; }

    .tag,.save{ font-size:11px; padding:5px 10px; border-radius:999px; font-weight:900; }
    .tag-blue{ background: rgba(59,130,246,.15); color:#1d4ed8; }
    .tag-purple{ background: rgba(147,51,234,.15); color:#6d28d9; }
    .tag-yellow{ background: rgba(245,158,11,.18); color:#92400e; }
    .tag-popular{ background: linear-gradient(90deg,#f97316,#ec4899); color:#fff; }
    .save{ background: rgba(34,197,94,.15); color:#15803d; }

    .accent-blue:hover{ border-color:#3b82f6; background: rgba(59,130,246,.06); }
    .accent-purple:hover{ border-color:#a855f7; background: rgba(168,85,247,.06); }
    .accent-yellow:hover{ border-color:#f59e0b; background: rgba(245,158,11,.06); }
    .accent-orange{ border-color: rgba(249,115,22,.55); background: rgba(249,115,22,.08); }
    .accent-orange:hover{ border-color: rgba(249,115,22,.85); background: rgba(249,115,22,.12); }

    .summary-card{ margin-top:14px; background:#fff; border-radius:18px; padding:18px; box-shadow: 0 18px 40px rgba(0,0,0,.20); }
    .summary-title{ text-align:center; margin:0 0 14px; font-size:20px; font-weight:900; color:#111827; }
    .summary-rows .row{ display:flex; justify-content:space-between; align-items:center; padding:12px 0; border-bottom:1px solid #e5e7eb; color:#374151; }
    .summary-rows .row.total{ border-bottom:none; padding-top: 14px; }
    .green{ color:#16a34a; }
    .total-price{ font-size:24px; color:#111827; }

    .actions{ display:grid; grid-template-columns: 1fr 1fr; gap:12px; margin-top:14px; }
  `],
})
export class TopupPage {
  @Input() cfg?: TopupConfig;

  selected: TopupPack | null = null;

  constructor(private modal: ModalController) {}

  get c(): Required<TopupConfig> {
    const inCfg = this.cfg ?? ({} as TopupConfig);
    return {
      title: inCfg.title ?? 'Top Up Your Points',
      subtitle: inCfg.subtitle ?? 'Choose the perfect plan for you',
      balance: Number(inCfg.balance ?? 0),
      balanceLabel: inCfg.balanceLabel ?? 'Current Balance',
      currency: inCfg.currency ?? '$',
      pointsLabel: inCfg.pointsLabel ?? 'Points',
      primary: inCfg.primary ?? '#667eea',
      secondary: inCfg.secondary ?? '#764ba2',
      plans: (inCfg.plans?.length ? inCfg.plans : DEFAULT_PLANS),
    };
  }

  selectPlan(p: TopupPack) { this.selected = p; }

  confirm() {
    if (!this.selected) return;
    this.dismiss('confirm', { pack: this.selected, newBalance: this.c.balance + this.selected.points });
  }

  dismiss(role: 'close' | 'confirm', data: any = null) {
    this.modal.dismiss(data, role);
  }

  nf(v: number) { return Number(v ?? 0).toLocaleString(); }
  money(v: number) { return Number(v ?? 0).toFixed(2); }

  accentClass(p: TopupPack) {
    const a = p.accent ?? 'blue';
    return a === 'orange' ? 'accent-orange' : `accent-${a}`;
  }
  iconClass(p: TopupPack) { return `icon-${p.accent ?? 'blue'}`; }
  tagClass(p: TopupPack) {
    if ((p.tag || '').toUpperCase() === 'POPULAR') return 'tag-popular';
    const a = p.accent ?? 'blue';
    return `tag-${a === 'orange' ? 'yellow' : a}`;
  }
}
