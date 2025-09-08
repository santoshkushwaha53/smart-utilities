// src/app/services/country.service.ts
import { Injectable } from '@angular/core';

export interface Country {
  code: string;
  name: string;
  cities?: string[];
}

@Injectable({ providedIn: 'root' })
export class CountryService {
  // Trimmed list for brevity; add as needed
  private countries: Country[] = [
    { code: 'US', name: 'United States', cities: ['New York', 'Los Angeles', 'Chicago', 'San Francisco', 'Boston', 'Seattle'] },
    { code: 'IN', name: 'India', cities: ['Mumbai', 'Delhi', 'Bengaluru', 'Hyderabad', 'Pune', 'Kolkata'] },
    { code: 'GB', name: 'United Kingdom', cities: ['London', 'Manchester', 'Birmingham', 'Leeds', 'Glasgow'] },
    { code: 'CA', name: 'Canada', cities: ['Toronto', 'Vancouver', 'Montreal', 'Calgary', 'Ottawa'] },
    { code: 'AU', name: 'Australia', cities: ['Sydney', 'Melbourne', 'Brisbane', 'Perth', 'Adelaide'] },
    { code: 'SG', name: 'Singapore', cities: ['Singapore'] },
  ];

  list(): Country[] { return this.countries; }
  find(code: string): Country | undefined { return this.countries.find(c => c.code === code); }
}
