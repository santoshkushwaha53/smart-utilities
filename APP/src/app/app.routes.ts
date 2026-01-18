// src/app/app.routes.ts
import { Routes } from '@angular/router';
import { canMatchGuestDetails } from './route-guards';

export const routes: Routes = [
  // Default
  { path: '', pathMatch: 'full', redirectTo: 'login' },

  // Auth / basics
  { path: 'login',        loadComponent: () => import('./pages/login/login.page').then(m => m.LoginPage) },
  { path: 'register',     loadComponent: () => import('./pages/register/register.page').then(m => m.RegisterPage) },
  { path: 'details',      loadComponent: () => import('./pages/details/details.page').then(m => m.DetailsPage) },
  { path: 'home',         loadComponent: () => import('./pages/home/home.page').then(m => m.HomePage) },

  // Zodiac
  { path: 'zodiac',       loadComponent: () => import('./pages/zodiac/zodiac-list/zodiac-list.page').then(m => m.ZodiacListPage) },
  { path: 'zodiac/:sign', loadComponent: () => import('./pages/home/home.page').then(m => m.HomePage) },

  // AI
  { path: 'ai-advice',    loadComponent: () => import('./pages/ai/ai-advice/ai-advice.page').then(m => m.AiAdvicePage) },
  { path: 'ai-home',      loadComponent: () => import('./pages/ai/ai-home/ai-home.page').then(m => m.AiHomePage) },

  // Dashboard / quick menu
  { path: 'dashboard',    loadComponent: () => import('./pages/home/home.page').then(m => m.HomePage) },
  { path: 'quick-menu',   loadComponent: () => import('./pages/quick-menu/quick-menu.page').then(m => m.QuickMenuPage) },

  // Guest details (guarded)
  {
    path: 'guest-details',
    loadComponent: () => import('./pages/guest-details/guest-details.page').then(m => m.GuestDetailsPage),
    canMatch: [canMatchGuestDetails],
  },

  // Landing / settings
  { path: 'landing-start', loadComponent: () => import('./pages/landing/landing-start/landing-start.page').then(m => m.LandingStartPage) },
  { path: 'settings',      loadComponent: () => import('./pages/settings/settings.page').then(m => m.SettingsPage) },
{
    path: 'support',
    loadComponent: () =>
      import('./pages/support-help/support-help.page')
        .then(m => m.SupportHelpPage),
  },
  // Compatibility
  { path: 'compatibility', loadComponent: () => import('./pages/compatibility/compatibility.page').then(m => m.CompatibilityPage) },
  { path: 'compat', redirectTo: 'compatibility', pathMatch: 'full' },

  // Detail pages opened from the compatibility cards
  { path: 'horoscope-detail',    loadComponent: () => import('./pages/compatibility/horoscope-detail/horoscope-detail.page').then(m => m.HoroscopeDetailPage) },
  { path: 'birth-chart-detail',  loadComponent: () => import('./pages/compatibility/birth-chart-detail/birth-chart-detail.page').then(m => m.BirthChartDetailPage) },
  { path: 'moon-venus-detail',   loadComponent: () => import('./pages/compatibility/moon-venus-detail/moon-venus-detail.page').then(m => m.MoonVenusDetailPage) },
// ✅ NEW: Birth Chart Viewer (wheel + prediction)
 {
  path: 'birth-chart-viewer',
  loadComponent: () =>
    import('./pages/birth-chart-viewer/birth-chart-viewer.page')
      .then(m => m.BirthChartViewerPage),
},
{
  path: 'vedic',
  loadComponent: () =>
    import('./pages/birth-chart-viewer/vedic/vedic-chart')
      .then(m => m.VedicPage), // ✅ change if export name differs
},


  // Palm Reading
  { path: 'palm-reading', loadComponent: () => import('./pages/palm-reading/palm-reading.page').then(m => m.PalmReadingPage) },

  { path: 'subscriptions', loadComponent: () => import('./pages/subscriptions/subscriptions.page').then(m => m.SubscriptionsPage) },
  { path: 'redeem', loadComponent: () => import('./pages/redeem/redeem.page').then(m => m.RedeemPage) },

  {
    path: 'assistant',
    loadComponent: () =>
      import('./pages/assistant/sohum-astro-assistant.page')
        .then(m => m.SohumAstroAssistantPage),
  },

  {
    path: 'astro-chat',
    loadComponent: () =>
      import('./pages/astro-chat/astro-chat.page').then(m => m.AstroChatPage),
  },

  // ✅ OAuth routes (SAFE nested)
  {
    path: 'oauth',
    children: [
      {
        path: 'facebook',
        loadComponent: () =>
          import('./pages/oauth-facebook/oauth-facebook.page')
            .then(m => m.OauthFacebookPage)
      }
    ]
  },
// Top-up (Points purchase)
{
  path: 'topup',
  loadComponent: () =>
    import('./pages/topup/topup.page')
      .then(m => m.TopupPage),
},

  // Wildcard
  { path: '**', redirectTo: 'landing-start' },
];
