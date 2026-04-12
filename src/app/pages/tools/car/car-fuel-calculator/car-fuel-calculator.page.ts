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

@Component({
  selector: 'app-car-fuel-calculator',
  standalone: true,
  imports: [CommonModule, FormsModule, HttpClientModule],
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

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.initMap();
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
    this.renderMarkersOnly();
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
    this.routeError = '';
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
    this.routeError = '';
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

        const baseDistanceKm = Number(route.distance || 0) / 1000;
        const baseDurationMinutes = Number(route.duration || 0) / 60;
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

        this.routeFound = true;
        this.drawRoute(
          coordinates.map((coord: [number, number]) => [coord[1], coord[0]] as [number, number])
        );
        this.isPlanningRoute = false;
      },
      error: () => {
        this.routeFound = false;
        this.routeMetrics = null;
        this.routeError = 'The route service is temporarily unavailable. Try again in a moment.';
        this.isPlanningRoute = false;
      }
    });
  }

  useMyLocationAsStart(): void {
    if (!isPlatformBrowser(this.platformId) || !('geolocation' in navigator)) {
      this.fromSearchError = 'Live location is not available in this browser.';
      return;
    }

    this.isSearchingFrom = true;
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const place: PlaceSuggestion = {
          displayName: `Current location (${position.coords.latitude.toFixed(5)}, ${position.coords.longitude.toFixed(5)})`,
          lat: position.coords.latitude,
          lon: position.coords.longitude
        };

        this.zone.run(() => {
          this.selectPlace('from', place);
          this.isSearchingFrom = false;
        });
      },
      () => {
        this.zone.run(() => {
          this.fromSearchError = 'Could not read your current location.';
          this.isSearchingFrom = false;
        });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 }
    );
  }

  preset(values: Partial<typeof this.form>): void {
    this.form = { ...this.form, ...values };
    if (this.routeFound) {
      this.calculateJourney();
    }
  }

  formatCurrency(value: number): string {
    return new Intl.NumberFormat('en-MY', {
      style: 'currency',
      currency: 'MYR',
      maximumFractionDigits: 2
    }).format(value || 0);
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
      .set('addressdetails', '0');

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
            lon: Number(item.lon)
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
