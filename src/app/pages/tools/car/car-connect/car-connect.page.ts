import { CommonModule, isPlatformBrowser } from '@angular/common';
import {
  Component,
  Inject,
  PLATFORM_ID,
  OnInit,
  computed,
  signal
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import QRCode from 'qrcode';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

type AlertPreset =
  | '🚗 Please move your car'
  | '⏳ Urgent, I am blocked'
  | '📢 Your car is blocking exit'
  | '🙏 Kindly contact me';

type ContactMode = 'direct' | 'private';
type StickerTemplate = 'clean' | 'modern' | 'soft' | 'bold' | 'premium';

interface CarOwnerProfile {
  id: string;
  code: string;
  ownerName: string;
  vehicleNumber: string;
  phone: string;
  allowCall: boolean;
  allowSms: boolean;
  allowWhatsapp: boolean;
  note: string;
  updatedAt: number;
  contactMode: ContactMode;
  stickerMessage: string;
  stickerTemplate: StickerTemplate;
  signalEnabled: boolean;
}

interface VisitorAlert {
  id: string;
  ownerCode: string;
  message: string;
  senderNote: string;
  createdAt: number;
}

@Component({
  selector: 'app-car-connect-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './car-connect.page.html',
  styleUrl: './car-connect.page.scss'
})
export class CarConnectPage implements OnInit {
  private readonly storageKey = 'smartutilitiesai_car_connect_profile_v4';
  private readonly alertsKey = 'smartutilitiesai_car_connect_alerts_v4';
  private readonly signalServerUrl = 'wss://smartutilitiesai-signal-server.onrender.com';

  loading = signal(true);
  saving = signal(false);
  showOwnerForm = signal(true);
  toast = signal('');
  ownerFound = signal(false);
  qrDataUrl = signal('');
  currentProfile = signal<CarOwnerProfile | null>(null);
  ownerAlerts = signal<VisitorAlert[]>([]);
  visitorCode = signal('');
  activeVisitorOwner = signal<CarOwnerProfile | null>(null);
  senderNote = signal('');
  copied = signal(false);
  online = signal(true);
  chatOpen = signal(false);
  liveMessage = signal('');
  signalConnected = signal(false);
  signalConnecting = signal(false);

  ownerName = '';
  vehicleNumber = '';
  phone = '';
  preferredCode = '';
  allowCall = true;
  allowSms = false;
  allowWhatsapp = true;
  contactMode: ContactMode = 'direct';
  note = 'Call only if urgent. I will come shortly.';
  stickerMessage = 'Please call me if I am blocking your car';
  stickerTemplate: StickerTemplate = 'clean';
  signalEnabled = true;

  readonly presets: AlertPreset[] = [
    '🚗 Please move your car',
    '⏳ Urgent, I am blocked',
    '📢 Your car is blocking exit',
    '🙏 Kindly contact me'
  ];

  readonly templateOptions: { key: StickerTemplate; label: string; preview: string }[] = [
    { key: 'clean', label: 'Classic', preview: 'Bright and minimal' },
    { key: 'modern', label: 'Modern', preview: 'Cool blue design' },
    { key: 'soft', label: 'Soft', preview: 'Warm pastel theme' },
    { key: 'bold', label: 'Bold', preview: 'High-contrast print' },
    { key: 'premium', label: 'Premium', preview: 'Luxury gradient look' }
  ];

  readonly isVisitorView = computed(() => !!this.visitorCode() && this.ownerFound());
  readonly isOwnerView = computed(() => !this.visitorCode());

  readonly availabilityStatus = computed(() => {
    const profile = this.currentProfile();
    if (!profile) return 'Ready to create your contact card';
    if (profile.contactMode === 'direct' && profile.phone) return 'Available now';
    return 'Signal room ready';
  });

  readonly dashboardUrl = computed(() => {
    const profile = this.currentProfile();
    if (!profile || !isPlatformBrowser(this.platformId)) return '';
    return `${window.location.origin}/tools/car/car-connect?code=${profile.code}`;
  });

  readonly ownerSignalUrl = computed(() => {
    const profile = this.currentProfile();
    if (!profile || !isPlatformBrowser(this.platformId)) return '';
    return this.buildSignalUrl(profile.code, 'sender');
  });

  readonly scannerSignalUrl = computed(() => {
    const profile = this.currentProfile();
    if (!profile || !isPlatformBrowser(this.platformId)) return '';
    return this.buildSignalUrl(profile.code, 'receiver');
  });

  readonly visitorSignalUrl = computed(() => {
    const owner = this.activeVisitorOwner();
    if (!owner || !isPlatformBrowser(this.platformId)) return '';
    return this.buildSignalUrl(owner.code, 'receiver');
  });

  readonly hasPhone = computed(() => {
    const owner = this.activeVisitorOwner();
    return !!owner?.phone?.trim();
  });

  readonly stickyBarVisible = computed(() => this.isVisitorView());

  constructor(
    private route: ActivatedRoute,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  async ngOnInit(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) {
      this.loading.set(false);
      return;
    }

    this.online.set(navigator.onLine);
    window.addEventListener('online', () => this.online.set(true));
    window.addEventListener('offline', () => this.online.set(false));

    const queryCode = this.route.snapshot.queryParamMap.get('code')?.trim();

    if (queryCode) {
      this.visitorCode.set(queryCode.toUpperCase());
      this.loadOwnerByCode(this.visitorCode());
    } else {
      this.loadSavedProfile();
    }

    this.loading.set(false);
  }

  async saveOwnerProfile(): Promise<void> {
    const ownerName = this.ownerName.trim();
    const vehicleNumber = this.vehicleNumber.trim().toUpperCase();
    const phone = this.phone.trim();
    const preferredCode = this.preferredCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');

    if (!vehicleNumber) {
      this.showToast('Please enter vehicle number');
      return;
    }

    if (this.contactMode === 'direct' && !phone) {
      this.showToast('Please enter phone number for direct mode');
      return;
    }

    this.saving.set(true);

    try {
      const existing = this.currentProfile();
      const profile: CarOwnerProfile = {
        id: existing?.id || this.makeId(),
        code: existing?.code || preferredCode || this.makePermanentCode(vehicleNumber),
        ownerName,
        vehicleNumber,
        phone: this.contactMode === 'direct' ? phone : '',
        allowCall: this.contactMode === 'direct' ? this.allowCall : false,
        allowSms: false,
        allowWhatsapp: this.contactMode === 'direct' ? this.allowWhatsapp : false,
        note: this.note.trim(),
        updatedAt: Date.now(),
        contactMode: this.contactMode,
        stickerMessage: this.stickerMessage.trim() || 'Please call me if I am blocking your car',
        stickerTemplate: this.stickerTemplate,
        signalEnabled: this.contactMode === 'private' ? this.signalEnabled : false
      };

      localStorage.setItem(this.storageKey, JSON.stringify(profile));
      this.currentProfile.set(profile);
      this.showOwnerForm.set(false);
      await this.generateQr();
      this.loadAlerts();

      this.showToast('Parking sticker saved successfully');
    } catch {
      this.showToast('Unable to save profile');
    } finally {
      this.saving.set(false);
    }
  }

  editProfile(): void {
    const profile = this.currentProfile();
    if (!profile) return;

    this.ownerName = profile.ownerName;
    this.vehicleNumber = profile.vehicleNumber;
    this.phone = profile.phone;
    this.allowCall = profile.allowCall;
    this.allowSms = profile.allowSms;
    this.allowWhatsapp = profile.allowWhatsapp;
    this.note = profile.note;
    this.preferredCode = profile.code;
    this.contactMode = profile.contactMode;
    this.stickerMessage = profile.stickerMessage || 'Please call me if I am blocking your car';
    this.stickerTemplate = profile.stickerTemplate || 'clean';
    this.signalEnabled = profile.signalEnabled ?? true;
    this.showOwnerForm.set(true);
  }

  async regenerateCard(): Promise<void> {
    const profile = this.currentProfile();
    if (!profile) return;

    const updated: CarOwnerProfile = {
      ...profile,
      code: this.makePermanentCode(profile.vehicleNumber),
      updatedAt: Date.now()
    };

    localStorage.setItem(this.storageKey, JSON.stringify(updated));
    this.currentProfile.set(updated);
    await this.generateQr();
    this.showToast('New permanent code generated');
  }

  loadOwnerByCode(code: string): void {
    const saved = this.safeParse<CarOwnerProfile>(localStorage.getItem(this.storageKey));

    if (saved && saved.code === code) {
      this.activeVisitorOwner.set(saved);
      this.ownerFound.set(true);

      return;
    }

    this.activeVisitorOwner.set(null);
    this.ownerFound.set(false);
  }

  goVisitorLookup(): void {
    const code = this.visitorCode().trim().toUpperCase();
    if (!code) {
      this.showToast('Enter code first');
      return;
    }
    this.loadOwnerByCode(code);
  }

  selectTemplate(template: StickerTemplate): void {
    this.stickerTemplate = template;
  }

  sendPreset(message: AlertPreset): void {
    this.sendAlert(message);
  }

  sendCustomAlert(): void {
    const note = this.senderNote().trim();
    if (!note) {
      this.showToast('Write a message first');
      return;
    }
    this.sendAlert(note);
  }

  sendChatMessage(): void {
    const message = this.liveMessage().trim();
    if (!message) {
      this.showToast('Type a quick message');
      return;
    }

    const owner = this.activeVisitorOwner();
    this.liveMessage.set(message);
    this.openChat();
  }

  openChat(): void {
    const url = this.visitorSignalUrl();
    if (!url) {
      this.showToast('Signal room is not ready');
      return;
    }

    this.chatOpen.set(false);
    window.location.href = url;
  }

  closeChat(): void {
    this.chatOpen.set(false);
  }

  private sendAlert(message: string): void {
    const owner = this.activeVisitorOwner();
    if (!owner) {
      this.showToast('Owner not found');
      return;
    }

    const alerts = this.safeParse<VisitorAlert[]>(
      localStorage.getItem(this.alertsKey)
    ) || [];

    const newAlert: VisitorAlert = {
      id: this.makeId(),
      ownerCode: owner.code,
      message,
      senderNote: this.senderNote().trim(),
      createdAt: Date.now()
    };

    alerts.unshift(newAlert);
    localStorage.setItem(this.alertsKey, JSON.stringify(alerts));
    this.senderNote.set('');
    this.loadAlerts();
    this.showToast('Alert sent');
  }

  loadSavedProfile(): void {
    const saved = this.safeParse<CarOwnerProfile>(localStorage.getItem(this.storageKey));

    if (!saved) {
      this.showOwnerForm.set(true);
      return;
    }

    this.currentProfile.set(saved);
    this.ownerName = saved.ownerName;
    this.vehicleNumber = saved.vehicleNumber;
    this.phone = saved.phone;
    this.allowCall = saved.allowCall;
    this.allowSms = saved.allowSms;
    this.allowWhatsapp = saved.allowWhatsapp ?? true;
    this.note = saved.note;
    this.preferredCode = saved.code;
    this.contactMode = saved.contactMode || 'direct';
    this.stickerMessage = saved.stickerMessage || 'Please call me if I am blocking your car';
    this.stickerTemplate = saved.stickerTemplate || 'clean';
    this.signalEnabled = saved.signalEnabled ?? true;
    this.showOwnerForm.set(false);
    this.generateQr();
    this.loadAlerts();

  }

  loadAlerts(): void {
    const profile = this.currentProfile();
    if (!profile) {
      this.ownerAlerts.set([]);
      return;
    }

    const alerts = this.safeParse<VisitorAlert[]>(localStorage.getItem(this.alertsKey)) || [];
    this.ownerAlerts.set(alerts.filter(a => a.ownerCode === profile.code).slice(0, 10));
  }

  clearAlerts(): void {
    const profile = this.currentProfile();
    if (!profile) return;

    const alerts = this.safeParse<VisitorAlert[]>(localStorage.getItem(this.alertsKey)) || [];
    const filtered = alerts.filter(a => a.ownerCode !== profile.code);
    localStorage.setItem(this.alertsKey, JSON.stringify(filtered));
    this.loadAlerts();
    this.showToast('Alerts cleared');
  }

  async generateQr(): Promise<void> {
    const profile = this.currentProfile();
    let qrContent: string;

    if (profile?.contactMode === 'direct' && profile.phone?.trim()) {
      const digits = profile.phone.replace(/\D+/g, '');
      qrContent = `tel:${digits}`;
    } else {
      qrContent = this.scannerSignalUrl();
    }

    if (!qrContent) return;

    try {
      const dataUrl = await QRCode.toDataURL(qrContent, {
        width: 900,
        margin: 1
      });
      this.qrDataUrl.set(dataUrl);
    } catch {
      this.showToast('QR generation failed');
    }
  }

  async copyLink(): Promise<void> {
    const url = this.getShareUrl();
    if (!url || !navigator.clipboard) return;

    try {
      await navigator.clipboard.writeText(url);
      this.copied.set(true);
      this.showToast('Link copied');
      setTimeout(() => this.copied.set(false), 1800);
    } catch {
      this.showToast('Copy failed');
    }
  }

  async shareLink(): Promise<void> {
    const url = this.getShareUrl();
    const profile = this.currentProfile();
    if (!url || !profile) return;

    const text = profile.contactMode === 'direct'
      ? `Contact me if my car is blocking yours.\nCode: ${profile.code}\nVehicle: ${profile.vehicleNumber}`
      : `Scan to open my private SmartUtilitiesAI Signal room for message or call.\nCode: ${profile.code}\nVehicle: ${profile.vehicleNumber}`;

    const nav = navigator as Navigator & {
      share?: (data: { title?: string; text?: string; url?: string }) => Promise<void>;
    };

    if (nav.share) {
      try {
        await nav.share({
          title: 'Car Connect',
          text,
          url
        });
        return;
      } catch {}
    }

    await this.copyLink();
  }

  async shareWhatsAppSticker(): Promise<void> {
    const url = this.getShareUrl();
    const profile = this.currentProfile();
    if (!url || !profile) {
      this.showToast('Sticker not ready');
      return;
    }

    const text = encodeURIComponent(profile.contactMode === 'direct'
      ? `Contact me if my car is blocking yours.\nCode: ${profile.code}\nVehicle: ${profile.vehicleNumber}\n${url}`
      : `Open my private SmartUtilitiesAI Signal room for urgent parking contact.\nCode: ${profile.code}\nVehicle: ${profile.vehicleNumber}\n${url}`);
    window.location.href = `https://wa.me/?text=${text}`;
  }

  private async captureStickerCanvas(): Promise<HTMLCanvasElement | null> {
    if (!isPlatformBrowser(this.platformId)) return null;
    const sticker = document.getElementById('printableSticker');
    if (!sticker) return null;

    try {
      return await html2canvas(sticker, {
        backgroundColor: null,
        scale: 2,
        useCORS: true,
        allowTaint: false,
        logging: false
      });
    } catch {
      return null;
    }
  }

  async downloadStickerAsPdf(): Promise<void> {
    const canvas = await this.captureStickerCanvas();
    const profile = this.currentProfile();
    if (!canvas || !profile) {
      this.showToast('Sticker export failed');
      return;
    }

    try {
      const imgData = canvas.toDataURL('image/png');
      const orientation = canvas.width > canvas.height ? 'landscape' : 'portrait';
      const pdf = new jsPDF({ orientation, unit: 'px', format: [canvas.width, canvas.height] });
      pdf.addImage(imgData, 'PNG', 0, 0, canvas.width, canvas.height, undefined, 'FAST');
      pdf.save(`${profile.code || 'car-connect'}-sticker.pdf`);
    } catch {
      this.showToast('PDF download failed');
    }
  }

  async downloadStickerAsImage(): Promise<void> {
    const canvas = await this.captureStickerCanvas();
    const profile = this.currentProfile();
    if (!canvas || !profile) {
      this.showToast('Sticker export failed');
      return;
    }

    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${profile.code || 'car-connect'}-sticker.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    this.showToast('Sticker image downloaded');
  }

  printCard(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    window.print();
  }

  callOwner(): void {
    const owner = this.activeVisitorOwner();
    if (!owner?.phone || !owner.allowCall) {
      this.showToast('Call not available');
      return;
    }

    const digits = String(owner.phone).replace(/\D+/g, '');
    if (!digits) {
      this.showToast('Valid phone number required for direct call');
      return;
    }

    if (!isPlatformBrowser(this.platformId)) return;
    window.location.href = `tel:${digits}`;
  }

  whatsappOwner(): void {
    const owner = this.activeVisitorOwner();
    if (!owner?.phone || !owner.allowWhatsapp) {
      this.showToast('WhatsApp not available');
      return;
    }

    const digits = String(owner.phone).replace(/\D+/g, '');
    if (!digits) {
      this.showToast('Valid phone number required for WhatsApp');
      return;
    }

    const text = encodeURIComponent('Your car is blocking me. Please call or move your car.');
    window.location.href = `https://wa.me/${digits}?text=${text}`;
  }

  formatTime(ts: number): string {
    return new Date(ts).toLocaleString([], {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: 'short'
    });
  }

  openOwnerSignalRoom(): void {
    const url = this.ownerSignalUrl();
    if (!url) {
      this.showToast('Create your private contact card first');
      return;
    }

    window.open(url, '_blank', 'noopener');
  }

  async copySignalRoomLink(): Promise<void> {
    const url = this.scannerSignalUrl();
    if (!url || !navigator.clipboard) {
      this.showToast('Signal link unavailable');
      return;
    }

    try {
      await navigator.clipboard.writeText(url);
      this.showToast('Signal visitor link copied');
    } catch {
      this.showToast('Copy failed');
    }
  }

  private getShareUrl(): string {
    const profile = this.currentProfile();
    if (!profile) return '';
    return profile.contactMode === 'private' ? this.scannerSignalUrl() : this.dashboardUrl();
  }

  private buildSignalUrl(ownerCode: string, role: 'sender' | 'receiver'): string {
    const room = this.makeSignalRoomId(ownerCode);
    const url = new URL('/tools/car/car-connect/signal', window.location.origin);
    url.searchParams.set('room', room);
    url.searchParams.set('signal', this.signalServerUrl);

    if (role === 'receiver') {
      url.searchParams.set('role', 'receiver');
    }

    return url.toString();
  }

  private makeSignalRoomId(ownerCode: string): string {
    const clean = ownerCode.replace(/[^A-Z0-9_-]/g, '').slice(0, 9) || 'CARLINK';
    return `CAR${clean}`.slice(0, 12);
  }

  private makePermanentCode(vehicleNumber: string): string {
    const clean = vehicleNumber.replace(/[^A-Z0-9]/g, '').slice(-6) || 'CAR';
    return `${clean}`;
  }

  private makeId(): string {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  private safeParse<T>(value: string | null): T | null {
    if (!value) return null;
    try {
      return JSON.parse(value) as T;
    } catch {
      return null;
    }
  }

  private showToast(message: string): void {
    this.toast.set(message);
    setTimeout(() => {
      if (this.toast() === message) {
        this.toast.set('');
      }
    }, 2200);
  }
}
