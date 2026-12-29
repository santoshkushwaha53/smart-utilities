import { ResultShareComponent } from '../../../../shared/result-share/result-share.component';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpClientModule, HttpParams } from '@angular/common/http';
import {
  AfterViewInit,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  PLATFORM_ID,
  ViewChild,
  inject
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import * as L from 'leaflet';

interface PlaceSuggestion {
  displayName: string;
  lat: number;
  lon: number;
  countryCode?: string;
  countryName?: string;
}

interface RouteMetrics {
  baseDistanceKm: number;
  adjustedDistanceKm: number;
  baseDurationMinutes: number;
  adjustedDurationMinutes: number;
  fuelLiters: number;
  fuelCost: number;
  oilCost: number;
  maintenanceCost: number;
  tollCost: number;
  parkingCost: number;
  totalCost: number;
  costPerKm: number;
  costPerPassenger: number;
}

interface RouteSnapshot {
  baseDistanceKm: number;
  baseDurationMinutes: number;
  coordinates: [number, number][];
}

interface RegionalDefaults {
  currency: string;
  locale: string;
  fuelPricePerLiter: number;
  tollRatePerKm: number;
  maintenanceCostPerKm: number;
  oilServiceCost: number;
  oilChangeIntervalKm: number;
  parkingFee: number;
  label: string;
}

const DEFAULT_REGION: RegionalDefaults = {
  currency: 'USD',
  locale: 'en-US',
  fuelPricePerLiter: 1.05,
  tollRatePerKm: 0.06,
  maintenanceCostPerKm: 0.16,
  oilServiceCost: 75,
  oilChangeIntervalKm: 9000,
  parkingFee: 5,
  label: 'Global default'
};

const REGIONAL_DEFAULTS: Record<string, RegionalDefaults> = {
  MY: {
    currency: 'MYR',
    locale: 'en-MY',
    fuelPricePerLiter: 2.05,
    tollRatePerKm: 0.09,
    maintenanceCostPerKm: 0.18,
    oilServiceCost: 320,
    oilChangeIntervalKm: 9000,
    parkingFee: 4,
    label: 'Malaysia driving profile'
  },
  SG: {
    currency: 'SGD',
    locale: 'en-SG',
    fuelPricePerLiter: 2.95,
    tollRatePerKm: 0.12,
    maintenanceCostPerKm: 0.23,
    oilServiceCost: 140,
    oilChangeIntervalKm: 10000,
    parkingFee: 5,
    label: 'Singapore driving profile'
  },
  IN: {
    currency: 'INR',
    locale: 'en-IN',
    fuelPricePerLiter: 105,
    tollRatePerKm: 2.8,
    maintenanceCostPerKm: 3.5,
    oilServiceCost: 4200,
    oilChangeIntervalKm: 10000,
    parkingFee: 80,
    label: 'India driving profile'
  },
  US: {
    currency: 'USD',
    locale: 'en-US',
    fuelPricePerLiter: 1.05,
    tollRatePerKm: 0.05,
    maintenanceCostPerKm: 0.14,
    oilServiceCost: 85,
    oilChangeIntervalKm: 10000,
    parkingFee: 8,
    label: 'United States driving profile'
  },
  GB: {
    currency: 'GBP',
    locale: 'en-GB',
    fuelPricePerLiter: 1.55,
    tollRatePerKm: 0.09,
    maintenanceCostPerKm: 0.17,
    oilServiceCost: 95,
    oilChangeIntervalKm: 10000,
    parkingFee: 6,
    label: 'United Kingdom driving profile'
  },
  AU: {
    currency: 'AUD',
    locale: 'en-AU',
    fuelPricePerLiter: 2.05,
    tollRatePerKm: 0.08,
    maintenanceCostPerKm: 0.17,
    oilServiceCost: 130,
    oilChangeIntervalKm: 10000,
    parkingFee: 7,
    label: 'Australia driving profile'
  },
  AE: {
    currency: 'AED',
    locale: 'en-AE',
    fuelPricePerLiter: 2.8,
    tollRatePerKm: 0.16,
    maintenanceCostPerKm: 0.22,
    oilServiceCost: 280,
    oilChangeIntervalKm: 10000,
    parkingFee: 10,
    label: 'UAE driving profile'
  },
  EU: {
    currency: 'EUR',
    locale: 'de-DE',
    fuelPricePerLiter: 1.85,
    tollRatePerKm: 0.1,
    maintenanceCostPerKm: 0.19,
    oilServiceCost: 110,
    oilChangeIntervalKm: 12000,
    parkingFee: 7,
    label: 'Europe driving profile'
  }
};

@Component({
  selector: 'app-car-fuel-calculator',
  standalone: true,
  imports: [ResultShareComponent, CommonModule, FormsModule, HttpClientModule],
  templateUrl: './car-fuel-calculator.page.html',
  styleUrls: ['./car-fuel-calculator.page.scss']
})
export class CarFuelCalculatorPage implements AfterViewInit, OnDestroy {
  private http = inject(HttpClient);
  private zone = inject(NgZone);
  private platformId = inject(PLATFORM_ID);

  @ViewChild('mapHost') mapHost?: ElementRef<HTMLDivElement>;

  fromQuery = '';
  toQuery = '';

  fromResults: PlaceSuggestion[] = [];
  toResults: PlaceSuggestion[] = [];

  selectedFrom: PlaceSuggestion | null = null;
  selectedTo: PlaceSuggestion | null = null;

  isSearchingFrom = false;
  isSearchingTo = false;
  isPlanningRoute = false;

  fromSearchError = '';
  toSearchError = '';
  routeError = '';

  routeFound = false;
  routeMetrics: RouteMetrics | null = null;
  currentCurrencyCode = DEFAULT_REGION.currency;
  currentLocale = DEFAULT_REGION.locale;
  currentRegionLabel = DEFAULT_REGION.label;
  currentSourceLabel = 'Not selected';
  currentDestinationLabel = 'Not selected';
  autoPricingNote = 'Local driving defaults will appear after we detect your location or route region.';
  isDetectingLocation = false;

  form = {
    fuelEfficiencyKmPerLiter: 14,
    fuelPricePerLiter: 2.05,
    oilServiceCost: 320,
    oilChangeIntervalKm: 9000,
    maintenanceCostPerKm: 0.18,
    tollRatePerKm: 0.09,
    fixedTollFee: 0,
    parkingFee: 0,
    extraDistancePercent: 6,
    roundTrip: false,
    passengers: 1
  };

  readonly studioSteps = [
    {
      no: '1',
      title: 'Choose Route',
      text: 'Search origin and destination using OpenStreetMap places.'
    },
    {
      no: '2',
      title: 'Set Car Costs',
      text: 'Enter mileage, fuel price, toll rate, and maintenance assumptions.'
    },
    {
      no: '3',
      title: 'Estimate Journey',
      text: 'See distance, time, liters, cost breakdown, and total trip estimate.'
    }
  ];

  private map: L.Map | null = null;
  private tileLayer: L.TileLayer | null = null;
  private routeLayer: L.Polyline | null = null;
  private fromMarker: L.Marker | null = null;
  private toMarker: L.Marker | null = null;
  private searchTimer: number | null = null;
  private routeSnapshot: RouteSnapshot | null = null;

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.initMap();
    this.detectDeviceDefaults();
  }

  ngOnDestroy(): void {
    if (this.searchTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.searchTimer);
    }

    if (this.map) {
      this.map.remove();
      this.map = null;
    }
  }

  get hasSelectedRoute(): boolean {
    return !!this.selectedFrom && !!this.selectedTo;
  }

  get selectedPassengers(): number {
    return Math.max(1, Number(this.form.passengers) || 1);
  }

  get fuelEfficiencyWarning(): string {
    if (this.form.fuelEfficiencyKmPerLiter < 8) return 'Heavy fuel use. Double-check if this is a city-only value.';
    if (this.form.fuelEfficiencyKmPerLiter > 30) return 'Very high efficiency. Confirm this is correct for your vehicle.';
    return 'Balanced value for most petrol and diesel car trip estimates.';
  }

  get localeCurrencyLabel(): string {
    return `${this.currentCurrencyCode} · ${this.currentRegionLabel}`;
  }

  get autoSourceSummary(): string {
    if (this.isDetectingLocation) return 'Reading your device location…';
    if (this.selectedFrom?.countryName) return `${this.selectedFrom.countryName} detected for start point`;
    return 'We can auto-fill the start point from your device location.';
  }

  get costBars(): Array<{ label: string; value: number; width: number; tone: string }> {
    if (!this.routeMetrics || !this.routeMetrics.totalCost) return [];

    const items = [
      { label: 'Fuel', value: this.routeMetrics.fuelCost, tone: 'fuel' },
      { label: 'Toll', value: this.routeMetrics.tollCost, tone: 'toll' },
      { label: 'Maintenance', value: this.routeMetrics.maintenanceCost, tone: 'maint' },
      { label: 'Oil', value: this.routeMetrics.oilCost, tone: 'oil' },
      { label: 'Parking', value: this.routeMetrics.parkingCost, tone: 'park' }
    ].filter((item) => item.value > 0);

    const max = Math.max(...items.map((item) => item.value), 1);
    return items.map((item) => ({
      ...item,
      width: Math.max(8, (item.value / max) * 100)
    }));
  }

  onSearchInput(type: 'from' | 'to'): void {
    const query = (type === 'from' ? this.fromQuery : this.toQuery).trim();

    if (type === 'from') {
      this.fromSearchError = '';
    } else {
      this.toSearchError = '';
    }

    if (this.searchTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.searchTimer);
    }

    if (query.length < 3) {
      if (type === 'from') {
        this.fromResults = [];
      } else {
        this.toResults = [];
      }
      return;
    }

    this.searchTimer = window.setTimeout(() => {
      this.searchPlaces(type, query);
    }, 280);
  }

  selectPlace(type: 'from' | 'to', place: PlaceSuggestion): void {
    if (type === 'from') {
      this.selectedFrom = place;
      this.fromQuery = place.displayName;
      this.fromResults = [];
    } else {
      this.selectedTo = place;
      this.toQuery = place.displayName;
      this.toResults = [];
    }

    this.routeError = '';
    this.applyRegionalDefaults();
    this.renderMarkersOnly();

    if (this.hasSelectedRoute) {
      this.calculateJourney();
    }
  }

  clearPlace(type: 'from' | 'to'): void {
    if (type === 'from') {
      this.selectedFrom = null;
      this.fromQuery = '';
      this.fromResults = [];
      this.fromSearchError = '';
    } else {
      this.selectedTo = null;
      this.toQuery = '';
      this.toResults = [];
      this.toSearchError = '';
    }

    this.routeFound = false;
    this.routeMetrics = null;
    this.routeSnapshot = null;
    this.routeError = '';
    this.applyRegionalDefaults();
    this.renderMarkersOnly();
  }

  swapLocations(): void {
    const from = this.selectedFrom;
    const to = this.selectedTo;
    const fromLabel = this.fromQuery;
    const toLabel = this.toQuery;

    this.selectedFrom = to;
    this.selectedTo = from;
    this.fromQuery = toLabel;
    this.toQuery = fromLabel;

    this.fromResults = [];
    this.toResults = [];
    this.routeFound = false;
    this.routeMetrics = null;
    this.routeSnapshot = null;
    this.routeError = '';
    this.applyRegionalDefaults();
    this.renderMarkersOnly();
  }

  calculateJourney(): void {
    if (!this.selectedFrom || !this.selectedTo) {
      this.routeError = 'Choose both start and destination locations to estimate the journey.';
      return;
    }

    this.routeError = '';
    this.isPlanningRoute = true;

    const url =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${this.selectedFrom.lon},${this.selectedFrom.lat};${this.selectedTo.lon},${this.selectedTo.lat}`;

    const params = new HttpParams()
      .set('overview', 'full')
      .set('geometries', 'geojson')
      .set('steps', 'false');

    this.http.get<any>(url, { params }).subscribe({
      next: (response) => {
        const route = response?.routes?.[0];
        const coordinates = route?.geometry?.coordinates;

        if (!route || !Array.isArray(coordinates) || !coordinates.length) {
          this.routeFound = false;
          this.routeMetrics = null;
          this.routeError = 'Route could not be estimated right now. Try a more specific start or destination.';
          this.isPlanningRoute = false;
          return;
        }

        this.routeSnapshot = {
          baseDistanceKm: Number(route.distance || 0) / 1000,
          baseDurationMinutes: Number(route.duration || 0) / 60,
          coordinates: coordinates.map((coord: [number, number]) => [coord[1], coord[0]] as [number, number])
        };

        this.recalculateMetrics();

        this.routeFound = true;
        this.drawRoute(this.routeSnapshot.coordinates);
        this.isPlanningRoute = false;
      },
      error: () => {
        this.routeFound = false;
        this.routeMetrics = null;
        this.routeSnapshot = null;
        this.routeError = 'The route service is temporarily unavailable. Try again in a moment.';
        this.isPlanningRoute = false;
      }
    });
  }

  useMyLocationAsStart(silent = false): void {
    if (!isPlatformBrowser(this.platformId) || !('geolocation' in navigator)) {
      this.fromSearchError = 'Live location is not available in this browser.';
      return;
    }

    this.isSearchingFrom = true;
    this.isDetectingLocation = true;
    navigator.geolocation.getCurrentPosition(
      (position) => {
        this.reverseGeocode(position.coords.latitude, position.coords.longitude).subscribe({
          next: (response) => {
            const place: PlaceSuggestion = {
              displayName:
                response?.display_name ||
                `Current location (${position.coords.latitude.toFixed(5)}, ${position.coords.longitude.toFixed(5)})`,
              lat: position.coords.latitude,
              lon: position.coords.longitude,
              countryCode: String(response?.address?.country_code || '').toUpperCase() || undefined,
              countryName: response?.address?.country || undefined
            };
            this.zone.run(() => {
              this.selectPlace('from', place);
              this.isSearchingFrom = false;
              this.isDetectingLocation = false;
            });
          },
          error: () => {
            const place: PlaceSuggestion = {
              displayName: `Current location (${position.coords.latitude.toFixed(5)}, ${position.coords.longitude.toFixed(5)})`,
              lat: position.coords.latitude,
              lon: position.coords.longitude
            };

            this.zone.run(() => {
              this.selectPlace('from', place);
              this.isSearchingFrom = false;
              this.isDetectingLocation = false;
            });
          }
        });
      },
      () => {
        this.zone.run(() => {
          if (!silent) {
            this.fromSearchError = 'Could not read your current location.';
          }
          this.isSearchingFrom = false;
          this.isDetectingLocation = false;
        });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 }
    );
  }

  preset(values: Partial<typeof this.form>): void {
    this.form = { ...this.form, ...values };
    this.onCostInputsChanged();
  }

  formatCurrency(value: number): string {
    return new Intl.NumberFormat(this.currentLocale || 'en-US', {
      style: 'currency',
      currency: this.currentCurrencyCode || 'USD',
      maximumFractionDigits: 2
    }).format(value || 0);
  }

  onCostInputsChanged(): void {
    if (this.routeSnapshot) {
      this.recalculateMetrics();
    }
  }

  formatDistance(value: number): string {
    return `${value.toFixed(value < 30 ? 1 : 0)} km`;
  }

  formatDuration(minutes: number): string {
    const safeMinutes = Math.max(0, Math.round(minutes));
    const hours = Math.floor(safeMinutes / 60);
    const mins = safeMinutes % 60;

    if (!hours) return `${mins} min`;
    if (!mins) return `${hours} hr`;
    return `${hours} hr ${mins} min`;
  }

  private searchPlaces(type: 'from' | 'to', query: string): void {
    const params = new HttpParams()
      .set('format', 'jsonv2')
      .set('q', query)
      .set('limit', '6')
      .set('addressdetails', '1');

    if (type === 'from') {
      this.isSearchingFrom = true;
    } else {
      this.isSearchingTo = true;
    }

    this.http
      .get<any[]>('https://nominatim.openstreetmap.org/search', {
        params,
        headers: { Accept: 'application/json' }
      })
      .subscribe({
        next: (results) => {
          const mapped = (results || []).map((item) => ({
            displayName: item.display_name,
            lat: Number(item.lat),
            lon: Number(item.lon),
            countryCode: String(item.address?.country_code || '').toUpperCase() || undefined,
            countryName: item.address?.country || undefined
          }));

          if (type === 'from') {
            this.fromResults = mapped;
            this.isSearchingFrom = false;
            this.fromSearchError = mapped.length ? '' : 'No matching starting point found.';
          } else {
            this.toResults = mapped;
            this.isSearchingTo = false;
            this.toSearchError = mapped.length ? '' : 'No matching destination found.';
          }
        },
        error: () => {
          if (type === 'from') {
            this.isSearchingFrom = false;
            this.fromResults = [];
            this.fromSearchError = 'Search is unavailable right now.';
          } else {
            this.isSearchingTo = false;
            this.toResults = [];
            this.toSearchError = 'Search is unavailable right now.';
          }
        }
      });
  }

  private initMap(): void {
    if (!this.mapHost?.nativeElement || this.map) return;

    this.map = L.map(this.mapHost.nativeElement, {
      zoomControl: false,
      attributionControl: true
    }).setView([3.139, 101.6869], 6);

    L.control.zoom({ position: 'bottomright' }).addTo(this.map);

    this.tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(this.map);
  }

  private detectDeviceDefaults(): void {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale || 'en-US';
    const regionCode = (locale.split('-')[1] || '').toUpperCase();
    const fallbackProfile = this.getRegionalProfile(regionCode);
    this.applyRegionProfile(fallbackProfile, 'Device locale default');
    this.useMyLocationAsStart(true);
  }

  private reverseGeocode(lat: number, lon: number) {
    const params = new HttpParams()
      .set('format', 'jsonv2')
      .set('lat', String(lat))
      .set('lon', String(lon))
      .set('addressdetails', '1');

    return this.http.get<any>('https://nominatim.openstreetmap.org/reverse', {
      params,
      headers: { Accept: 'application/json' }
    });
  }

  private recalculateMetrics(): void {
    if (!this.routeSnapshot) return;

    const baseDistanceKm = this.routeSnapshot.baseDistanceKm;
    const baseDurationMinutes = this.routeSnapshot.baseDurationMinutes;
    const extraDistanceFactor = 1 + Math.max(0, Number(this.form.extraDistancePercent) || 0) / 100;
    const roundTripFactor = this.form.roundTrip ? 2 : 1;
    const adjustedDistanceKm = baseDistanceKm * extraDistanceFactor * roundTripFactor;
    const adjustedDurationMinutes = baseDurationMinutes * extraDistanceFactor * roundTripFactor;

    const fuelLiters = adjustedDistanceKm / Math.max(1, Number(this.form.fuelEfficiencyKmPerLiter) || 1);
    const fuelCost = fuelLiters * Math.max(0, Number(this.form.fuelPricePerLiter) || 0);
    const oilCost =
      adjustedDistanceKm *
      (Math.max(0, Number(this.form.oilServiceCost) || 0) / Math.max(1, Number(this.form.oilChangeIntervalKm) || 1));
    const maintenanceCost =
      adjustedDistanceKm * Math.max(0, Number(this.form.maintenanceCostPerKm) || 0);
    const tollCost =
      adjustedDistanceKm * Math.max(0, Number(this.form.tollRatePerKm) || 0) +
      Math.max(0, Number(this.form.fixedTollFee) || 0);
    const parkingCost = Math.max(0, Number(this.form.parkingFee) || 0);
    const totalCost = fuelCost + oilCost + maintenanceCost + tollCost + parkingCost;

    this.routeMetrics = {
      baseDistanceKm,
      adjustedDistanceKm,
      baseDurationMinutes,
      adjustedDurationMinutes,
      fuelLiters,
      fuelCost,
      oilCost,
      maintenanceCost,
      tollCost,
      parkingCost,
      totalCost,
      costPerKm: adjustedDistanceKm > 0 ? totalCost / adjustedDistanceKm : 0,
      costPerPassenger: totalCost / this.selectedPassengers
    };
  }

  private applyRegionalDefaults(): void {
    const fromCountry = this.selectedFrom?.countryCode || '';
    const toCountry = this.selectedTo?.countryCode || '';

    this.currentSourceLabel = this.selectedFrom?.countryName || 'Not selected';
    this.currentDestinationLabel = this.selectedTo?.countryName || 'Not selected';

    let profile = this.getRegionalProfile(fromCountry);
    let note = `${profile.label} applied from your starting point.`;

    if (fromCountry && toCountry && fromCountry !== toCountry) {
      const fromProfile = this.getRegionalProfile(fromCountry);
      const toProfile = this.getRegionalProfile(toCountry);
      profile = {
        currency: fromProfile.currency,
        locale: fromProfile.locale,
        fuelPricePerLiter: Number(((fromProfile.fuelPricePerLiter + toProfile.fuelPricePerLiter) / 2).toFixed(2)),
        tollRatePerKm: Number(((fromProfile.tollRatePerKm + toProfile.tollRatePerKm) / 2).toFixed(2)),
        maintenanceCostPerKm: Number(((fromProfile.maintenanceCostPerKm + toProfile.maintenanceCostPerKm) / 2).toFixed(2)),
        oilServiceCost: Number(((fromProfile.oilServiceCost + toProfile.oilServiceCost) / 2).toFixed(0)),
        oilChangeIntervalKm: Math.round((fromProfile.oilChangeIntervalKm + toProfile.oilChangeIntervalKm) / 2),
        parkingFee: Number(((fromProfile.parkingFee + toProfile.parkingFee) / 2).toFixed(2)),
        label: `${this.selectedFrom?.countryName || fromCountry} to ${this.selectedTo?.countryName || toCountry}`
      };
      note = 'Cross-border route defaults blended from the source and destination countries.';
    } else if (!fromCountry && toCountry) {
      profile = this.getRegionalProfile(toCountry);
      note = `${profile.label} applied from your destination region.`;
    }

    this.applyRegionProfile(profile, note);
  }

  private applyRegionProfile(profile: RegionalDefaults, note: string): void {
    this.currentCurrencyCode = profile.currency;
    this.currentLocale = profile.locale;
    this.currentRegionLabel = profile.label;
    this.autoPricingNote = note;

    this.form = {
      ...this.form,
      fuelPricePerLiter: profile.fuelPricePerLiter,
      tollRatePerKm: profile.tollRatePerKm,
      maintenanceCostPerKm: profile.maintenanceCostPerKm,
      oilServiceCost: profile.oilServiceCost,
      oilChangeIntervalKm: profile.oilChangeIntervalKm,
      parkingFee: this.form.parkingFee > 0 ? this.form.parkingFee : profile.parkingFee
    };

    this.onCostInputsChanged();
  }

  private getRegionalProfile(countryCode: string): RegionalDefaults {
    if (!countryCode) return DEFAULT_REGION;
    if (REGIONAL_DEFAULTS[countryCode]) return REGIONAL_DEFAULTS[countryCode];
    if (['DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'AT', 'PT', 'IE'].includes(countryCode)) {
      return REGIONAL_DEFAULTS['EU'];
    }
    return DEFAULT_REGION;
  }

  private renderMarkersOnly(): void {
    if (!this.map) return;

    if (this.routeLayer) {
      this.map.removeLayer(this.routeLayer);
      this.routeLayer = null;
    }

    this.setMarkers();
  }

  private drawRoute(latLngs: [number, number][]): void {
    if (!this.map) return;

    this.setMarkers();

    if (this.routeLayer) {
      this.map.removeLayer(this.routeLayer);
    }

    this.routeLayer = L.polyline(latLngs, {
      color: '#38bdf8',
      weight: 5,
      opacity: 0.9
    }).addTo(this.map);

    const bounds = L.latLngBounds(latLngs);
    if (this.fromMarker) bounds.extend(this.fromMarker.getLatLng());
    if (this.toMarker) bounds.extend(this.toMarker.getLatLng());
    this.map.fitBounds(bounds.pad(0.18));
  }

  private setMarkers(): void {
    if (!this.map) return;

    if (this.fromMarker) this.map.removeLayer(this.fromMarker);
    if (this.toMarker) this.map.removeLayer(this.toMarker);

    this.fromMarker = null;
    this.toMarker = null;

    if (this.selectedFrom) {
      this.fromMarker = L.marker([this.selectedFrom.lat, this.selectedFrom.lon]).addTo(this.map);
      this.fromMarker.bindPopup('Start point');
    }

    if (this.selectedTo) {
      this.toMarker = L.marker([this.selectedTo.lat, this.selectedTo.lon]).addTo(this.map);
      this.toMarker.bindPopup('Destination');
    }

    const points: L.LatLngExpression[] = [];
    if (this.selectedFrom) points.push([this.selectedFrom.lat, this.selectedFrom.lon]);
    if (this.selectedTo) points.push([this.selectedTo.lat, this.selectedTo.lon]);

    if (points.length === 1) {
      this.map.setView(points[0], 11);
    } else if (points.length > 1) {
      this.map.fitBounds(L.latLngBounds(points).pad(0.18));
    }
  }
}
