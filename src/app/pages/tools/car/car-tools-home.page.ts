import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

interface CarToolCard {
  title: string;
  desc: string;
  cta: string;
  path: string;
  accent: 'cyan' | 'pink' | 'orange' | 'blue' | 'purple' | 'green';
  icon: string;
  badge: string;
  keywords: string;
}

@Component({
  selector: 'app-car-tools-home',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './car-tools-home.page.html',
  styleUrls: ['./car-tools-home.page.scss']
})
export class CarToolsHomePage {
  searchTerm = '';

  tools: CarToolCard[] = [
    {
      title: 'Find My Parked Car',
      desc: 'Save your parking spot with floor, zone, pillar, notes, timer, and a quick photo so you can find your car easily later.',
      cta: 'Open Parking Locator',
      path: '/tools/car/find-my-parked-car',
      accent: 'cyan',
      icon: '🅿️',
      badge: 'Popular',
      keywords:
        'find my parked car parking spot locator save parking location floor zone pillar basement mall airport parking timer parking notes car finder navigate back vehicle location'
    },
    {
      title: 'Car Emergency Contact Card',
      desc: 'Create a quick emergency contact card for your car with owner details, alternate number, and important information for urgent parking or vehicle issues.',
      cta: 'Open Contact Card',
      path: '/tools/car/car-connect',
      accent: 'pink',
      icon: '📞',
      badge: 'Useful',
      keywords:
        'car emergency contact card car owner contact parking issue vehicle issue urgent contact alternate phone driver contact emergency info printable contact card'
    },
    {
      title: 'Car Fuel Cost Calculator',
      desc: 'Calculate fuel cost based on distance, mileage, and fuel price to estimate trip cost, daily commute expense, or long-drive budget.',
      cta: 'Open Fuel Calculator',
      path: '/tools/car/fuel-cost-calculator',
      accent: 'orange',
      icon: '⛽',
      badge: 'Essential',
      keywords:
        'car fuel cost calculator petrol diesel trip cost mileage calculator car fuel expense driving cost daily commute fuel budget long drive fuel estimate'
    }
  ];

  get filteredTools(): CarToolCard[] {
    const term = this.searchTerm.trim().toLowerCase();

    if (!term) {
      return this.tools;
    }

    return this.tools.filter(tool =>
      tool.title.toLowerCase().includes(term) ||
      tool.desc.toLowerCase().includes(term) ||
      tool.badge.toLowerCase().includes(term) ||
      tool.keywords.toLowerCase().includes(term)
    );
  }
}