// src/app/services/auth.interceptor.ts
import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthSessionService } from './auth-session.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  let token = '';

  // primary: reactive session
  try { token = inject(AuthSessionService)?.token?.() ?? ''; } catch {}

  // fallback: localStorage
  if (!token) {
    try {
      token =
        localStorage.getItem('token') ||
        localStorage.getItem('jwt') ||
        localStorage.getItem('access_token') ||
        '';
    } catch { token = ''; }
  }

  if (!token) return next(req);
  return next(req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }));
};
