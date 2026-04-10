import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { debounceTime } from 'rxjs/operators';

interface SavedParkingSpot {
  id: string;
  latitude: number;
  longitude: number;
  savedAt: string;
  updatedAt: string;
  locationLabel: string;
  level: string;
  zone: string;
  pillar: string;
  landmark: string;
  note: string;
  timerMinutes: number | null;
  expiryAt: string | null;
  photoDataUrl: string | null;
}

@Component({
  selector: 'app-find-my-parked-car',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './find-my-parked-car.page.html',
  styleUrls: ['./find-my-parked-car.page.scss']
})
export class FindMyParkedCarPage implements OnInit, OnDestroy {
  parkingForm!: FormGroup;

  readonly storageKey = 'smartutilitiesai_find_my_parked_car';
  readonly locationRefreshKey = 'smartutilitiesai_find_my_parked_car_last_refresh';

  isSaving = false;
  isGettingLocation = false;
  isUpdating = false;

  saveSuccess = false;
  automationHintVisible = false;
  oldSpotDetected = false;
  isOffline = typeof navigator !== 'undefined' ? !navigator.onLine : false;

  notificationSupported =
    typeof window !== 'undefined' && 'Notification' in window;

  geolocationSupported =
    typeof navigator !== 'undefined' && 'geolocation' in navigator;

  currentLatitude: number | null = null;
  currentLongitude: number | null = null;
  currentDistanceMeters: number | null = null;

  previewImage: string | null = null;
  savedSpot: SavedParkingSpot | null = null;

  countdownText = '';
  timerState: 'none' | 'normal' | 'warning' | 'expired' = 'none';

  private countdownInterval: ReturnType<typeof setInterval> | null = null;
  private expiryNotified = false;
  private onlineHandler = () => {
    this.isOffline = false;
  };
  private offlineHandler = () => {
    this.isOffline = true;
  };

  readonly lastUpdatedLabel = signal('');
  readonly parkedAgoLabel = signal('');

  readonly hasSavedSpot = computed(() => !!this.savedSpot);
  readonly hasPhotoPreview = computed(() => !!this.previewImage);

  constructor(private fb: FormBuilder) {}

  ngOnInit(): void {
    this.parkingForm = this.fb.group({
      level: [''],
      zone: [''],
      pillar: [''],
      landmark: [''],
      note: [''],
      timerMinutes: [''],
      photoDataUrl: ['']
    });

    this.loadSavedSpot();
    this.setupAutoSaveFormChanges();
    this.refreshCurrentLocation(false);
    this.requestNotificationPermissionSilently();

    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.onlineHandler);
      window.addEventListener('offline', this.offlineHandler);
    }
  }

  ngOnDestroy(): void {
    this.clearCountdown();

    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.onlineHandler);
      window.removeEventListener('offline', this.offlineHandler);
    }
  }

  async saveParkingSpot(): Promise<void> {
    this.isSaving = true;
    this.saveSuccess = false;
    this.automationHintVisible = false;

    try {
      const position = await this.getCurrentPosition();

      this.currentLatitude = position.coords.latitude;
      this.currentLongitude = position.coords.longitude;

      const timerMinutes = this.parseTimerMinutes(this.parkingForm.value.timerMinutes);
      const nowIso = new Date().toISOString();

      const expiryAt =
        timerMinutes && timerMinutes > 0
          ? new Date(Date.now() + timerMinutes * 60 * 1000).toISOString()
          : null;

      const newSpot: SavedParkingSpot = {
        id: this.savedSpot?.id || this.generateId(),
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        savedAt: this.savedSpot?.savedAt || nowIso,
        updatedAt: nowIso,
        locationLabel: this.buildLocationLabel(
          position.coords.latitude,
          position.coords.longitude
        ),
        level: (this.parkingForm.value.level || '').trim(),
        zone: (this.parkingForm.value.zone || '').trim(),
        pillar: (this.parkingForm.value.pillar || '').trim(),
        landmark: (this.parkingForm.value.landmark || '').trim(),
        note: (this.parkingForm.value.note || '').trim(),
        timerMinutes,
        expiryAt,
        photoDataUrl: this.previewImage
      };

      this.savedSpot = newSpot;
      this.persistSpot();
      this.calculateDistance();
      this.startCountdown();
      this.updateTimeLabels();

      this.saveSuccess = true;
      this.isUpdating = false;
      this.oldSpotDetected = false;

      if (
        !newSpot.level &&
        !newSpot.zone &&
        !newSpot.pillar &&
        !newSpot.landmark &&
        !newSpot.note &&
        !newSpot.photoDataUrl
      ) {
        this.automationHintVisible = true;
      }
    } catch (error) {
      console.error('Unable to save parking spot:', error);
      alert(
        'Could not capture your current location. In basements, GPS may be weak. You can still save level, zone, pillar, note, and photo offline.'
      );
    } finally {
      this.isSaving = false;
    }
  }

  async updateSpot(): Promise<void> {
    this.isUpdating = true;
    await this.saveParkingSpot();
  }

  async replaceSpot(): Promise<void> {
    const shouldReplace = confirm(
      'Replace your existing saved parking spot with your current location?'
    );
    if (!shouldReplace) return;

    this.savedSpot = null;
    await this.saveParkingSpot();
  }

  clearSavedSpot(): void {
    const shouldClear = confirm('Clear the saved parking spot?');
    if (!shouldClear) return;

    this.savedSpot = null;
    this.previewImage = null;
    this.currentDistanceMeters = null;
    this.countdownText = '';
    this.timerState = 'none';
    this.saveSuccess = false;
    this.oldSpotDetected = false;
    this.automationHintVisible = false;
    this.expiryNotified = false;

    localStorage.removeItem(this.storageKey);
    this.clearCountdown();

    this.parkingForm.reset({
      level: '',
      zone: '',
      pillar: '',
      landmark: '',
      note: '',
      timerMinutes: '',
      photoDataUrl: ''
    });
  }

  loadSavedSpot(): void {
    const raw = localStorage.getItem(this.storageKey);
    if (!raw) return;

    try {
      const parsed = JSON.parse(raw) as SavedParkingSpot;
      const savedTime = new Date(parsed.updatedAt || parsed.savedAt).getTime();
      const ageHours = (Date.now() - savedTime) / (1000 * 60 * 60);

      if (ageHours > 24) {
        this.oldSpotDetected = true;
      }

      this.savedSpot = parsed;
      this.previewImage = parsed.photoDataUrl || null;

      this.parkingForm.patchValue(
        {
          level: parsed.level || '',
          zone: parsed.zone || '',
          pillar: parsed.pillar || '',
          landmark: parsed.landmark || '',
          note: parsed.note || '',
          timerMinutes: parsed.timerMinutes ?? '',
          photoDataUrl: parsed.photoDataUrl || ''
        },
        { emitEvent: false }
      );

      this.startCountdown();
      this.updateTimeLabels();
    } catch (error) {
      console.error('Failed to load saved parking spot:', error);
      localStorage.removeItem(this.storageKey);
    }
  }

  dismissOldSpotWarning(): void {
    this.oldSpotDetected = false;
  }

  keepExistingSpot(): void {
    this.oldSpotDetected = false;
  }

  async refreshCurrentLocation(showFeedback = true): Promise<void> {
    if (!this.geolocationSupported) {
      if (showFeedback) {
        alert('Location is not supported in this browser.');
      }
      return;
    }

    try {
      this.isGettingLocation = true;

      const position = await this.getCurrentPosition();

      this.currentLatitude = position.coords.latitude;
      this.currentLongitude = position.coords.longitude;

      this.calculateDistance();
      localStorage.setItem(this.locationRefreshKey, new Date().toISOString());

      if (showFeedback) {
        this.saveSuccess = false;
      }
    } catch (error) {
      console.error('Could not refresh current location:', error);
      if (showFeedback) {
        alert(
          'Could not refresh your current location. In underground parking, signal may be weak. Your saved details still remain available offline.'
        );
      }
    } finally {
      this.isGettingLocation = false;
    }
  }

  setTimerPreset(minutes: number): void {
    this.parkingForm.patchValue({ timerMinutes: minutes });
  }

  clearTimer(): void {
    this.parkingForm.patchValue({ timerMinutes: '' });

    if (this.savedSpot) {
      this.savedSpot = {
        ...this.savedSpot,
        timerMinutes: null,
        expiryAt: null,
        updatedAt: new Date().toISOString()
      };
      this.persistSpot();
      this.startCountdown();
      this.updateTimeLabels();
    }
  }

  onPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      this.previewImage = reader.result as string;
      this.parkingForm.patchValue({
        photoDataUrl: this.previewImage
      });

      if (this.savedSpot) {
        this.savedSpot = {
          ...this.savedSpot,
          photoDataUrl: this.previewImage,
          updatedAt: new Date().toISOString()
        };
        this.persistSpot();
        this.updateTimeLabels();
      }
    };

    reader.readAsDataURL(file);
  }

  removePhoto(): void {
    this.previewImage = null;
    this.parkingForm.patchValue({ photoDataUrl: '' });

    if (this.savedSpot) {
      this.savedSpot = {
        ...this.savedSpot,
        photoDataUrl: null,
        updatedAt: new Date().toISOString()
      };
      this.persistSpot();
      this.updateTimeLabels();
    }
  }

  navigateBack(): void {
    if (!this.savedSpot) return;

    if (this.isOffline) {
      alert(
        'You are offline. Your parking details are saved locally. Reconnect to open online directions, or use the saved note/photo to find your car.'
      );
      return;
    }

    const url = `https://www.google.com/maps/dir/?api=1&destination=${this.savedSpot.latitude},${this.savedSpot.longitude}`;
    window.open(url, '_blank');
  }

  openInMaps(): void {
    if (!this.savedSpot) return;

    if (this.isOffline) {
      alert(
        'You are offline. Your saved coordinates, notes, and photo are still available locally.'
      );
      return;
    }

    const url = `https://www.google.com/maps/search/?api=1&query=${this.savedSpot.latitude},${this.savedSpot.longitude}`;
    window.open(url, '_blank');
  }

  copyCoordinates(): void {
    if (!this.savedSpot) return;

    const text = `${this.savedSpot.latitude}, ${this.savedSpot.longitude}`;
    navigator.clipboard
      .writeText(text)
      .then(() => alert('Coordinates copied successfully.'))
      .catch(() => alert('Could not copy coordinates.'));
  }

  copyParkingSummary(): void {
    if (!this.savedSpot) return;

    const summary = this.buildShareText();
    navigator.clipboard
      .writeText(summary)
      .then(() => alert('Parking details copied successfully.'))
      .catch(() => alert('Could not copy parking details.'));
  }

  async shareSpot(): Promise<void> {
    if (!this.savedSpot) return;

    const shareText = this.buildShareText();

    try {
      if (navigator.share) {
        await navigator.share({
          title: 'My Parked Car',
          text: shareText
        });
      } else {
        await navigator.clipboard.writeText(shareText);
        alert('Parking spot details copied for sharing.');
      }
    } catch (error) {
      console.error('Share cancelled or failed:', error);
    }
  }

  get savedTimeLabel(): string {
    if (!this.savedSpot?.savedAt) return '';
    return new Date(this.savedSpot.savedAt).toLocaleString();
  }

  get updatedTimeLabel(): string {
    return this.lastUpdatedLabel();
  }

  get parkedAgoText(): string {
    return this.parkedAgoLabel();
  }

  get distanceLabel(): string {
    if (this.currentDistanceMeters === null || this.currentDistanceMeters === undefined) {
      return 'Distance unavailable';
    }

    if (this.currentDistanceMeters < 1000) {
      return `${Math.round(this.currentDistanceMeters)} m away`;
    }

    return `${(this.currentDistanceMeters / 1000).toFixed(2)} km away`;
  }

  get timerStatusLabel(): string {
    switch (this.timerState) {
      case 'warning':
        return 'Expiring soon';
      case 'expired':
        return 'Expired';
      case 'normal':
        return 'Active';
      default:
        return 'Not set';
    }
  }

  private setupAutoSaveFormChanges(): void {
    this.parkingForm.valueChanges
      .pipe(debounceTime(300))
      .subscribe((value) => {
        if (!this.savedSpot) return;

        const timerMinutes = this.parseTimerMinutes(value.timerMinutes);

        this.savedSpot = {
          ...this.savedSpot,
          level: (value.level || '').trim(),
          zone: (value.zone || '').trim(),
          pillar: (value.pillar || '').trim(),
          landmark: (value.landmark || '').trim(),
          note: (value.note || '').trim(),
          timerMinutes,
          expiryAt: timerMinutes
            ? new Date(Date.now() + timerMinutes * 60 * 1000).toISOString()
            : null,
          updatedAt: new Date().toISOString(),
          photoDataUrl: this.previewImage
        };

        this.persistSpot();
        this.startCountdown();
        this.updateTimeLabels();
        this.calculateDistance();
      });
  }

  private persistSpot(): void {
    if (!this.savedSpot) return;
    localStorage.setItem(this.storageKey, JSON.stringify(this.savedSpot));
  }

  private parseTimerMinutes(value: unknown): number | null {
    if (value === null || value === undefined || value === '') return null;
    const num = Number(value);
    return Number.isFinite(num) && num > 0 ? num : null;
  }

  private buildLocationLabel(lat: number, lng: number): string {
    return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  }

  private buildShareText(): string {
    if (!this.savedSpot) return '';

    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${this.savedSpot.latitude},${this.savedSpot.longitude}`;

    return [
      'My parked car location',
      this.savedSpot.level ? `Level: ${this.savedSpot.level}` : '',
      this.savedSpot.zone ? `Zone: ${this.savedSpot.zone}` : '',
      this.savedSpot.pillar ? `Pillar: ${this.savedSpot.pillar}` : '',
      this.savedSpot.landmark ? `Landmark: ${this.savedSpot.landmark}` : '',
      this.savedSpot.note ? `Note: ${this.savedSpot.note}` : '',
      `Saved: ${this.savedTimeLabel}`,
      mapsUrl
    ]
      .filter(Boolean)
      .join('\n');
  }

  private async getCurrentPosition(): Promise<GeolocationPosition> {
    return new Promise((resolve, reject) => {
      if (!this.geolocationSupported) {
        reject(new Error('Geolocation not supported'));
        return;
      }

      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 15000
      });
    });
  }

  private calculateDistance(): void {
    if (
      !this.savedSpot ||
      this.currentLatitude === null ||
      this.currentLongitude === null
    ) {
      this.currentDistanceMeters = null;
      return;
    }

    this.currentDistanceMeters = this.getDistanceInMeters(
      this.currentLatitude,
      this.currentLongitude,
      this.savedSpot.latitude,
      this.savedSpot.longitude
    );
  }

  private getDistanceInMeters(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
  ): number {
    const R = 6371000;
    const dLat = this.toRad(lat2 - lat1);
    const dLon = this.toRad(lon2 - lon1);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRad(lat1)) *
        Math.cos(this.toRad(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  private toRad(value: number): number {
    return (value * Math.PI) / 180;
  }

  private startCountdown(): void {
    this.clearCountdown();
    this.expiryNotified = false;

    if (!this.savedSpot?.expiryAt) {
      this.countdownText = '';
      this.timerState = 'none';
      return;
    }

    const updateCountdown = () => {
      if (!this.savedSpot?.expiryAt) return;

      const expiryTime = new Date(this.savedSpot.expiryAt).getTime();
      const now = Date.now();
      const diff = expiryTime - now;

      if (diff <= 0) {
        this.countdownText = 'Parking timer expired';
        this.timerState = 'expired';

        if (!this.expiryNotified) {
          this.expiryNotified = true;
          this.sendExpiryNotification();
        }

        this.clearCountdown();
        return;
      }

      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      this.countdownText =
        `${String(hours).padStart(2, '0')}:` +
        `${String(minutes).padStart(2, '0')}:` +
        `${String(seconds).padStart(2, '0')}`;

      if (diff <= 10 * 60 * 1000) {
        this.timerState = 'warning';
      } else {
        this.timerState = 'normal';
      }
    };

    updateCountdown();
    this.countdownInterval = setInterval(updateCountdown, 1000);
  }

  private clearCountdown(): void {
    if (this.countdownInterval) {
      clearInterval(this.countdownInterval);
      this.countdownInterval = null;
    }
  }

  private sendExpiryNotification(): void {
    if (!this.notificationSupported) return;

    if (Notification.permission === 'granted') {
      new Notification('Parking timer expired', {
        body: 'Your parking time may be over. Check your vehicle.'
      });
    }
  }

  private requestNotificationPermissionSilently(): void {
    if (!this.notificationSupported) return;
    if (Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  }

  private updateTimeLabels(): void {
    if (!this.savedSpot) {
      this.lastUpdatedLabel.set('');
      this.parkedAgoLabel.set('');
      return;
    }

    const updated = new Date(this.savedSpot.updatedAt || this.savedSpot.savedAt);
    const saved = new Date(this.savedSpot.savedAt);

    this.lastUpdatedLabel.set(updated.toLocaleString());
    this.parkedAgoLabel.set(this.getRelativeTime(saved));
  }

  private getRelativeTime(date: Date): string {
    const diffMs = Date.now() - date.getTime();
    const minutes = Math.floor(diffMs / (1000 * 60));
    const hours = Math.floor(diffMs / (1000 * 60 * 60));
    const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (minutes < 1) return 'Parked just now';
    if (minutes < 60) return `Parked ${minutes} min ago`;
    if (hours < 24) return `Parked ${hours} hour${hours > 1 ? 's' : ''} ago`;
    return `Parked ${days} day${days > 1 ? 's' : ''} ago`;
  }

  private generateId(): string {
    return `park_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }
}