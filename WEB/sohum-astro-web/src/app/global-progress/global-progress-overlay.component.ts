// src/app/shared/global-progress/global-progress-overlay.component.ts
import { Component } from '@angular/core';
import { NgIf, NgClass, AsyncPipe } from '@angular/common'; // ⬅️ add AsyncPipe
import { GlobalProgressService } from '../services/global-progress.service';
@Component({
  standalone: true,
  selector: 'app-global-progress-overlay',
  imports: [NgIf, NgClass, AsyncPipe],
  template: `
    <div
      class="gp-overlay"
      [class.visible]="(progressService.state$ | async)?.visible"
    >
      <div class="gp-backdrop"></div>

      <ng-container *ngIf="(progressService.state$ | async) as state">
        <div class="gp-card">
          <div class="gp-title">
            {{ state.title || 'Working…' }}
          </div>
          <div class="gp-message">
            {{ state.message || 'Please wait while we sync with the cosmos…' }}
          </div>

          <!-- Determinate bar -->
          <div
            *ngIf="state.progress !== null; else indeterminate"
            class="gp-bar-wrap"
          >
            <div class="gp-bar-track">
              <div
                class="gp-bar-fill"
                [style.width.%]="state.progress"
              ></div>
            </div>
            <div class="gp-percent">
              {{ state.progress | number : '1.0-0' }}%
            </div>
          </div>

          <!-- Indeterminate -->
          <ng-template #indeterminate>
            <div class="gp-spinner-row">
              <div class="gp-spinner"></div>
              <span>Aligning with the cosmic grid…</span>
            </div>
          </ng-template>
        </div>
      </ng-container>
    </div>
  `,
  styleUrls: ['./global-progress-overlay.component.css'],
})
export class GlobalProgressOverlayComponent {
  constructor(public progressService: GlobalProgressService) {}
}