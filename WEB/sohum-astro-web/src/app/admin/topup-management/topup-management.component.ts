// src/app/admin/topup-management/topup-management.component.ts
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  ReactiveFormsModule,
  FormBuilder,
  FormGroup,
  Validators
} from '@angular/forms';
import { Router } from '@angular/router';
import { AdminTopupService, TopupPack } from '../../services/admin-topup.service';

@Component({
  standalone: true,
  selector: 'app-topup-management',
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './topup-management.component.html',
  styleUrls: ['./topup-management.component.scss']
})
export class TopupManagementComponent implements OnInit {
  topups: TopupPack[] = [];
  selectedTopup: TopupPack | null = null;

  loading = false;
  saving = false;

  // modal flags
  showFormModal = false;
  showViewModal = false;
  editingTopup = false;

  // reactive form
  topupForm!: FormGroup;

  // used in the “validity” text in the modal
  defaultPointsValidityDays = 90; // or whatever global policy you use

  constructor(
    private fb: FormBuilder,
    private router: Router,
    private topupSvc: AdminTopupService
  ) {}

  ngOnInit(): void {
    this.buildForm();
    this.loadTopups();
  }

  // ---------- FORM BUILD ----------
  private buildForm(): void {
    this.topupForm = this.fb.group({
      id: [null],
      pack_code: ['', [Validators.required]],
      display_name: ['', [Validators.required]],
      tagline: [''],

      region_band: ['global', Validators.required],
      country_code: [''],                // optional
      currency_code: ['USD', Validators.required],
      local_price: [0, [Validators.required, Validators.min(0)]],
      base_price_usd: [0, [Validators.required, Validators.min(0)]],

      points_amount: [0, [Validators.required, Validators.min(0)]],
      sort_order: [0, [Validators.min(0)]],
      is_active: [true],

      usage_label: [''],
      benefits_text: [''],
      available_from: [''], // ISO like 2025-11-23T00:00
      available_until: ['']
    });
  }

  // ---------- LOAD GRID ----------
  loadTopups(): void {
    this.loading = true;
    this.topupSvc.getTopups().subscribe({
      next: (rows) => {
        this.topups = rows;
        this.loading = false;
      },
      error: (err) => {
        console.error(err);
        this.loading = false;
      }
    });
  }

  // ---------- NAV BUTTONS ----------
  goBack(): void {
    history.back();
  }

  goHome(): void {
    this.router.navigateByUrl('/admin');
  }

  logout(): void {
    this.router.navigateByUrl('/login');
  }

  // ---------- CRUD / MODALS ----------
  newTopup(): void {
    this.selectedTopup = null;
    this.editingTopup = false;
    this.buildForm();
    this.showFormModal = true;
  }

  editTopup(t: TopupPack): void {
    this.selectedTopup = t;
    this.editingTopup = true;
    this.buildForm();
    this.topupForm.patchValue(t);
    this.showViewModal = false;
    this.showFormModal = true;
  }

  viewTopup(t: TopupPack): void {
    this.selectedTopup = t;
    this.showViewModal = true;
  }

  closeModal(): void {
    this.showFormModal = false;
  }

  closeViewModal(): void {
    this.showViewModal = false;
  }

  saveTopup(): void {
    if (this.topupForm.invalid) {
      this.topupForm.markAllAsTouched();
      return;
    }
    this.saving = true;

    const raw = this.topupForm.value as TopupPack;

    const payload = {
      pack_code: raw.pack_code,
      display_name: raw.display_name,
      tagline: raw.tagline ?? null,
      region_band: raw.region_band,
      country_code: raw.country_code || null,
      currency_code: raw.currency_code,
      local_price: Number(raw.local_price || 0),
      base_price_usd: Number(raw.base_price_usd || 0),
      points_amount: Number(raw.points_amount || 0),
      sort_order: Number(raw.sort_order || 0),
      is_active: !!raw.is_active,
      usage_label: raw.usage_label?.trim() || null,
      benefits_text: raw.benefits_text?.trim() || null,
      available_from: raw.available_from || null,
      available_until: raw.available_until || null
    };

    const save$ = raw.id
      ? this.topupSvc.updateTopup(raw.id!, payload)
      : this.topupSvc.createTopup(payload);

    save$.subscribe({
      next: () => {
        this.saving = false;
        this.showFormModal = false;
        this.loadTopups();
      },
      error: (err) => {
        console.error(err);
        this.saving = false;
      }
    });
  }

  // ---------- INSIGHT HELPERS (for benefits box) ----------
  get insightPoints(): number {
    if (!this.topupForm) return 0;
    const pts = Number(this.topupForm.get('points_amount')?.value || 0);
    return pts > 0 ? pts : 0;
  }

  get insightShortChats(): number {
    // 2 points per short chat
    return Math.floor(this.insightPoints / 2);
  }

  get insightMediumChats(): number {
    // 5 points per medium chat
    return Math.floor(this.insightPoints / 5);
  }

  get insightDeepReports(): number {
    // 10 points per deep report
    return Math.floor(this.insightPoints / 10);
  }

  // ---------- SIMPLE ANALYTICS (config-level) ----------
  get analyticsByRegion(): { region: string; packs: number; avgPoints: number }[] {
    const map: Record<string, { count: number; totalPoints: number }> = {};

    for (const t of this.topups) {
      const region = t.region_band || 'unknown';
      if (!map[region]) {
        map[region] = { count: 0, totalPoints: 0 };
      }
      map[region].count++;
      map[region].totalPoints += Number(t.points_amount || 0);
    }

    return Object.entries(map).map(([region, v]) => ({
      region,
      packs: v.count,
      avgPoints: v.count ? Math.round(v.totalPoints / v.count) : 0
    }));
  }

  get topTopupPack(): TopupPack | null {
    if (!this.topups.length) return null;
    return this.topups
      .slice()
      .sort((a, b) => Number(b.points_amount || 0) - Number(a.points_amount || 0))[0];
  }
}
