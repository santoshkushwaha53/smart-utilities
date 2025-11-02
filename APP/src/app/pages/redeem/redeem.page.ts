import { Component, OnInit, ViewChild, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule, Platform, ToastController, IonModal } from '@ionic/angular';
import { FormsModule } from '@angular/forms';
import { HttpClientModule } from '@angular/common/http';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { PromotionService, PromoInfo } from '../../services/promotion.service';
import { addIcons } from 'ionicons';
import {
  giftOutline, refreshOutline, alertCircleOutline,
  pricetagOutline, sparklesOutline, lockClosedOutline,
  logInOutline, personAddOutline
} from 'ionicons/icons';

addIcons({
  'gift-outline': giftOutline,
  'refresh-outline': refreshOutline,
  'alert-circle-outline': alertCircleOutline,
  'pricetag-outline': pricetagOutline,
  'sparkles-outline': sparklesOutline,
  'lock-closed-outline': lockClosedOutline,
  'log-in-outline': logInOutline,
  'person-add-outline': personAddOutline
});

@Component({
  standalone: true,
  selector: 'app-redeem',
  imports: [CommonModule, IonicModule, FormsModule, HttpClientModule],
  templateUrl: './redeem.page.html',
  styleUrls: ['./redeem.page.scss'],
   host: { '[class.dim-glass]': 'authOpen' }   
})
export class RedeemPage implements OnInit {
  code = '';
  busy = false;

  lookupLoading = false;
  lookupError = '';
  promoInfo?: PromoInfo;

  /** Bound to the modal's [isOpen] */
  authOpen = false;

  private lookupTimer?: any;

  @ViewChild('authModal', { read: IonModal }) authModal?: IonModal;

  constructor(
    private platform: Platform,
    private toast: ToastController,
    private router: Router,
    private route: ActivatedRoute,
    private auth: AuthService,
    private promos: PromotionService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const qCode = this.route.snapshot.queryParamMap.get('code');
    if (qCode) {
      this.code = qCode.trim().toUpperCase();
      if (this.code.length >= 4) this.lookupPromo();
    }
  }

  get isIOS(): boolean { return this.platform.is('ios'); }

  /** Treat as logged-in only if AuthService has a real user */
  private get isAuthenticated(): boolean {
    try {
      const u = this.auth.currentUser?.();
      return !!(u && (u.id || u.email));
    } catch {
      return false;
    }
  }

  /** Gate: open modal when user isn’t signed in */
  private async requireAuth(): Promise<boolean> {
    if (this.isAuthenticated) return true;
    await this.openAuthModal();
    return false;
  }

  /** Robust open (ensures @ViewChild and overlay present) */
  private async openAuthModal(): Promise<void> {
    if (this.authOpen) return;
    this.authOpen = true;
    this.cdr.detectChanges();
    await Promise.resolve(); // microtask
    try { await this.authModal?.present(); } catch {}
  }

  /** Close modal safely */
  closeAuthModal(): void {
    this.authOpen = false;
    try { this.authModal?.dismiss(); } catch {}
  }

  goAuth(kind: 'login'|'signup') {
    this.closeAuthModal();
    this.router.navigate(['/login'], {
      queryParams: { intent: kind, returnUrl: this.router.url, code: this.code || '' }
    });
  }

  async presentAppleOfferSheet() {
    if (!(await this.requireAuth())) return;
    try {
      const RC = (window as any).Purchases;
      if (RC?.presentCodeRedemptionSheet) RC.presentCodeRedemptionSheet();
      else window.open('https://apps.apple.com/redeem', '_system');
    } catch {
      this.toastQuick('Could not open redemption sheet.');
    }
  }

  onCodeChanged(v: string) {
    this.code = (v || '').trim().toUpperCase();
    this.promoInfo = undefined;
    this.lookupError = '';
    if (this.lookupTimer) clearTimeout(this.lookupTimer);
    if (this.code.length < 4) return;
    this.lookupTimer = setTimeout(() => this.lookupPromo(), 400);
  }

  async lookupPromo() {
    this.lookupLoading = true; this.lookupError = ''; this.promoInfo = undefined;
    try {
      const res = await this.promos.lookup(this.code).toPromise();
      if (!res) throw new Error('Code not found');
      const { code: _apiCode, ...rest } = res as any;
      this.promoInfo = { ...rest, code: this.code };
    } catch (e: any) {
      this.lookupError = e?.error?.error || e?.message || 'Invalid or expired code.';
    } finally {
      this.lookupLoading = false;
    }
  }

  async redeemInternal() {
    if (!this.code || this.code.length < 4) return this.toastQuick('Enter a valid code');
    if (!(await this.requireAuth())) return;

    this.busy = true;
    try {
      const email =
        this.auth.currentUser?.()?.email ||
        localStorage.getItem('user_email') ||
        localStorage.getItem('email') ||
        undefined;

      const res = await this.promos.redeem(this.code, { email }).toPromise();
      if (res?.promo) {
        const { code: _apiCode, ...restPromo } = res.promo as PromoInfo;
        this.promoInfo = { ...restPromo, code: this.code };
      }
      this.toastQuick(res?.message || 'Promo applied! Enjoy your access.');
    } catch (e: any) {
      this.toastQuick(e?.error?.error || e?.error?.message || 'Redeem failed. Check your code.');
    } finally {
      this.busy = false;
    }
  }

  private async toastQuick(message: string) {
    (await this.toast.create({ message, duration: 1800, position: 'bottom' })).present();
  }
}
