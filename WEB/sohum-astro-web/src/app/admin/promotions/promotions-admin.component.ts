import {
  Component,
  OnInit,
  computed,
  signal,
  WritableSignal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AdminHeaderComponent } from '../../shared/admin-header/admin-header.component';

import {
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import {
  PromotionsAdminService,
  AdminPromotion,
  PromoStats,
  PromoCode,
  PromoUsageRow,
} from '../../services/promotions-admin.service';
import { Router } from '@angular/router';
@Component({
  standalone: true,
  selector: 'app-promotions-admin',
  imports: [CommonModule, ReactiveFormsModule,AdminHeaderComponent],
  templateUrl: './promotions-admin.component.html',
  styleUrls: ['./promotions-admin.component.scss'],
})
export class PromotionsAdminComponent implements OnInit {
  // state
  promotions: WritableSignal<AdminPromotion[]> = signal([]);
  selectedPromotion: WritableSignal<AdminPromotion | null> = signal(null);
  promoStats: WritableSignal<PromoStats | null> = signal(null);
  promoCodes: WritableSignal<PromoCode[]> = signal([]);
  promoUsage: WritableSignal<PromoUsageRow[]> = signal([]);

  // ui control signals
  isLoading = signal(false);
  isSaving = signal(false);
  isCodesLoading = signal(false);
  isUsageLoading = signal(false);
  isDrawerOpen = signal(false);
  isCreateMode = signal(true);
  isViewMode = signal(false);

  // NEW: assignment panel toggle
  showAssignmentPanel = signal(false);

  // banner error
  errorMessage = signal<string | null>(null);

  // filters
  filterStatus = signal<string>('active');
  filterKind = signal<string>('');

  // metadata text backing the textarea
  metadataText = signal<string>('{}');

  // usage filter (for analytics table)
  usageFilter = signal<'all' | 'redeemed' | 'pending' | 'expired'>('all');

  filteredUsage = computed(() => {
    const filter = this.usageFilter();
    const rows = this.promoUsage();
    if (filter === 'all') return rows;
    return rows.filter((r) => r.status === filter);
  });

  redemptionRate = computed(() => {
    const stats = this.promoStats();
    const u = stats?.usage;
    if (!u) return 0;
    const total =
      (u.redeemed_count || 0) +
      (u.pending_count || 0) +
      (u.expired_count || 0);
    if (!total) return 0;
    return Math.round(((u.redeemed_count || 0) / total) * 100);
  });

  // dashboard summaries
  totalActive = computed(
    () => this.promotions().filter((p) => p.status === 'active').length
  );
  totalDraft = computed(
    () => this.promotions().filter((p) => p.status === 'draft').length
  );
  totalPaused = computed(
    () => this.promotions().filter((p) => p.status === 'paused').length
  );
  totalExpired = computed(
    () => this.promotions().filter((p) => p.status === 'expired').length
  );

  totalPotentialPoints = computed(() =>
    this.promotions().reduce((sum, p) => {
      if (p.max_global_redemptions && p.points) {
        return sum + p.max_global_redemptions * p.points;
      }
      return sum;
    }, 0)
  );

  promoForm!: FormGroup;
  codeGenForm!: FormGroup;

  // NEW: assignment form
  assignmentForm!: FormGroup;

  constructor(
    private promosSvc: PromotionsAdminService,
    private fb: FormBuilder,
    private router: Router,
  ) {}

  ngOnInit(): void {
    this.codeGenForm = this.fb.group({
    prefix: ['SOHUM-', []],   // or whatever fixed prefix you want
    count: [50, []],
  });
    this.buildForms();
    this.loadPromotions();
  }

  private buildForms(): void {
    this.promoForm = this.fb.group({
      id: [null],
      kind: ['global_code', Validators.required],
      code: [null],
      name: ['', [Validators.required, Validators.minLength(3)]],
      description: [''],
      points: [10, [Validators.required, Validators.min(0)]],
      days_valid: [7, [Validators.required, Validators.min(0)]],
      start_at: [this.toIsoLocalDateTime(new Date()), Validators.required],
      end_at: [
        this.toIsoLocalDateTime(this.addDays(new Date(), 30)),
        Validators.required,
      ],
      status: ['draft'],
      max_global_redemptions: [null],
      max_per_user: [1],
      metadata: [{}],
    });

    this.codeGenForm = this.fb.group({
      prefix: ['SOHUM-', [Validators.required, Validators.minLength(2)]],
      count: [
        50,
        [Validators.required, Validators.min(1), Validators.max(1000)],
      ],
    });

    // NEW: assignment form (group-based rules, no per-user)
    this.assignmentForm = this.fb.group({
      enable_for_all: [true],
      target_new_users: [false],
      target_premium_users: [false],
      target_free_users: [false],
      target_birthday_week: [false],
      target_inactive_30d: [false],
      zodiac_signs: [[] as string[]],
      max_assignments_per_day: [null],
    });
  }

  private toIsoLocalDateTime(d: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return (
      d.getFullYear() +
      '-' +
      pad(d.getMonth() + 1) +
      '-' +
      pad(d.getDate()) +
      'T' +
      pad(d.getHours()) +
      ':' +
      pad(d.getMinutes())
    );
  }

  private addDays(d: Date, days: number): Date {
    const nd = new Date(d);
    nd.setDate(nd.getDate() + days);
    return nd;
  }

  // label for the primary button
  primaryButtonLabel(): string {
    if (this.isViewMode()) return 'View Only';

    if (this.isCreateMode()) {
      return this.isSaving() ? 'Saving…' : 'Create Promotion';
    }

    return this.isSaving() ? 'Saving…' : 'Update Promotion';
  }

  // ---------------- filters ----------------

  onStatusFilterChange(value: string): void {
    this.filterStatus.set(value);
    this.loadPromotions();
  }

  onKindFilterChange(value: string): void {
    this.filterKind.set(value);
    this.loadPromotions();
  }

  onUsageFilterChange(value: string): void {
    this.usageFilter.set(value as any);
  }

  // ---------------- load data ----------------

  loadPromotions(): void {
    this.isLoading.set(true);
    this.promosSvc
      .list(this.filterStatus() || undefined, this.filterKind() || undefined)
      .subscribe({
        next: (rows) => {
          this.promotions.set(rows);
          this.isLoading.set(false);
        },
        error: (err) => {
          console.error('Failed to load promotions', err);
          this.isLoading.set(false);
        },
      });
  }

  refreshSelected(): void {
    const sel = this.selectedPromotion();
    if (!sel) return;
    this.promosSvc.get(sel.id).subscribe({
      next: (p) => this.selectedPromotion.set(p),
      error: (err) => console.error('Failed to refresh promo', err),
    });
  }

  // ---------------- selection / drawer ----------------

  // default row click -> edit
  openEdit(promo: AdminPromotion): void {
    this.selectedPromotion.set(promo);
    this.isCreateMode.set(false);
    this.isViewMode.set(false);
    this.isDrawerOpen.set(true);
    this.showAssignmentPanel.set(false);

    this.promoForm.enable();
    this.patchForm(promo);
    this.loadStatsAndUsage(promo.id);
  }

  // view-only mode
  openView(promo: AdminPromotion): void {
    this.selectedPromotion.set(promo);
    this.isCreateMode.set(false);
    this.isViewMode.set(true);
    this.isDrawerOpen.set(true);
    this.showAssignmentPanel.set(false);

    this.patchForm(promo); // just for metadata + internal state
    this.promoForm.disable(); // make sure form is locked
    this.loadStatsAndUsage(promo.id);
  }

  // NEW: open assignment as separate submodule
  openAssignment(promo: AdminPromotion): void {
    this.selectedPromotion.set(promo);
    this.isCreateMode.set(false);
    this.isViewMode.set(false);
    this.isDrawerOpen.set(true);
    this.showAssignmentPanel.set(true);

    this.promoForm.enable();
    this.patchForm(promo);
    this.loadStatsAndUsage(promo.id);
    this.loadAssignment(promo.id);
  }

  // NEW: manual toggle from header button
  toggleAssignmentPanel(): void {
    const current = this.showAssignmentPanel();
    this.showAssignmentPanel.set(!current);

    const sel = this.selectedPromotion();
    if (sel && !current) {
      // just turned ON -> load assignment
      this.loadAssignment(sel.id);
    }
  }

  createNew(): void {
    this.selectedPromotion.set(null);
    this.isCreateMode.set(true);
    this.isViewMode.set(false);
    this.isDrawerOpen.set(true);
    this.showAssignmentPanel.set(false);
    this.promoForm.enable();

    this.promoForm.reset({
      id: null,
      kind: 'global_code',
      code: null,
      name: '',
      description: '',
      points: 10,
      days_valid: 7,
      start_at: this.toIsoLocalDateTime(new Date()),
      end_at: this.toIsoLocalDateTime(this.addDays(new Date(), 30)),
      status: 'draft',
      max_global_redemptions: null,
      max_per_user: 1,
      metadata: {},
    });

    // code editable in create mode
    this.promoForm.get('code')?.enable();

    this.metadataText.set('{}');
    this.promoStats.set(null);
    this.promoCodes.set([]);
    this.promoUsage.set([]);
    this.errorMessage.set(null);

    // reset assignment form as well
    this.assignmentForm.reset({
      enable_for_all: true,
      target_new_users: false,
      target_premium_users: false,
      target_free_users: false,
      target_birthday_week: false,
      target_inactive_30d: false,
      zodiac_signs: [],
      max_assignments_per_day: null,
    });
  }

  closeDrawer(): void {
    this.isDrawerOpen.set(false);
    this.isViewMode.set(false);
    this.isCreateMode.set(true);
    this.showAssignmentPanel.set(false);
    this.promoForm.enable();
    this.errorMessage.set(null);
  }

  private patchForm(p: AdminPromotion): void {
  this.promoForm.patchValue({
    id: p.id,
    kind: p.kind,
    code: p.code ?? null,
    name: p.name,
    description: p.description ?? '',
    points: p.points,
    days_valid: p.days_valid,
    start_at: p.start_at
      ? this.toIsoLocalDateTime(new Date(p.start_at))
      : this.toIsoLocalDateTime(new Date()),
    end_at: p.end_at
      ? this.toIsoLocalDateTime(new Date(p.end_at))
      : this.toIsoLocalDateTime(this.addDays(new Date(), 30)),
    status: p.status,
    max_global_redemptions: p.max_global_redemptions ?? null,
    max_per_user: p.max_per_user ?? 1,
    metadata: p.metadata ?? {},
  });

  // 🔹 ALWAYS keep control enabled; template already uses [readonly]
  this.promoForm.get('code')?.enable();

  this.metadataText.set(JSON.stringify(p.metadata ?? {}, null, 2));
}


  // generate suggested code only when user clicks
  suggestCode(): void {
    if (!this.isCreateMode()) return;

    const rawName = (this.promoForm.get('name')?.value || 'PROMO')
      .toString()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    const suffix = Math.floor(100 + Math.random() * 900);
    const code = `${rawName || 'PROMO'}-${suffix}`.substring(0, 20);

    this.promoForm.patchValue({ code });
  }

  // metadata textarea handler
  onMetadataInput(raw: string): void {
    this.metadataText.set(raw);
    try {
      const parsed = raw ? JSON.parse(raw) : {};
      this.promoForm.patchValue({ metadata: parsed });
    } catch (e) {
      console.warn('Invalid metadata JSON', e);
    }
  }

  // ---------------- stats / codes / usage ----------------

  loadStatsAndUsage(promoId: string): void {
    this.isCodesLoading.set(true);
    this.isUsageLoading.set(true);

    this.promosSvc.stats(promoId).subscribe({
      next: (stats) => {
        this.promoStats.set(stats);
      },
      error: (err) => console.error('Failed to load stats', err),
    });

    this.promosSvc.listCodes(promoId).subscribe({
      next: (rows) => {
        this.promoCodes.set(rows);
        this.isCodesLoading.set(false);
      },
      error: (err) => {
        console.error('Failed to load codes', err);
        this.isCodesLoading.set(false);
      },
    });

    this.promosSvc.listUsage(promoId).subscribe({
      next: (rows) => {
        this.promoUsage.set(rows);
        this.isUsageLoading.set(false);
      },
      error: (err) => {
        console.error('Failed to load usage', err);
        this.isUsageLoading.set(false);
      },
    });
  }

  // ---------------- assignment (NEW) ----------------

  private loadAssignment(promoId: string): void {
    this.promosSvc.getAssignment(promoId).subscribe({
      next: (cfg: any) => {
        const c = cfg || {};
        this.assignmentForm.patchValue({
          enable_for_all: !!c.enable_for_all,
          target_new_users: !!c.target_new_users,
          target_premium_users: !!c.target_premium_users,
          target_free_users: !!c.target_free_users,
          target_birthday_week: !!c.target_birthday_week,
          target_inactive_30d: !!c.target_inactive_30d,
          zodiac_signs: c.zodiac_signs || [],
          max_assignments_per_day:
            typeof c.max_assignments_per_day === 'number'
              ? c.max_assignments_per_day
              : null,
        });
      },
      error: (err) => {
        console.error('Failed to load assignment config', err);
      },
    });
  }

  saveAssignment(): void {
    const promo = this.selectedPromotion();
    if (!promo) return;

    if (this.assignmentForm.invalid) {
      this.assignmentForm.markAllAsTouched();
      return;
    }

    const raw = this.assignmentForm.value;

    const config = {
      enable_for_all: !!raw.enable_for_all,
      target_new_users: !!raw.target_new_users,
      target_premium_users: !!raw.target_premium_users,
      target_free_users: !!raw.target_free_users,
      target_birthday_week: !!raw.target_birthday_week,
      target_inactive_30d: !!raw.target_inactive_30d,
      zodiac_signs: raw.zodiac_signs || [],
      max_assignments_per_day:
        raw.max_assignments_per_day != null &&
        raw.max_assignments_per_day !== ''
          ? Number(raw.max_assignments_per_day)
          : null,
    };

    this.promosSvc.saveAssignment(promo.id, config).subscribe({
      next: () => {
        console.log('Assignment rules saved');
        this.showAssignmentPanel.set(false);
      },
      error: (err) => {
        console.error('Failed to save assignment rules', err);
        const msg =
          err?.error?.error ||
          err?.message ||
          'Failed to save assignment rules.';
        this.errorMessage.set(msg);
      },
    });
  }

  // ---------------- save / delete (existing) ----------------

  savePromotion(): void {
  // safety: never save in view-only mode
  if (this.isViewMode()) {
    return;
  }

  // also don’t mix with assignment panel
  if (this.showAssignmentPanel()) {
    return;
  }

  this.errorMessage.set(null);

  if (this.promoForm.invalid) {
    this.promoForm.markAllAsTouched();
    this.errorMessage.set('Please fill in all required fields.');
    return;
  }

  const raw = this.promoForm.value;

  if (!raw.name || !raw.kind) {
    this.errorMessage.set('Kind and Name are required.');
    this.promoForm.markAllAsTouched();
    return;
  }
    const selected = this.selectedPromotion(); // 🔹 this was missing
 // 🔹 always pick up code from form OR selected row
  const effectiveCode = (raw.code ?? selected?.code ?? '').toString().trim();
  // 🔹 NEW: require code for global_code promos
  if (raw.kind === 'global_code') {
    const codeVal = (raw.code ?? '').toString().trim();
    if (!codeVal) {
      this.errorMessage.set('Code is required for Global code promotions.');
      this.promoForm.get('code')?.setErrors({ required: true });
      this.promoForm.get('code')?.markAsTouched();
      return;
    }
  }

  if (raw.points == null || Number(raw.points) <= 0) {
    this.errorMessage.set('Points must be greater than 0.');
    this.promoForm.get('points')?.setErrors({ min: true });
    this.promoForm.get('points')?.markAsTouched();
    return;
  }

  if (raw.days_valid == null || Number(raw.days_valid) <= 0) {
    this.errorMessage.set('Days valid must be at least 1.');
    this.promoForm.get('days_valid')?.setErrors({ min: true });
    this.promoForm.get('days_valid')?.markAsTouched();
    return;
  }

  const start = raw.start_at ? new Date(raw.start_at) : null;
  const end = raw.end_at ? new Date(raw.end_at) : null;

  if (!start || !end || isNaN(start.getTime()) || isNaN(end.getTime())) {
    this.errorMessage.set('Start and End date/time are required.');
    this.promoForm.get('start_at')?.markAsTouched();
    this.promoForm.get('end_at')?.markAsTouched();
    return;
  }

  if (end <= start) {
    this.errorMessage.set('End date must be after Start date.');
    this.promoForm.get('end_at')?.setErrors({ afterStart: true });
    this.promoForm.get('end_at')?.markAsTouched();
    return;
  }

  this.isSaving.set(true);

  const payload = {
    kind: raw.kind,
    code: effectiveCode || null, // ← always string or null
    name: raw.name,
    description: raw.description || null,
    points: Number(raw.points),
    days_valid: Number(raw.days_valid),
    start_at: start.toISOString(),
    end_at: end.toISOString(),
    max_global_redemptions:
      raw.max_global_redemptions !== null &&
      raw.max_global_redemptions !== undefined
        ? Number(raw.max_global_redemptions)
        : null,
    max_per_user:
      raw.max_per_user !== null && raw.max_per_user !== undefined
        ? Number(raw.max_per_user)
        : null,
    metadata: raw.metadata || {},
  };

  const id = raw.id as string | null;

  const obs = id
    ? this.promosSvc.update(id, { ...payload, status: raw.status })
    : this.promosSvc.create(payload);

  obs.subscribe({
    next: (p) => {
      this.isSaving.set(false);
      this.isCreateMode.set(false);
      this.selectedPromotion.set(p);
      this.patchForm(p);
      this.loadPromotions();
      this.loadStatsAndUsage(p.id);
      this.errorMessage.set(null);
    },
    error: (err) => {
      console.error('Save failed', err);
      const msg =
        err?.error?.error ||
        err?.message ||
        'Save failed. Please check the fields and try again.';
      this.errorMessage.set(msg);
      this.isSaving.set(false);
    },
  });
}

  setStatus(promo: AdminPromotion, status: string): void {
    this.promosSvc.update(promo.id, { status: status as any }).subscribe({
      next: (p) => {
        this.selectedPromotion.set(p);
        this.promoForm.patchValue({ status: p.status });
        this.loadPromotions();
      },
      error: (err) => console.error('Failed to update status', err),
    });
  }

  deletePromotion(promo: AdminPromotion): void {
    if (!window.confirm(`Archive promotion "${promo.name}"?`)) return;
    this.setStatus(promo, 'expired');
    this.closeDrawer();
  }

  generateCodes(): void {
    if (this.codeGenForm.invalid) {
      this.codeGenForm.markAllAsTouched();
      return;
    }
    const promo = this.selectedPromotion();
    if (!promo) return;

    this.isCodesLoading.set(true);

    const { prefix, count } = this.codeGenForm.value;
    this.promosSvc.generateCodes(promo.id, prefix, Number(count)).subscribe({
      next: (res) => {
        this.promoCodes.set(res.codes);
        this.isCodesLoading.set(false);
      },
      error: (err) => {
        console.error('Failed to generate codes', err);
        this.isCodesLoading.set(false);
      },
    });
  }

  // helpers
  statusBadgeClass(status: string): string {
    switch (status) {
      case 'active':
        return 'status-pill status-active';
      case 'draft':
        return 'status-pill status-draft';
      case 'paused':
        return 'status-pill status-paused';
      case 'expired':
        return 'status-pill status-expired';
      default:
        return 'status-pill';
    }
  }

  budgetEstimate(promo: AdminPromotion): string {
    if (!promo.max_global_redemptions) return 'Unlimited';
    return `${promo.max_global_redemptions * promo.points} pts`;
  }
   goBack(): void {
    // If you have a dashboard route, use that:
    // this.router.navigate(['/admin']);
    // or just go to previous page:
    window.history.back();
  }

  logout(): void {
    // Hook into your real logout logic here
    // this.auth.logout();

    localStorage.removeItem('auth_token');
    this.router.navigate(['/auth/login']);
  }

}
