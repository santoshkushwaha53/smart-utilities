import { Injectable } from '@angular/core';
import { CanActivate, Router } from '@angular/router';
import { SubscriptionService } from '../services/subscription';

@Injectable({ providedIn: 'root' })
export class RedirectWhenSubscribedGuard implements CanActivate {
  constructor(private sub: SubscriptionService, private router: Router) {}

  canActivate(): boolean {
    if (this.sub.isSubscribed()) {
      this.router.navigateByUrl('/home');
      //return false;
      return true;
    }
    return true;
  }
}
