// app.routes.ts
import { Routes } from '@angular/router';
import { AdminAuthGuard } from './admin/auth/admin-auth.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/home/home').then(m => m.HomeComponent),
  },
  {
    path: 'signin',
    loadComponent: () => import('./pages/signin/signin').then(m => m.SigninComponent),
  },
  {
    path: 'feature/:slug',
    loadComponent: () => import('./pages/feature/feature').then(m => m.FeaturePage),
  },
  {
    path: 'privacy-policy',
    loadComponent: () =>
      import('./pages/privacy-policy/privacy-policy.component').then(m => m.PrivacyPolicyComponent),
  },
  {
    path: 'terms-of-service',
    loadComponent: () =>
      import('./pages/terms-of-service/terms-of-service.component').then(m => m.TermsOfServiceComponent),
  },
  {
    path: 'cookie-policy',
    loadComponent: () =>
      import('./pages/cookie-policy/cookie-policy.component').then(m => m.CookiePolicyComponent),
  },
  {
    path: 'data-protection',
    loadComponent: () =>
      import('./pages/data-protection/data-protection.component').then(m => m.DataProtectionComponent),
  },

  // Admin – PROTECTED
  {
    path: 'dashboard',
    canActivate: [AdminAuthGuard],
    loadComponent: () =>
      import('./pages/dashboard/dashboard.component').then(m => m.DashboardComponent),
  },
  {
    path: 'upload-apk',
    canActivate: [AdminAuthGuard],
    loadComponent: () =>
      import('./pages/upload-apk/upload-apk.component').then(m => m.UploadApkComponent),
  },
  {
    path: 'api-manager',
    canActivate: [AdminAuthGuard],
    loadComponent: () => import('./pages/api-manager/api-manager.page').then(m => m.ApiManagerPage),
  },
  {
    path: 'api-analytics',
    canActivate: [AdminAuthGuard],
    loadComponent: () =>
      import('./pages/api-analytics/api-analytics.page').then(m => m.ApiAnalyticsPage),
  },
  {
    path: 'app-chip-admin',
    canActivate: [AdminAuthGuard],
    loadComponent: () => import('./admin/chip-admin.page').then(m => m.ChipAdminPage),
  },
  {
    path: 'promotions',
    canActivate: [AdminAuthGuard],
    loadComponent: () =>
      import('./admin/promotions/promotions-admin.component').then(m => m.PromotionsAdminComponent),
  },
  {
    path: 'app-plan-management',
    canActivate: [AdminAuthGuard],
    loadComponent: () =>
      import('./admin/plan-management/plan-management.component').then(m => m.PlanManagementComponent),
  },
  {
    path: 'app-topup-management',
    canActivate: [AdminAuthGuard],
    loadComponent: () =>
      import('./admin/topup-management/topup-management.component').then(m => m.TopupManagementComponent),
  },
  {
    path: 'app-horoscope-points-admin',
    canActivate: [AdminAuthGuard],
    loadComponent: () =>
      import('./admin/points-admin/horoscope-points-admin.component').then(m => m.HoroscopePointsAdminComponent),
  },
  {
    path: 'app-ai-config-admin',
    canActivate: [AdminAuthGuard],
    loadComponent: () =>
      import('./admin/ai-config-admin/ai-config-admin.component').then(m => m.AiConfigAdminComponent),
  },
  {
    path: 'app-master-admin',
    canActivate: [AdminAuthGuard],
    loadComponent: () =>
      import('./admin/master-admin/master-admin.component').then(m => m.MasterAdminComponent),
  },
  {
    path: 'app-api-admin',
    canActivate: [AdminAuthGuard],
    loadComponent: () => import('./admin/api-admin/api-admin.component').then(m => m.ApiAdminComponent),
  },
  {
    path: 'admin/ai-masters',
    canActivate: [AdminAuthGuard],
    loadComponent: () =>
      import('./admin/ai-master-admin/ai-master-admin.component').then(m => m.AiMasterAdminComponent),
  },
  {
    path: 'admin/app-api-job-admin',
    canActivate: [AdminAuthGuard],
    loadComponent: () =>
      import('./admin/api-job-admin/api-job-admin.component').then(m => m.ApiJobAdminComponent),
  },

  // Normal user pages
  {
    path: 'register',
    loadComponent: () =>
      import('./pages/sohum-register/sohum-register.component').then(m => m.RegisterComponent),
  },
  {
    path: 'user-dashboard',
    loadComponent: () =>
      import('./pages/user-dashboard/user-dashboard.component').then(m => m.UserDashboardComponent),
  },
  {
    path: 'plan/:planCode',
    loadComponent: () =>
      import('./pages/plan-selected/plan-selected.component').then(m => m.PlanSelectedComponent),
  },

  // OAuth pages (if you really need a page route here)
  {
    path: 'oauth',
    children: [
      {
        path: 'facebook',
        loadComponent: () =>
          import('./pages/oauth-facebook/oauth-facebook.page').then(m => m.OauthFacebookPage),
      },
    ],
  },

  { path: '**', redirectTo: '' },
];
