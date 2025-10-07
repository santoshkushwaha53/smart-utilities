import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-moon-venus-detail',
  standalone: true,
  imports: [CommonModule, IonicModule, RouterLink],
  templateUrl: './moon-venus-detail.page.html',
  styleUrls: ['./moon-venus-detail.page.scss'],
})
export class MoonVenusDetailPage {}
