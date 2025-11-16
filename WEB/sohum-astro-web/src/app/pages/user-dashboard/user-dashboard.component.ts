// src/app/pages/user-dashboard/user-dashboard.component.ts
import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  FormGroup,
  Validators,
  ReactiveFormsModule,
} from '@angular/forms';
import { RouterModule, Router } from '@angular/router';
import { SkyLayerComponent } from '../../shared/sky-layer/sky-layer.component';
import { SkyFxLayerComponent } from '../../shared/sky-fx/sky-fx.component';
// ⛔ AuthService no longer needed here (remove if not used anywhere else)
// import { AuthService } from '../../services/auth.service';

type SubStatus = 'active' | 'trial' | 'expired' | 'canceled';

interface SubscriptionSummary {
  planName: string;
  status: SubStatus;
  renewsOn?: string;
  startedOn?: string;
  creditsLeft?: number;
  billingCycle?: 'Weekly' | 'Monthly' | 'Yearly';
  amount?: number;
  currency?: string;
}

interface PaymentRow {
  id: string;
  date: string;
  amount: number;
  currency: string;
  status: 'succeeded' | 'pending' | 'failed';
  method: string;
  description?: string;
}

@Component({
  standalone: true,
  selector: 'app-user-dashboard',
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterModule,
    SkyLayerComponent,
    SkyFxLayerComponent,
  ],
  templateUrl: './user-dashboard.component.html',
  styleUrls: ['./user-dashboard.component.scss'],
})
export class UserDashboardComponent implements OnInit {
  accountForm!: FormGroup;

  // signals for UI state
  savingAccount = signal(false);
  saveMessage = signal<string | null>(null);

  subLoading = signal(true);
  subscription = signal<SubscriptionSummary | null>(null);

  paymentsLoading = signal(true);
  payments = signal<PaymentRow[]>([]);

  constructor(
    private fb: FormBuilder,
    private router: Router,
    // private auth: AuthService, // ❌ not needed anymore
  ) {}

  ngOnInit(): void {
    // Prefill from localStorage (set in your login flow)
    const storedName = localStorage.getItem('user_name') ?? '';
    const storedEmail = localStorage.getItem('user_email') ?? '';

    this.accountForm = this.fb.group({
      name: [storedName, [Validators.required, Validators.minLength(2)]],
      email: [storedEmail, [Validators.required, Validators.email]],
    });

    this.loadSubscriptionMock();
    this.loadPaymentsMock();
  }

  get f() {
    return this.accountForm.controls;
  }

  /* ─────────── Account update ─────────── */

  async saveAccount() {
    if (this.accountForm.invalid) {
      this.accountForm.markAllAsTouched();
      this.saveMessage.set('Please fix the highlighted fields.');
      return;
    }

    this.savingAccount.set(true);
    this.saveMessage.set(null);

    const { name, email } = this.accountForm.value;

    try {
      // TODO: here you can call a real backend endpoint later:
      // await this.userApi.updateProfile({ name, email });

      // For now just keep it in localStorage
      localStorage.setItem('user_name', name || '');
      localStorage.setItem('user_email', (email || '').toLowerCase());

      this.saveMessage.set('Your account details have been updated ✨');
    } catch (e: any) {
      console.error(e);
      this.saveMessage.set(
        'We hit a small glitch while saving. Please try again in a moment.'
      );
    } finally {
      this.savingAccount.set(false);
    }
  }

  /* ─────────── Subscription + payments (mock) ─────────── */

  private loadSubscriptionMock() {
    this.subLoading.set(true);

    // TODO: replace with your real subscription API
    setTimeout(() => {
      this.subscription.set({
        planName: 'Sohum Pro Monthly',
        status: 'active',
        billingCycle: 'Monthly',
        amount: 9.99,
        currency: 'USD',
        creditsLeft: 842,
        startedOn: '2025-10-02',
        renewsOn: '2025-11-02',
      });
      this.subLoading.set(false);
    }, 500);
  }

  private loadPaymentsMock() {
    this.paymentsLoading.set(true);

    // TODO: replace with real payment history API
    setTimeout(() => {
      this.payments.set([
        {
          id: 'INV-2025-1101',
          date: '2025-11-01',
          amount: 9.99,
          currency: 'USD',
          status: 'succeeded',
          method: 'Visa •••• 4242',
          description: 'Sohum Pro Monthly (Nov)',
        },
        {
          id: 'INV-2025-1001',
          date: '2025-10-01',
          amount: 9.99,
          currency: 'USD',
          status: 'succeeded',
          method: 'Visa •••• 4242',
          description: 'Sohum Pro Monthly (Oct)',
        },
        {
          id: 'INV-2025-0901',
          date: '2025-09-01',
          amount: 0,
          currency: 'USD',
          status: 'succeeded',
          method: 'Promo code',
          description: 'Free trial – Sohum Pro',
        },
      ]);
      this.paymentsLoading.set(false);
    }, 600);
  }

  statusLabel(s: SubStatus | undefined | null): string {
    switch (s) {
      case 'active':   return 'Active';
      case 'trial':    return 'On trial';
      case 'expired':  return 'Expired';
      case 'canceled': return 'Canceled';
      default:         return 'No active plan';
    }
  }

  statusClass(s: SubStatus | undefined | null): string {
    return s ? `status-${s}` : 'status-none';
  }

  goManagePlan() {
    this.router.navigateByUrl('/subscriptions'); // or whatever route you use later
  }

  goHome() {
    this.router.navigateByUrl('/home');
  }
}
