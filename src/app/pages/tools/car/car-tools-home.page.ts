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
  highlight: string;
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
      highlight: 'Parking memory + timer',
      keywords:
        'find my parked car parking spot locator save parking location floor zone pillar basement mall airport parking timer parking notes car finder navigate back vehicle location'
    },
    {
      title: 'Car Connect',
      desc: 'Create a printable car contact sticker with direct call mode or private SmartUtilitiesAI Signal mode for urgent parking situations.',
      cta: 'Open Car Connect',
      path: '/tools/car/car-connect',
      accent: 'pink',
      icon: '📞',
      badge: 'Useful',
      highlight: 'Printable sticker + Signal room',
      keywords:
        'car emergency contact card car connect parking issue vehicle issue urgent contact alternate phone driver contact emergency info printable contact sticker private signal call qr contact'
    },
    {
      title: 'Car Fuel Calculator',
      desc: 'Estimate your journey with route distance, fuel liters, tolls, oil cost, maintenance cost, and total driving budget using map-based search.',
      cta: 'Open Journey Estimator',
      path: '/tools/car/car-fuel-calculator',
      accent: 'green',
      icon: '⛽',
      badge: 'New',
      highlight: 'Route + fuel + toll + maintenance',
      keywords:
        'car fuel calculator journey planner route cost toll fee fuel consumption distance map estimator trip budget petrol diesel maintenance oil driving cost highway city travel'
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
