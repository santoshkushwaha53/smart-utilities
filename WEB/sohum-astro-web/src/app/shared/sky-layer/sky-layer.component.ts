import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'sky-layer',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="cine-sky" aria-hidden="true">
      <div class="planet sun"></div>
      <div class="planet earth"><span class="earth-clouds"></span></div>
      <div class="planet saturn"></div>

      <div class="cine-stars"></div>
      <div class="cine-nebula"></div>
      <div class="cine-orb orb-a"></div>
      <div class="cine-orb orb-b"></div>
    </div>
  `
})
export class SkyLayerComponent {}
