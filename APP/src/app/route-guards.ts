// route-guards.ts
import { inject } from '@angular/core';
import { Router, UrlTree, Route, UrlSegment } from '@angular/router';

function profileComplete(): boolean {
  try {
    const p = JSON.parse(localStorage.getItem('guest_profile') || 'null');
    const zodiac = localStorage.getItem('zodiac.sign');
    return !!(zodiac || (p?.name && p?.dob?.y && p?.dob?.m && p?.dob?.d));
  } catch { return false; }
}
function hasServerSession(): boolean {
  return !!localStorage.getItem('auth_token'); // or your AuthSessionService
}

export function canMatchGuestDetails(
  _route?: Route,
  _segments?: UrlSegment[]
): boolean | UrlTree {
  const router = inject(Router);

  const cameFromLanding = localStorage.getItem('Reqform_Landing') === 'Y';
  const allowFlag       = localStorage.getItem('allow_guest_details') === '1';

  // Read query params of the current navigation
  const nav = router.getCurrentNavigation();
  const qp  = (nav?.extras?.queryParams ?? {}) as Record<string, any>;
  const allowFromQP = qp['allowGuest'] === '1' || qp['from'] === 'zodiac';

  // If logged in and not explicitly allowed → skip guest flow
  if (hasServerSession() && !cameFromLanding && !allowFlag && !allowFromQP) {
    return router.parseUrl('/home');
  }

  // Allow when explicitly allowed (flag or query) OR came from landing
  if (cameFromLanding || allowFlag || allowFromQP) return true;

  // If already complete, go home
  if (profileComplete()) return router.parseUrl('/home');

  // Default: go to landing
  return router.parseUrl('/landing-start');
}
