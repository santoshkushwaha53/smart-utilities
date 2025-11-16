import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SigninComponent } from '../pages/signin/signin';

@Component({
  standalone: true,
  selector: 'signin-micro-root',
  imports: [CommonModule, SigninComponent],
  template: `<app-signin></app-signin>`,
})
export class SigninMicroRootComponent {}
