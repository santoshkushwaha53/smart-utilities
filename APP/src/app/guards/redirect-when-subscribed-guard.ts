// src/app/guards/redirect-when-subscribed.guard.ts
import { Injectable } from '@angular/core';
import { CanActivate } from '@angular/router';

@Injectable({ providedIn: 'root' })
export class RedirectWhenSubscribedGuard implements CanActivate {
  canActivate(): boolean {
    return true; // temporarily allow everything
  }
}
