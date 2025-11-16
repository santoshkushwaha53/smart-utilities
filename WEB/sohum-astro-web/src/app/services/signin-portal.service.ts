import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class SigninPortalService {
  open()  { (window as any).openSigninOverlay?.(); }
  close() { (window as any).closeSigninOverlay?.(); }
}
