import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },

  { path: 'login', loadComponent: () =>
      import('./pages/login/login.page').then(m => m.LoginPage) },
  { path: 'register', loadComponent: () =>
      import('./pages/register/register.page').then(m => m.RegisterPage) },
  { path: 'details', loadComponent: () =>
      import('./pages/details/details.page').then(m => m.DetailsPage) },
  { path: 'home', loadComponent: () =>
      import('./pages/home/home.page').then(m => m.HomePage) },

  // ✅ Use the default export so the class name doesn’t matter
 {
  path: 'ai-advice',
  loadComponent: () =>
    import('./pages/ai/ai-advice/ai-advice.page').then(m => m.AiAdvicePage)
},
{
    path: 'ai-home',
    loadComponent: () =>
      import('./pages/ai/ai-home/ai-home.page').then(m => m.AiHomePage)
  },
  { path: '**', redirectTo: 'login' },
  {
    path: 'ai-home',
    loadComponent: () => import('./pages/ai/ai-home/ai-home.page').then( m => m.AiHomePage)
  },
  {
    path: 'ai-home',
    loadComponent: () => import('./pages/ai/ai-home/ai-home.page').then( m => m.AiHomePage)
  },
];
