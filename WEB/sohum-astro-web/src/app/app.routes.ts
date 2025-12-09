// app.routes.ts
import { Routes } from '@angular/router';
import { AdminAuthGuard } from './admin/auth/admin-auth.guard';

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

  // 👉 Admin dashboard – PROTECTED
  {
    path: 'dashboard',
    canActivate: [AdminAuthGuard],
    loadComponent: () =>
      import('./pages/dashboard/dashboard.component')
        .then(m => m.DashboardComponent),
  },

  // 👉 Upload APK page – PROTECTED
  {
    path: 'upload-apk',
    canActivate: [AdminAuthGuard],
    loadComponent: () =>
      import('./pages/upload-apk/upload-apk.component')
        .then(m => m.UploadApkComponent),
  },

  // 👉 Sohum conversational register page (normal user)
  {
    path: 'register',
    loadComponent: () =>
      import('./pages/sohum-register/sohum-register.component')
        .then(m => m.RegisterComponent),
  },

  // ⭐️ Normal user dashboard (leave unprotected or use a different guard)
  {
    path: 'user-dashboard',
    loadComponent: () =>
      import('./pages/user-dashboard/user-dashboard.component')
        .then(m => m.UserDashboardComponent),
  },

  // 👉 API Manager – PROTECTED
  {
    path: 'api-manager',
    canActivate: [AdminAuthGuard],
    loadComponent: () =>
      import('./pages/api-manager/api-manager.page').then(
        (m) => m.ApiManagerPage
      ),
  },

  // 👉 API Analytics – PROTECTED
  {
    path: 'api-analytics',
    canActivate: [AdminAuthGuard],
    loadComponent: () =>
      import('./pages/api-analytics/api-analytics.page')
        .then(m => m.ApiAnalyticsPage),
  },

  // 👉 Chip admin – PROTECTED
  {
    path: 'app-chip-admin',
    canActivate: [AdminAuthGuard],
    loadComponent: () =>
      import('./admin/chip-admin.page').then(m => m.ChipAdminPage),
  },

  // 👉 Promotions admin – PROTECTED
  {
    path: 'promotions',
    canActivate: [AdminAuthGuard],
    loadComponent: () =>
      import('./admin/promotions/promotions-admin.component')
        .then(m => m.PromotionsAdminComponent),
  },

  // 👉 Plan management – PROTECTED
  {
    path: 'app-plan-management',
    canActivate: [AdminAuthGuard],
    loadComponent: () =>
      import('./admin/plan-management/plan-management.component')
        .then(m => m.PlanManagementComponent),
  },

  // 👉 Top-up management – PROTECTED
  {
    path: 'app-topup-management',
    canActivate: [AdminAuthGuard],
    loadComponent: () =>
      import('./admin/topup-management/topup-management.component')
        .then(m => m.TopupManagementComponent),
  },
{
  path: 'plan/:planCode',
  loadComponent: () =>
    import('./pages/plan-selected/plan-selected.component')
      .then(m => m.PlanSelectedComponent),
},
{
  path: 'app-horoscope-points-admin',
  canActivate: [AdminAuthGuard],
  loadComponent: () =>
    import('./admin/points-admin/horoscope-points-admin.component')
      .then(m => m.HoroscopePointsAdminComponent),
},
{
  path: 'app-ai-config-admin',
  canActivate: [AdminAuthGuard],
  loadComponent: () =>
    import('./admin/ai-config-admin/ai-config-admin.component')
      .then(m => m.AiConfigAdminComponent),
},
{
  path: 'app-master-admin',
  canActivate: [AdminAuthGuard],
  loadComponent: () =>
    import('./admin/master-admin/master-admin.component')
      .then(m => m.MasterAdminComponent),
},
{
  path: 'app-api-admin',
  canActivate: [AdminAuthGuard],
  loadComponent: () =>
    import('./admin/api-admin/api-admin.component')
      .then(m => m.ApiAdminComponent),
},
{
  path: 'admin/ai-masters',
  loadComponent: () =>
    import('./admin/ai-master-admin/ai-master-admin.component').then(
      (m) => m.AiMasterAdminComponent
    ),
}
,{
  path: 'admin/app-api-job-admin',
  loadComponent: () =>
    import('./admin/api-job-admin/api-job-admin.component').then(
      (m) => m.ApiJobAdminComponent
    ),
}
,
  { path: '**', redirectTo: '' },
];
