import { Component, AfterViewInit, NgZone, HostBinding, inject } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { NgIf } from '@angular/common';
import { GlobalProgressOverlayComponent } from '../app/global-progress/global-progress-overlay.component';

@Component({
  selector: 'app-root',
  standalone: true,
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css'],
  imports: [RouterOutlet, RouterLink, NgIf],
})
export class AppComponent  {
  private router = inject(Router);


  constructor(private ngZone: NgZone) {}
 }

