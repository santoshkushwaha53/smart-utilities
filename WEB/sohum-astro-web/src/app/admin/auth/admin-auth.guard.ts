// src/app/admin/auth/admin-auth.guard.ts
import { Injectable } from '@angular/core';
import {
  CanActivate,
  ActivatedRouteSnapshot,
  RouterStateSnapshot,
  UrlTree,
  Router,
} from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Injectable({ providedIn: 'root' })
export class AdminAuthGuard implements CanActivate {
  constructor(
    private auth: AuthService,
    private router: Router
  ) {}

  canActivate(
    _route: ActivatedRouteSnapshot,
    state: RouterStateSnapshot
  ): boolean | UrlTree {
    const token = this.auth.getToken();
    const isAdmin = this.auth.isAdmin();

    if (token && isAdmin) {
      return true;
    }

    // 🔐 not logged in or not admin → send to /signin
    return this.router.createUrlTree(['/home'], {
      queryParams: { returnUrl: state.url },
    });
  }
}
