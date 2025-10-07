<!-- HEADER (fixed, always visible) -->
<ion-header translucent="true" class="fixed-header">
  <ion-toolbar class="clear-toolbar">
    <ion-buttons slot="start">
      <ion-button fill="clear" (click)="handleBack()">
        <ion-icon name="chevron-back-outline"></ion-icon>
      </ion-button>
    </ion-buttons>
    <ion-title class="top-title">{{ stepName() }}</ion-title>
  </ion-toolbar>

  <!-- Full-width progress bar -->
  <ion-toolbar class="progress-toolbar">
    <div class="progress-wrap">
      <ion-progress-bar [value]="progressValue()"></ion-progress-bar>
    </div>
  </ion-toolbar>
</ion-header>

<!-- CONTENT (has the background image) -->
<ion-content class="app-bg" [fullscreen]="true">
  <div class="screen-pad">
    <div class="hero">
      <div class="zodiac-hero">
        <!-- Keep your existing hero image on Step 1 -->
        <div class="zodiac-img"
             *ngIf="step() === 1"
             [style.background-image]="'url(assets/images/person-outline.jpg)'"></div>

        <!-- Spotlight Zodiac Wheel only on Step 2 (minimal, isolated) -->
        <div class="zw" *ngIf="step() === 2" [style.--angle]="angleDeg + 'deg'">
          <img class="zw-ring" [src]="ringSrc" alt="zodiac ring" />
          <div class="zw-spotlight" aria-hidden="true"></div>
          <div class="zw-pointer" aria-hidden="true"></div>
        </div>
      </div>

      <h1 class="title">Let’s personalize your experience</h1>
      <p class="sub">
        {{ step() === 1
          ? 'Share your name so we can make your journey more personal and insightful.'
          : 'Tell us your date of birth so we can determine your zodiac sign and tailor your guidance.' }}
      </p>
    </div>

    <div class="glass-card">
      <!-- STEP 1 -->
      <section *ngIf="step() === 1">
        <ion-item class="field" lines="none">
          <ion-label position="stacked"> Name <span class="req">*</span></ion-label>
          <ion-input placeholder="Enter your name" [(ngModel)]="name" type="text" required></ion-input>
        </ion-item>

        <div class="btns">
          <ion-button class="cta" expand="block" (click)="next()" [disabled]="!name?.trim()">Save</ion-button>
        </div>
      </section>

      <!-- STEP 2 -->
      <section *ngIf="step() === 2">
        <div class="row-3">
          <ion-item class="field" lines="none">
            <ion-label position="stacked">Year</ion-label>
            <ion-select interface="popover" placeholder="Year"
                        [(ngModel)]="year"
                        (ionChange)="recalcDays(); onDobChange()">
              <ion-select-option *ngFor="let y of years" [value]="y">{{ y }}</ion-select-option>
            </ion-select>
          </ion-item>

          <ion-item class="field" lines="none">
            <ion-label position="stacked">Month</ion-label>
            <ion-select interface="popover" placeholder="Month"
                        [(ngModel)]="month"
                        (ionChange)="recalcDays(); onDobChange()">
              <ion-select-option *ngFor="let m of months; index as i" [value]="i+1">{{ m }}</ion-select-option>
            </ion-select>
          </ion-item>

          <ion-item class="field" lines="none">
            <ion-label position="stacked">Day</ion-label>
            <ion-select interface="popover" placeholder="Day"
                        [(ngModel)]="day"
                        (ionChange)="onDobChange()">
              <ion-select-option *ngFor="let d of days" [value]="d">{{ d }}</ion-select-option>
            </ion-select>
          </ion-item>
        </div>

        <div class="btns two">
          <ion-button fill="clear" class="ghost" (click)="goBackToStepOne()">Back</ion-button>
          <ion-button class="cta" (click)="save()" [disabled]="!isDobValid()">Next</ion-button>
        </div>
      </section>
    </div>
  </div>
</ion-content>
