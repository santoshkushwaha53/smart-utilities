// src/app/core/modal-state.service.ts
import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class ModalState {
  /** Always starts false on every reload/nav */
  private readonly _signinOpen = new BehaviorSubject<boolean>(false);
  readonly signinOpen$ = this._signinOpen.asObservable();

  get signinOpen() { return this._signinOpen.value; }
  openSignin()  { this._signinOpen.next(true);  document.body.style.overflow = 'hidden'; }
  closeSignin() { this._signinOpen.next(false); document.body.style.overflow = ''; }
  reset()       { this.closeSignin(); }  // for safety on route change
}
