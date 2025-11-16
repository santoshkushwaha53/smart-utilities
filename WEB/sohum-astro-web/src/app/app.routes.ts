// app.routes.ts
import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/home/home').then(m => m.HomeComponent),
  },
  {
    path: 'signin',
    loadComponent: () =>
      import('./pages/signin/signin').then(m => m.SigninComponent),
  },
  {
    path: 'feature/:slug',
    loadComponent: () =>
      import('./pages/feature/feature').then(m => m.FeaturePage),
  },
  {
    path: 'privacy-policy',
    loadComponent: () =>
      import('./pages/privacy-policy/privacy-policy.component')
        .then(m => m.PrivacyPolicyComponent),
  },
  {
    path: 'terms-of-service',
    loadComponent: () =>
      import('./pages/terms-of-service/terms-of-service.component')
        .then(m => m.TermsOfServiceComponent),
  },
  {
    path: 'cookie-policy',
    loadComponent: () =>
      import('./pages/cookie-policy/cookie-policy.component')
        .then(m => m.CookiePolicyComponent),
  },
  {
    path: 'data-protection',
    loadComponent: () =>
      import('./pages/data-protection/data-protection.component')
        .then(m => m.DataProtectionComponent),
  },

  // 👉 Admin dashboard (already there)
  {
    path: 'dashboard',
    loadComponent: () =>
      import('./pages/dashboard/dashboard.component')
        .then(m => m.DashboardComponent),
  },

  // 👉 Upload APK page (admin tool)
  {
    path: 'upload-apk',
    loadComponent: () =>
      import('./pages/upload-apk/upload-apk.component')
        .then(m => m.UploadApkComponent),
  },

  // 👉 Sohum conversational register page
  {
    path: 'register',
    loadComponent: () =>
      import('./pages/sohum-register/sohum-register.component')
        .then(m => m.RegisterComponent),
  },

  // ⭐️ NEW: Normal user dashboard
  {
    path: 'user-dashboard',
    loadComponent: () =>
      import('./pages/user-dashboard/user-dashboard.component')
        .then(m => m.UserDashboardComponent),
  },

  { path: '**', redirectTo: '' },
];
