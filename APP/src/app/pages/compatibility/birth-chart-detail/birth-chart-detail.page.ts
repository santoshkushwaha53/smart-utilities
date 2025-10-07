import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-birth-chart-detail',
  standalone: true,
  imports: [CommonModule, IonicModule, RouterLink],
  templateUrl: './birth-chart-detail.page.html',
  styleUrls: ['./birth-chart-detail.page.scss'],
})
export class BirthChartDetailPage {}
