// src/app/admin/points-admin/horoscope-points-admin.component.ts
import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { AdminHeaderComponent } from '../../shared/admin-header/admin-header.component';
type Tier = 'free' | 'lite' | 'pro';

interface ServiceConfig {
  id: string;
  name: string;
  category: string;
  basePoints: number;
  freeChats: number;
}

interface ServiceDto {
  id: string;
  name: string;
  category: string;
  base_points: number;
  free_chats: number;
  is_active?: boolean;
}

interface MultipliersDto {
  free: number;
  lite: number;
  pro: number;
}

type StatusType = 'default' | 'success' | 'error' | 'pending' | 'info';

@Component({
  selector: 'app-horoscope-points-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, HttpClientModule,AdminHeaderComponent],
  templateUrl: './horoscope-points-admin.component.html',
  styleUrls: ['./horoscope-points-admin.component.scss'],
})
export class HoroscopePointsAdminComponent implements OnInit, OnDestroy {
  private readonly apiBase = `${environment.apiBase}/admin/points`;

  /* ------------ Default services (used only as fallback / reset) ------------ */
  readonly defaultServices: ServiceConfig[] = [
    {
      id: 'daily',
      name: 'Daily Horoscope',
      category: 'Quick Insight',
      basePoints: 5,
      freeChats: 0,
    },
    {
      id: 'weekly',
      name: 'Weekly Forecast',
      category: 'Guidance',
      basePoints: 15,
      freeChats: 0,
    },
    {
      id: 'love',
      name: 'Love Compatibility Reading',
      category: 'Love & Relationships',
      basePoints: 25,
      freeChats: 0,
    },
    {
      id: 'career',
      name: 'Career Path Reading',
      category: 'Career',
      basePoints: 30,
      freeChats: 0,
    },
    {
      id: 'premium',
      name: 'Premium In-Depth Horoscope',
      category: 'Premium',
      basePoints: 40,
      freeChats: 0,
    },
    {
      id: 'basic_birth_chart',
      name: 'Basic Birth Chart',
      category: 'Birth Chart',
      basePoints: 50,
      freeChats: 5,
    },
    {
      id: 'detailed_birth_chart',
      name: 'Detailed Birth Chart',
      category: 'Birth Chart',
      basePoints: 120,
      freeChats: 0,
    },
    {
      id: 'birth_chart_explanation',
      name: 'Birth Chart with Explanation',
      category: 'Birth Chart',
      basePoints: 180,
      freeChats: 10,
    },
    {
      id: 'birth_chart_pdf',
      name: 'Detailed Chart with Explanation + PDF Download',
      category: 'Birth Chart Premium',
      basePoints: 300,
      freeChats: 15,
    },
  ];

  /* ------------ State ------------ */
  services: ServiceConfig[] = [];

  currentTier: Tier = 'pro';

  tierMultipliers: Record<Tier, number> = {
    free: 1.5,
    lite: 1.2,
    pro: 1.0,
  };

  // bound to sliders
  freeMultiplier = 1.5;
  liteMultiplier = 1.2;
  proMultiplier = 1.0;

  // status bar
  statusMessage = 'Loading configuration from server…';
  statusType: StatusType = 'info';
  private statusTimeoutId: any = null;

  // service modal
  showServiceModal = false;
  editingServiceId: string | null = null;
  deleteConfirmPending = false;
  private deleteConfirmTimeoutId: any = null;

  serviceForm = {
    id: '',
    name: '',
    category: '',
    basePoints: 0,
    freeChats: 0,
  };

  // tier modal
  showTierModal = false;

  constructor(private http: HttpClient) {}

  /* ------------ lifecycle ------------ */
  ngOnInit(): void {
    this.loadFromApi();
  }

  ngOnDestroy(): void {
    if (this.statusTimeoutId) clearTimeout(this.statusTimeoutId);
    if (this.deleteConfirmTimeoutId) clearTimeout(this.deleteConfirmTimeoutId);
  }

  /* ------------ API helpers ------------ */

  private loadFromApi(): void {
    // 1) Load services
    this.http.get<ServiceDto[]>(`${this.apiBase}/services`).subscribe({
      next: (rows) => {
        if (rows && rows.length) {
          this.services = rows.map((r) => ({
            id: r.id,
            name: r.name,
            category: r.category,
            basePoints: r.base_points,
            freeChats: r.free_chats ?? 0,
          }));
          this.showStatus('Service configuration loaded from server.', 'info');
        } else {
          // fallback to defaults if DB empty
          this.resetToDefaults(false);
          this.showStatus(
            'No services found in DB. Using default config.',
            'info',
          );
        }
      },
      error: () => {
        // fallback to defaults if API fails
        this.resetToDefaults(false);
        this.showStatus(
          'Failed to load services from server. Using default config.',
          'error',
        );
      },
    });

    // 2) Load tier multipliers
    this.http.get<MultipliersDto>(`${this.apiBase}/multipliers`).subscribe({
      next: (m) => {
        if (m) {
          this.tierMultipliers = {
            free: m.free,
            lite: m.lite,
            pro: m.pro,
          };
          this.freeMultiplier = m.free;
          this.liteMultiplier = m.lite;
          this.proMultiplier = m.pro;
        }
      },
      error: () => {
        // keep defaults if API fails
        this.showStatus(
          'Failed to load tier multipliers. Using default values.',
          'error',
        );
      },
    });
  }

  private saveServicesToApi(): void {
    const payload: ServiceDto[] = this.services.map((s) => ({
      id: s.id,
      name: s.name,
      category: s.category,
      base_points: s.basePoints,
      free_chats: s.freeChats ?? 0,
      is_active: true,
    }));

    this.http
      .post<{ ok: boolean; count: number }>(
        `${this.apiBase}/services`,
        payload,
      )
      .subscribe({
        next: () => {
          this.showStatus(
            'Service configuration saved to database.',
            'success',
          );
        },
        error: () => {
          this.showStatus(
            'Failed to save services to database.',
            'error',
          );
        },
      });
  }

  private saveMultipliersToApi(): void {
    const payload: MultipliersDto = {
      free: this.tierMultipliers.free,
      lite: this.tierMultipliers.lite,
      pro: this.tierMultipliers.pro,
    };

    this.http
      .put<{ ok: boolean }>(`${this.apiBase}/multipliers`, payload)
      .subscribe({
        next: () => {
          this.showStatus(
            'Tier multipliers saved to database.',
            'success',
          );
        },
        error: () => {
          this.showStatus(
            'Failed to save tier multipliers.',
            'error',
          );
        },
      });
  }

  /* ------------ helpers ------------ */
  private cloneDefaults(): ServiceConfig[] {
    return this.defaultServices.map((s) => ({ ...s }));
  }

  calculatePoints(service: ServiceConfig): number {
    const factor = this.tierMultipliers[this.currentTier] ?? 1;
    return Math.round(service.basePoints * factor);
  }

  getTierLabel(tier: Tier): string {
    if (tier === 'free') return 'Free User (Cosmic Visitor) - Higher Points';
    if (tier === 'lite') return 'Lite User - Moderate Points';
    return 'Pro User - Lower Points';
  }

  onTierChange(value: string): void {
    const tier = value as Tier;
    this.currentTier = tier;
    this.showStatus(`Viewing prices for ${this.getTierLabel(tier)}`, 'info');
  }

  /* ------------ free chats +/- ------------ */
  changeFreeChats(service: ServiceConfig, delta: number): void {
    const next = Math.max(0, (service.freeChats || 0) + delta);
    service.freeChats = next;
    this.showStatus('Pending changes · Not saved', 'pending');
  }

  onFreeChatsChange(service: ServiceConfig, value: string | number): void {
    let v = Number(value);
    if (isNaN(v) || v < 0) v = 0;
    service.freeChats = v;
    this.showStatus('Pending changes · Not saved', 'pending');
  }

  resetService(service: ServiceConfig): void {
    const def = this.defaultServices.find((d) => d.id === service.id);
    if (!def) return;
    service.freeChats = def.freeChats || 0;
    this.showStatus(`Points reset for "${def.name}"`, 'info');
  }

  /* ------------ service modal ------------ */
  openAddService(): void {
    this.editingServiceId = null;
    this.deleteConfirmPending = false;
    this.serviceForm = {
      id: '',
      name: '',
      category: '',
      basePoints: 0,
      freeChats: 0,
    };
    this.showServiceModal = true;
  }

  openEditService(service: ServiceConfig): void {
    this.editingServiceId = service.id;
    this.deleteConfirmPending = false;
    this.serviceForm = {
      id: service.id,
      name: service.name,
      category: service.category,
      basePoints: service.basePoints,
      freeChats: service.freeChats || 0,
    };
    this.showServiceModal = true;
  }

  closeServiceModal(): void {
    this.showServiceModal = false;
    this.editingServiceId = null;
    this.deleteConfirmPending = false;

    if (this.deleteConfirmTimeoutId) {
      clearTimeout(this.deleteConfirmTimeoutId);
      this.deleteConfirmTimeoutId = null;
    }
  }

  saveService(): void {
    const form = this.serviceForm;

    const idSanitized = form.id
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_');

    const serviceData: ServiceConfig = {
      id: idSanitized,
      name: form.name.trim(),
      category: form.category.trim(),
      basePoints: Number(form.basePoints) || 0,
      freeChats: Number(form.freeChats) || 0,
    };

    if (!serviceData.id || !serviceData.name || !serviceData.category) {
      this.showStatus('Please fill in all required fields', 'error');
      return;
    }

    if (this.editingServiceId) {
      const idx = this.services.findIndex(
        (s) => s.id === this.editingServiceId,
      );
      if (idx !== -1) {
        this.services[idx] = { ...this.services[idx], ...serviceData };
        this.showStatus(
          `Service "${serviceData.name}" updated locally (not yet saved).`,
          'info',
        );
      }
    } else {
      const exists = this.services.find((s) => s.id === serviceData.id);
      if (exists) {
        this.showStatus(
          'Service ID already exists. Please use a unique ID.',
          'error',
        );
        return;
      }
      this.services.push(serviceData);
      this.showStatus(
        `Service "${serviceData.name}" added locally (not yet saved).`,
        'info',
      );
    }

    this.closeServiceModal();
  }

  onDeleteServiceClick(): void {
    if (!this.editingServiceId) return;

    if (!this.deleteConfirmPending) {
      this.deleteConfirmPending = true;
      if (this.deleteConfirmTimeoutId) {
        clearTimeout(this.deleteConfirmTimeoutId);
      }
      this.deleteConfirmTimeoutId = setTimeout(() => {
        this.deleteConfirmPending = false;
      }, 3000);
      return;
    }

    const service = this.services.find((s) => s.id === this.editingServiceId);
    if (!service) return;

    this.services = this.services.filter(
      (s) => s.id !== this.editingServiceId,
    );
    this.closeServiceModal();
    this.showStatus(
      `Service "${service.name}" deleted locally (not yet saved).`,
      'info',
    );
  }

  /* ------------ tier modal ------------ */
  openTierModal(): void {
    this.freeMultiplier = this.tierMultipliers.free;
    this.liteMultiplier = this.tierMultipliers.lite;
    this.proMultiplier = this.tierMultipliers.pro;
    this.showTierModal = true;
  }

  closeTierModal(): void {
    this.showTierModal = false;
  }

  applyTierMultipliers(): void {
    this.tierMultipliers.free = Number(this.freeMultiplier);
    this.tierMultipliers.lite = Number(this.liteMultiplier);
    this.tierMultipliers.pro = Number(this.proMultiplier);
    this.showTierModal = false;

    // save to backend
    this.saveMultipliersToApi();
  }

  /* ------------ reset & save ------------ */
  resetToDefaults(showStatusFlag: boolean = true): void {
    this.services = this.cloneDefaults();
    this.tierMultipliers = {
      free: 1.5,
      lite: 1.2,
      pro: 1.0,
    };
    this.currentTier = 'pro';

    this.freeMultiplier = this.tierMultipliers.free;
    this.liteMultiplier = this.tierMultipliers.lite;
    this.proMultiplier = this.tierMultipliers.pro;

    if (showStatusFlag) {
      this.showStatus(
        'All services reset to default values locally. Click Save to persist.',
        'info',
      );
    }
  }

  saveSession(): void {
    // Save services + (optionally) multipliers
    this.saveServicesToApi();
    // If you want to always save multipliers together, uncomment:
    // this.saveMultipliersToApi();
  }

  /* ------------ status bar ------------ */
  showStatus(message: string, type: StatusType): void {
    this.statusMessage = message;
    this.statusType = type;

    if (this.statusTimeoutId) {
      clearTimeout(this.statusTimeoutId);
      this.statusTimeoutId = null;
    }

    if (type === 'success' || type === 'info') {
      this.statusTimeoutId = setTimeout(() => {
        this.statusMessage =
          'Changes are not saved permanently in this demo.';
        this.statusType = 'default';
      }, 3000);
    }
  }
}
