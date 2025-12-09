// src/app/admin/plan-management/plan-management.component.ts
import {
  Component,
  OnInit,
  ViewChild,
  ElementRef
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  ReactiveFormsModule,
  FormBuilder,
  FormGroup,
  Validators,
  FormArray
} from '@angular/forms';
import { Router } from '@angular/router';
import { AdminPlanService, SubscriptionPlan } from '../../services/admin-plan.service';
import { tap } from 'rxjs/operators';
import Chart from 'chart.js/auto';
import { AdminHeaderComponent } from '../../shared/admin-header/admin-header.component';

@Component({
  standalone: true,
  selector: 'app-plan-management',
  imports: [CommonModule, ReactiveFormsModule, AdminHeaderComponent],
  templateUrl: './plan-management.component.html',
  styleUrls: ['./plan-management.component.scss']
})
export class PlanManagementComponent implements OnInit {
  plans: SubscriptionPlan[] = [];
  selectedPlan: SubscriptionPlan | null = null;
  form!: FormGroup;
  filterForm!: FormGroup;

  loading = false;
  saving = false;

  showFormModal = false;
  showViewModal = false;
  showAnalysisModal = false;

  @ViewChild('pointsChart') pointsChartRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('regionChart') regionChartRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('tierChart') tierChartRef?: ElementRef<HTMLCanvasElement>;

  private pointsChart?: Chart;
  private regionChart?: Chart;
  private tierChart?: Chart;

  /** WHY: single source of truth for numeric coercion before hitting Zod */
  private static readonly NUMERIC_FIELDS: Array<keyof SubscriptionPlan> = [
    'base_price_usd',
    'local_price',
    'monthly_points',
    'daily_points',
    'rollover_cap',
    'max_profiles',
    'sort_order'
  ];

  constructor(
    private planSvc: AdminPlanService,
    private fb: FormBuilder,
    private router: Router
  ) {}

  get featureBullets(): FormArray<FormGroup> {
    return this.form.get('feature_bullets') as FormArray<FormGroup>;
  }

  get filteredPlans(): SubscriptionPlan[] {
    if (!this.filterForm) return this.plans;

    const { search, region, tier, billing } = this.filterForm.value;

    return this.plans.filter((p) => {
      const s = (search || '').toLowerCase();
      const matchesSearch =
        !s ||
        p.plan_code.toLowerCase().includes(s) ||
        p.display_name.toLowerCase().includes(s);

      const matchesRegion =
        region === 'all' || (p.region_band || 'global') === region;

      const matchesTier = tier === 'all' || p.tier === tier;
      const matchesBilling = billing === 'all' || p.billing_period === billing;

      return matchesSearch && matchesRegion && matchesTier && matchesBilling;
    });
  }

  ngOnInit() {
    this.buildForm();
    this.buildFilterForm();
    this.loadPlans();
  }

  private buildFilterForm() {
    this.filterForm = this.fb.group({
      search: [''],
      region: ['all'],
      tier: ['all'],
      billing: ['all']
    });
  }

  private buildForm() {
    this.form = this.fb.group({
      id: [],
      plan_code: ['', [Validators.required]],
      display_name: ['', [Validators.required]],
      tagline: [''],
      tier: ['lite', Validators.required],
      horoscope_scope: ['select_one', Validators.required],
      billing_period: ['monthly', Validators.required],

      base_price_usd: [0, [Validators.required, Validators.min(0)]],

      region_band: ['global', Validators.required],
      country_code: [''],
      currency_code: ['USD', Validators.required],
      local_price: [0, [Validators.required, Validators.min(0)]],

      monthly_points: [0, [Validators.required, Validators.min(0)]],
      daily_points: [0, [Validators.min(0)]],
      rollover_cap: [0, [Validators.required, Validators.min(0)]],
      max_profiles: [1, [Validators.required, Validators.min(1)]],
      is_ad_free: [false],
      is_most_popular: [false],
      sort_order: [0, [Validators.min(0)]],
      is_active: [true],

      feature_bullets: this.fb.array<FormGroup>([])
    });
  }

  loadPlans() {
    this.loading = true;
    this.planSvc
      .getPlans()
      .pipe(tap(() => (this.loading = false)))
      .subscribe((plans) => {
        this.plans = plans;
        if (this.showAnalysisModal) {
          setTimeout(() => this.buildAnalysisCharts(), 0);
        }
      });
  }

  // ---------- navigation ----------
  goBack() { history.back(); }
  goHome() { this.router.navigateByUrl('/admin'); }
  logout() { this.router.navigateByUrl('/login'); }

  // ---------- CRUD UI ----------
  newPlan() {
    this.selectedPlan = null;
    this.buildForm();
    this.addBullet();
    this.showFormModal = true;
  }

  editPlan(plan: SubscriptionPlan) {
    this.selectedPlan = plan;
    this.buildForm();

    const bullets = this.form.get('feature_bullets') as FormArray;

    (plan.feature_bullets || []).forEach((b) =>
      bullets.push(
        this.fb.group({
          icon: [b.icon || '✦'],
          label: [b.label]
        })
      )
    );

    if (bullets.length === 0) this.addBullet();

    this.form.patchValue({ ...plan, feature_bullets: undefined });

    this.showViewModal = false;
    this.showFormModal = true;
  }

  viewPlan(plan: SubscriptionPlan) {
    this.selectedPlan = plan;
    this.showViewModal = true;
  }

  closeFormModal() { this.showFormModal = false; }
  closeViewModal() { this.showViewModal = false; }

  addBullet() {
    this.featureBullets.push(
      this.fb.group({
        icon: ['✦'],
        label: ['']
      })
    );
  }

  removeBullet(i: number) {
    this.featureBullets.removeAt(i);
  }

  /** Normalize payload for API/Zod */
  private normalizePlanForApi(raw: SubscriptionPlan): SubscriptionPlan {
    const data: any = { ...raw };

    // Coerce numeric fields coming from inputs (often strings) -> numbers
    for (const k of PlanManagementComponent.NUMERIC_FIELDS) {
      const v = (raw as any)[k];
      const n = v === '' || v === null || v === undefined ? undefined : Number(v);
      data[k] = Number.isFinite(n as number) ? (n as number) : 0; // keep server constraints happy
    }

    // Trim strings that can be empty/null
    data.tagline = (raw.tagline ?? '').toString().trim() || null;

    // Uppercase codes if present
    if (data.country_code) data.country_code = String(data.country_code).trim().toUpperCase();
    if (data.currency_code) data.currency_code = String(data.currency_code).trim().toUpperCase();

    // Sanitize bullets
    data.feature_bullets = (raw.feature_bullets || [])
      .filter((b: any) => b && b.label && String(b.label).trim().length)
      .map((b: any) => ({ icon: b.icon || '✦', label: String(b.label).trim() }));

    return data as SubscriptionPlan;
  }

  save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving = true;

    const raw = this.form.value as SubscriptionPlan;
    const payload = this.normalizePlanForApi(raw); // <-- crucial coercion

    const save$ = payload.id
      ? this.planSvc.updatePlan(payload.id, payload)
      : this.planSvc.createPlan(payload);

    save$.subscribe({
      next: () => {
        this.saving = false;
        this.showFormModal = false;
        this.loadPlans();
      },
      error: (err) => {
        console.error(err);
        this.saving = false;
      }
    });
  }

  // ---------- Analysis / charts ----------
  openAnalysis() {
    this.showAnalysisModal = true;
    setTimeout(() => this.buildAnalysisCharts(), 0);
  }

  closeAnalysis() {
    this.showAnalysisModal = false;
    this.destroyCharts();
  }

  private destroyCharts() {
    this.pointsChart?.destroy();
    this.regionChart?.destroy();
    this.tierChart?.destroy();
    this.pointsChart = this.regionChart = this.tierChart = undefined;
  }

  private buildAnalysisCharts() {
    this.destroyCharts();

    const plans = this.plans.filter((p) => p.is_active);

    if (this.pointsChartRef) {
      const labels = plans.map((p) => p.plan_code);
      const data = plans.map((p) => p.monthly_points || 0);

      this.pointsChart = new Chart(this.pointsChartRef.nativeElement, {
        type: 'bar',
        data: {
          labels,
          datasets: [{ label: 'Points / month', data }]
        },
        options: {
          responsive: true,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: '#cfd3ff' } },
            y: { ticks: { color: '#cfd3ff' } }
          }
        }
      });
    }

    if (this.regionChartRef) {
      const counts: Record<string, number> = {};
      for (const p of plans) {
        const key = p.region_band || 'global';
        counts[key] = (counts[key] || 0) + 1;
      }
      const labels = Object.keys(counts);
      const data = labels.map((k) => counts[k]);

      this.regionChart = new Chart(this.regionChartRef.nativeElement, {
        type: 'bar',
        data: { labels, datasets: [{ label: 'Plans', data }] },
        options: {
          responsive: true,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: '#cfd3ff' } },
            y: { ticks: { color: '#cfd3ff', precision: 0 } }
          }
        }
      });
    }

    if (this.tierChartRef) {
      const tiers: Record<string, { sum: number; count: number }> = {};
      for (const p of plans) {
        const key = p.tier;
        const price = Number(p.local_price || 0);
        if (!tiers[key]) tiers[key] = { sum: 0, count: 0 };
        tiers[key].sum += price;
        tiers[key].count += 1;
      }
      const labels = Object.keys(tiers);
      const data = labels.map((k) => (tiers[k].count ? tiers[k].sum / tiers[k].count : 0));

      this.tierChart = new Chart(this.tierChartRef.nativeElement, {
        type: 'doughnut',
        data: { labels, datasets: [{ label: 'Avg local price', data }] },
        options: {
          responsive: true,
          plugins: {
            legend: { position: 'bottom', labels: { color: '#cfd3ff' } }
          }
        }
      });
    }
  }
}
