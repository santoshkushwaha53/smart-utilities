import { Component, OnInit, HostListener, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { FormsModule } from '@angular/forms';
import { DockComponent } from '../../../shared/doc/dock.component';
import { HeaderComponent } from '../../../shared/doc/header.component';

type Hand = 'left' | 'right';

@Component({
  selector: 'app-palm-reading',
  standalone: true,
  imports: [CommonModule, IonicModule, FormsModule, DockComponent, HeaderComponent],
  templateUrl: './palm-reading.page.html',
  styleUrls: ['./palm-reading.page.scss'],
})
export class PalmReadingPage implements OnInit {
  // UI state
  activeHand: Hand = 'right';
  isProcessing = false;
  showResults = false;               // <— controls capture vs results view
  activeFilter = 'love';
  credits = 120;

  // Image preview
  previewSrc: string | null = null;

  // Filters
  filters = [
    { name: 'Love',   icon: 'heart',     color: '#EC4899' },
    { name: 'Career', icon: 'briefcase', color: '#F59E0B' },
    { name: 'Wealth', icon: 'cash',      color: '#10B981' },
    { name: 'Health', icon: 'fitness',   color: '#EF4444' },
    { name: 'Future', icon: 'star',      color: '#A855F7' },
  ];

  // Parallax ref
  @ViewChild('parallax', { read: ElementRef }) parallax?: ElementRef<HTMLImageElement>;

  constructor(private el: ElementRef<HTMLElement>) {}

  ngOnInit(): void {
    if (window && 'DeviceOrientationEvent' in window) {
      window.addEventListener('deviceorientation', this.onDeviceTilt as any, { passive: true });
    }
  }

  // Desktop parallax
  @HostListener('document:mousemove', ['$event'])
  onMouseMove(e: MouseEvent) {
    const img = this.el.nativeElement.querySelector('.constellation-parallax') as HTMLElement | null;
    if (!img) return;
    const cx = window.innerWidth / 2;
    const dx = (e.clientX - cx) / cx; // -1..1
    const y = 20 + (e.clientY / window.innerHeight) * 4;
    img.style.transform = `translateX(calc(-50% + ${dx * 20}px)) translateY(${(y - 20) * 0.8}px)`;
  }

  private onDeviceTilt = (e: DeviceOrientationEvent) => {
    const img = this.el.nativeElement.querySelector('.constellation-parallax') as HTMLElement | null;
    if (!img) return;
    const gamma = e.gamma ?? 0;
    img.style.transform = `translateX(calc(-50% + ${gamma * 0.8}px))`;
  };

  toggleHand(hand: Hand) {
    this.activeHand = hand;
  }

  selectFilter(filterName: string) {
    this.activeFilter = filterName;
  }

  // File chosen -> preview -> start scan
  onFileChosen(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      this.previewSrc = reader.result as string;
      setTimeout(() => this.startReading(), 150);  // auto-start for smooth UX
    };
    reader.readAsDataURL(file);
  }

  // Camera button (simple, cross-platform)
  openCamera() {
    const cameraInput = document.createElement('input');
    cameraInput.type = 'file';
    cameraInput.accept = 'image/*';
    (cameraInput as any).capture = 'environment';
    cameraInput.onchange = (e: any) => this.onFileChosen(e);
    cameraInput.click();
  }

  // Scan flow
  startReading() {
    if (!this.previewSrc) console.warn('Starting without an image – demo mode.');
    this.isProcessing = true;
    this.showResults = false;

    // simulate async inference
    setTimeout(() => {
      this.isProcessing = false;
      this.showResults = true;
      setTimeout(() => {
        document.getElementById('lifeline-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 0);
    }, 1200);
  }

  retakeReading() {
    this.showResults = false;
    // keep preview so user can rescan; uncomment to clear:
    // this.previewSrc = null;
  }

  saveReading() {
    const snapshot = {
      hand: this.activeHand,
      focus: this.activeFilter,
      ...this.readingData
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'palm-reading.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  openCredits() {
    alert('Credits shop coming soon ✨');
  }

  // Helper for icons
  getIconName(name: string): string {
    const key = name.toLowerCase();
    switch (key) {
      case 'love': return 'heart-outline';
      case 'career': return 'briefcase-outline';
      case 'wealth': return 'cash-outline';
      case 'health': return 'fitness-outline';
      case 'future': return 'star-outline';
      default: return 'ellipse-outline';
    }
  }

  // ---- Demo reading data ----
  readingData = {
    summaryBullets: [
      'Strong Venus mount indicates natural charm and artistic abilities',
      'Apollo line suggests recognition and success in creative fields',
      'Jupiter influence brings leadership opportunities this year'
    ],
    tags: [
      { icon: 'heart-outline', text: 'Warmth & magnetism' },
      { icon: 'color-palette-outline', text: 'Creative recognition' },
      { icon: 'trophy-outline', text: 'Leadership moments' }
    ],
    lucky: { day: 'Friday', element: 'Water', color: 'Deep Blue' },
    mounts: { venus: 4.2, jupiter: 3.6, saturn: 3.4, apollo: 4.5, mercury: 3.9 },
    lines: {
      lifeline: {
        summary: 'Your lifeline shows strong vitality and resilience. The deep, clear curve indicates excellent health and longevity.',
        detail:  'Length and depth suggest natural healing abilities and steady energy. Branches indicate periods of growth and renewal.'
      },
      headline: {
        summary: 'A well-balanced mind with strong analytical abilities. Your headline reveals excellent decision-making skills.',
        detail:  'Straight path signals logic; gentle curves add creative intuition. You blend reason with imagination effectively.'
      },
      heartline: {
        summary: 'Deep emotional connections and strong capacity for love. Your heartline indicates loyalty and passionate relationships.',
        detail:  'Upward curve shows optimism in love. Fine lines indicate empathy and meaningful bonds.'
      },
      fate: {
        summary: 'Strong career potential with natural leadership abilities. Success through determination and hard work.',
        detail:  'Clear vertical line points to recognition. Multiple success periods across your career arc.'
      }
    }
  };
}
