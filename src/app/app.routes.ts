// app.routes.ts
import { Routes } from '@angular/router';
import { canMatchGuestDetails } from './route-guards';

export const routes: Routes = [
  // (optional while testing) land on landing-start by default:
  // { path: '', pathMatch: 'full', redirectTo: 'landing-start' },
  { path: '', pathMatch: 'full', redirectTo: 'login' },

  { path: 'login', loadComponent: () => import('./pages/login/login.page').then(m => m.LoginPage) },
  { path: 'register', loadComponent: () => import('./pages/register/register.page').then(m => m.RegisterPage) },
  { path: 'details', loadComponent: () => import('./pages/details/details.page').then(m => m.DetailsPage) },
  { path: 'home', loadComponent: () => import('./pages/home/home.page').then(m => m.HomePage) },

  { path: 'zodiac', loadComponent: () => import('./pages/zodiac/zodiac-list/zodiac-list.page').then(m => m.ZodiacListPage) },
  { path: 'zodiac/:sign', loadComponent: () => import('./pages/home/home.page').then(m => m.HomePage) },

  { path: 'ai-advice', loadComponent: () => import('./pages/ai/ai-advice/ai-advice.page').then(m => m.AiAdvicePage) },
  { path: 'ai-home', loadComponent: () => import('./pages/ai/ai-home/ai-home.page').then(m => m.AiHomePage) },
  { path: 'dashboard', loadComponent: () => import('./pages/home/home.page').then(m => m.HomePage) },

  { path: 'quick-menu', loadComponent: () => import('./pages/quick-menu/quick-menu.page').then(m => m.QuickMenuPage) },

  {
    path: 'guest-details',
    loadComponent: () => import('./pages/guest-details/guest-details.page').then(m => m.GuestDetailsPage),
    canMatch: [canMatchGuestDetails]   // ← guard ONLY this route
  },

  { path: 'landing-start', loadComponent: () => import('./pages/landing/landing-start/landing-start.page').then(m => m.LandingStartPage) },

  { path: '**', redirectTo: 'landing-start' } // keep last
];
