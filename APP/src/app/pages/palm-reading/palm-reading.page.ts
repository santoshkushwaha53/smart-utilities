import {
  Component,
  OnInit,
  OnDestroy,
  HostListener,
  ViewChild,
  ElementRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { FormsModule } from '@angular/forms';

import { DockComponent } from '../../../shared/doc/dock.component';
import { HeaderComponent } from '../../../shared/doc/header.component';
import { ChatWidgetComponent } from '../../chat-widget/chat-widget.component';

type Hand = 'left' | 'right';

interface PalmReadingMeta {
  stabilityScore: number;
  linesDetected: number;
  lifeState: string;
  heartState: string;
  headState: string;
  fateState: string;
  bioResonance: string;
  destinyVector: string;
  soulIndex: string;
}

interface PalmReadingData {
  meta: PalmReadingMeta;
  summaryBullets: string[];
  tags: { icon: string; text: string }[];
  lucky: {
    day: string;
    element: string;
    color: string;
  };
  mounts: {
    venus: number;
    jupiter: number;
    saturn: number;
    apollo: number;
    mercury: number;
  };
  lines: {
    lifeline: {
      summary: string;
      detail: string;
    };
    headline: {
      summary: string;
      detail: string;
    };
    heartline: {
      summary: string;
      detail: string;
    };
    fate: {
      summary: string;
      detail: string;
    };
  };
}

interface ChatMessage {
  role: 'user' | 'ai';
  text: string;
}

@Component({
  selector: 'app-palm-reading',
  standalone: true,
  imports: [CommonModule, IonicModule, FormsModule, DockComponent, HeaderComponent,ChatWidgetComponent, ],
  templateUrl: './palm-reading.page.html',
  styleUrls: ['./palm-reading.page.scss'],
})
export class PalmReadingPage implements OnInit, OnDestroy {
  /** ===========================
   *  STATE
   *  =========================== */

  activeHand: Hand = 'right';
  credits = 120;

  isProcessing = false;    // controls "processing-card"
  showResults = false;     // controls results vs capture view
  activeFilter = 'love';
  previewSrc: string | null = null;

  // animated progress bar %
  scanProgress = 0;
  private progressTimer: any = null;

  // "session id" just to look futuristic
  sessionId = Math.floor(Date.now() / 1000);

  // flip to true when backend wired
  useLiveAPI = false;

  // CHART DATA
  mountPerc = {
    venus: 0,
    jupiter: 0,
    saturn: 0,
    apollo: 0,
    mercury: 0,
  };
  mountGradient = '';
  dominantMountName = '';

  // MODAL (line details)
  lineModalOpen = false;
  modalTitle = '';
  modalSummary = '';
  modalDetail = '';

  // CHAT
  chatOpen = false;
  chatMessages: ChatMessage[] = [
    {
      role: 'ai',
      text:
        'Hi, I am Sohum. Ask me anything about your palm: love path, career potential, health flow, destiny timing ✨',
    },
  ];
  userQuestion = '';

  @ViewChild('parallax', { read: ElementRef })
  parallax?: ElementRef<HTMLImageElement>;

  /** ===========================
   *  DEMO / MOCK DATA
   *  =========================== */

  readingData: PalmReadingData = {
    meta: {
      stabilityScore: 97,
      linesDetected: 4,
      lifeState: 'LOCKED',
      heartState: 'LOCKED',
      headState: 'LOCKED',
      fateState: 'LOCKED',
      bioResonance: 'Magnetic',
      destinyVector: 'Ascending',
      soulIndex: 'Aligned 82%',
    },
    summaryBullets: [
      'Strong Venus mount indicates natural charm and artistic abilities',
      'Apollo line suggests recognition and success in creative fields',
      'Jupiter influence brings leadership opportunities this year',
    ],
    tags: [
      { icon: 'heart-outline', text: 'Warmth & magnetism' },
      { icon: 'color-palette-outline', text: 'Creative recognition' },
      { icon: 'trophy-outline', text: 'Leadership moments' },
    ],
    lucky: {
      day: 'Friday',
      element: 'Water',
      color: 'Deep Blue',
    },
    mounts: {
      venus: 4.2,
      jupiter: 3.6,
      saturn: 3.4,
      apollo: 4.5,
      mercury: 3.9,
    },
    lines: {
      lifeline: {
        summary:
          'Your lifeline shows strong vitality and resilience. The deep, clear curve indicates excellent health and longevity.',
        detail:
          'Length and depth suggest natural healing abilities and steady energy. Branches indicate periods of growth and renewal.',
      },
      headline: {
        summary:
          'A well-balanced mind with strong analytical abilities. Your headline reveals excellent decision-making skills.',
        detail:
          'Straight path signals logic; gentle curves add creative intuition. You blend reason with imagination effectively.',
      },
      heartline: {
        summary:
          'Deep emotional connections and strong capacity for love. Your heartline indicates loyalty and passionate relationships.',
        detail:
          'Upward curve shows optimism in love. Fine lines indicate empathy and meaningful bonds.',
      },
      fate: {
        summary:
          'Strong career potential with natural leadership abilities. Success through determination and hard work.',
        detail:
          'Clear vertical line points to recognition. Multiple success periods across your career arc.',
      },
    },
  };

  filters = [
    { name: 'Love',   icon: 'heart',     color: '#EC4899' },
    { name: 'Career', icon: 'briefcase', color: '#F59E0B' },
    { name: 'Wealth', icon: 'cash',      color: '#10B981' },
    { name: 'Health', icon: 'fitness',   color: '#EF4444' },
    { name: 'Future', icon: 'star',      color: '#A855F7' },
  ];

  constructor(private el: ElementRef<HTMLElement>) {}

  /** ===========================
   *  LIFECYCLE
   *  =========================== */

  ngOnInit(): void {
    // restore previous scan if saved
    const lastScanRaw = localStorage.getItem('palm-last-scan');
    if (lastScanRaw) {
      try {
        const parsed = JSON.parse(lastScanRaw);
        if (parsed?.img) {
          this.previewSrc = parsed.img;
          this.activeHand = parsed.hand ?? this.activeHand;
        }
      } catch {
        // ignore
      }
    }

    // init chart based on mock data
    this.recalcMountChart();

    // parallax (mobile tilt)
    if (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window) {
      window.addEventListener(
        'deviceorientation',
        this.onDeviceTilt as any,
        { passive: true }
      );
    }
  }

  ngOnDestroy(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener(
        'deviceorientation',
        this.onDeviceTilt as any
      );
    }

    // cleanup progress interval
    if (this.progressTimer) {
      clearInterval(this.progressTimer);
      this.progressTimer = null;
    }
  }

  /** ===========================
   *  PARALLAX
   *  =========================== */

  @HostListener('document:mousemove', ['$event'])
  onMouseMove(e: MouseEvent) {
    const img = this.el.nativeElement.querySelector(
      '.constellation-parallax'
    ) as HTMLElement | null;
    if (!img) return;

    const cx = window.innerWidth / 2;
    const dx = (e.clientX - cx) / cx;
    const y = 20 + (e.clientY / window.innerHeight) * 4;

    img.style.transform =
      `translateX(calc(-50% + ${dx * 20}px)) translateY(${(y - 20) * 0.8}px)`;
  }

  private onDeviceTilt = (e: DeviceOrientationEvent) => {
    const img = this.el.nativeElement.querySelector(
      '.constellation-parallax'
    ) as HTMLElement | null;
    if (!img) return;

    const gamma = e.gamma ?? 0;
    img.style.transform = `translateX(calc(-50% + ${gamma * 0.8}px))`;
  };

  /** ===========================
   *  UI ACTIONS
   *  =========================== */

  toggleHand(hand: Hand) {
    this.activeHand = hand;
  }

  selectFilter(filterName: string) {
    this.activeFilter = filterName;
  }

  // image from gallery
  onFileChosen(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      this.previewSrc = reader.result as string;
      this.saveScanLocal();

      // start scan automatically after upload
      setTimeout(() => this.startReading(), 150);
    };
    reader.readAsDataURL(file);
  }

  // direct camera
  openCamera() {
    const cameraInput = document.createElement('input');
    cameraInput.type = 'file';
    cameraInput.accept = 'image/*';
    (cameraInput as any).capture = 'environment';
    cameraInput.onchange = (e: any) => this.onFileChosen(e);
    cameraInput.click();
  }

  /** ===========================
   *  SCAN FLOW + PROGRESS BAR
   *  =========================== */

  async startReading() {
    if (!this.previewSrc) {
      console.warn('Starting scan without an image – demo mode.');
    }

    // reset + show processing HUD
    this.scanProgress = 0;
    this.isProcessing = true;
    this.showResults = false;

    // smooth fake progress to ~90%
    if (this.progressTimer) {
      clearInterval(this.progressTimer);
    }
    this.progressTimer = setInterval(() => {
      if (this.scanProgress < 90) {
        this.scanProgress += 2;
      }
    }, 120);

    // simulate inference / API call
    setTimeout(async () => {
      let result: PalmReadingData;

      if (this.useLiveAPI) {
        result = await this.sendToApi();
      } else {
        result = this.readingData;
      }

      // lock in final
      this.readingData = result;
      this.scanProgress = 100;

      // recompute chart data after we got results
      this.recalcMountChart();

      // stop timer
      if (this.progressTimer) {
        clearInterval(this.progressTimer);
        this.progressTimer = null;
      }

      // show final
      this.isProcessing = false;
      this.showResults = true;

      // scroll to first card
      setTimeout(() => {
        document
          .getElementById('lifeline-card')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 0);
    }, 1200);
  }

  private async sendToApi(): Promise<PalmReadingData> {
    // this is where you'll call your backend later
    try {
      const body = {
        hand: this.activeHand,
        focus: this.activeFilter,
        imageDataUrl: this.previewSrc,
      };

      const res = await fetch('/api/palm/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        console.error('Palm API error', res.status, await res.text());
        return this.readingData;
      }

      const data = await res.json();
      return data as PalmReadingData;
    } catch (err) {
      console.error('Palm API failed:', err);
      return this.readingData;
    }
  }

  private saveScanLocal() {
    try {
      const snapshot = {
        ts: Date.now(),
        hand: this.activeHand,
        focus: this.activeFilter,
        img: this.previewSrc,
      };
      localStorage.setItem('palm-last-scan', JSON.stringify(snapshot));
    } catch {
      /* ignore */
    }
  }

  retakeReading() {
    // user wants to go back to capture view
    this.showResults = false;
    this.isProcessing = false;
    this.scanProgress = 0;

    // NOTE: we keep preview so they can just rescan.
    // If you want to force them to take a new one:
    // this.previewSrc = null;
  }

  saveReading() {
    const snapshot = {
      hand: this.activeHand,
      focus: this.activeFilter,
      ...this.readingData,
    };

    try {
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = url;
      a.download = 'palm-reading.json';
      a.click();

      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to save reading', err);
    }
  }

  openCredits() {
    alert('Credits shop coming soon ✨');
  }

  getIconName(name: string): string {
    const key = name.toLowerCase();
    switch (key) {
      case 'love':   return 'heart-outline';
      case 'career': return 'briefcase-outline';
      case 'wealth': return 'cash-outline';
      case 'health': return 'fitness-outline';
      case 'future': return 'star-outline';
      default:       return 'ellipse-outline';
    }
  }

  /** ===========================
   *  CHART CALC
   *  =========================== */

  private recalcMountChart() {
    const m = this.readingData.mounts;
    const total = m.venus + m.jupiter + m.saturn + m.apollo + m.mercury;
    if (total <= 0) return;

    // percentages rounded
    const venusPct   = (m.venus   / total) * 100;
    const jupiterPct = (m.jupiter / total) * 100;
    const saturnPct  = (m.saturn  / total) * 100;
    const apolloPct  = (m.apollo  / total) * 100;
    const mercuryPct = (m.mercury / total) * 100;

    this.mountPerc = {
      venus:   Math.round(venusPct),
      apollo:  Math.round(apolloPct),
      jupiter: Math.round(jupiterPct),
      mercury: Math.round(mercuryPct),
      saturn:  Math.round(saturnPct),
    };

    // dominant mount name for center label
    const entries: Array<[string, number]> = [
      ['Venus', m.venus],
      ['Jupiter', m.jupiter],
      ['Saturn', m.saturn],
      ['Apollo', m.apollo],
      ['Mercury', m.mercury],
    ];
    entries.sort((a,b) => b[1] - a[1]);
    this.dominantMountName = entries[0]?.[0] ?? '—';

    // conic-gradient string for donut
    // color map (must match legend-dot colors)
    const venusColor   = '#EC4899';
    const apolloColor  = '#FB923C';
    const jupiterColor = '#F59E0B';
    const mercuryColor = '#14B8A6';
    const saturnColor  = '#6366F1';

    // we accumulate stops
    let start = 0;
    const stopVenus   = start + venusPct;   const sVenus = `${venusColor} ${start}% ${stopVenus}%`; start = stopVenus;
    const stopApollo  = start + apolloPct;  const sApollo = `${apolloColor} ${start}% ${stopApollo}%`; start = stopApollo;
    const stopJupiter = start + jupiterPct; const sJup = `${jupiterColor} ${start}% ${stopJupiter}%`; start = stopJupiter;
    const stopMercury = start + mercuryPct; const sMerc = `${mercuryColor} ${start}% ${stopMercury}%`; start = stopMercury;
    const stopSaturn  = start + saturnPct;  const sSat  = `${saturnColor} ${start}% ${stopSaturn}%`; start = stopSaturn;

    this.mountGradient = `conic-gradient(${sVenus}, ${sApollo}, ${sJup}, ${sMerc}, ${sSat})`;
  }

  /** ===========================
   *  MODAL HANDLING
   *  =========================== */

  openLineModal(lineKey: 'lifeline' | 'headline' | 'heartline' | 'fate') {
    // map title
    const titles: Record<typeof lineKey, string> = {
      lifeline:  'Lifeline • Vitality Signature',
      headline:  'Headline • Mind & Clarity',
      heartline: 'Heartline • Love & Bonding',
      fate:      'Fate / Sun Line • Destiny Vector',
    };

    this.modalTitle   = titles[lineKey] ?? 'Line Insight';
    this.modalSummary = this.readingData.lines[lineKey].summary;
    this.modalDetail  = this.readingData.lines[lineKey].detail;

    this.lineModalOpen = true;
  }

  closeLineModal() {
    this.lineModalOpen = false;
  }

  /** ===========================
   *  CHAT HANDLING
   *  =========================== */

  askSohum() {
    const q = this.userQuestion?.trim();
    if (!q) return;

    // push user question
    this.chatMessages.push({
      role: 'user',
      text: q,
    });

    // super basic mock answer for now
    const aiReply = this.generateAiAnswer(q);
    this.chatMessages.push({
      role: 'ai',
      text: aiReply,
    });

    // clear box
    this.userQuestion = '';

    // scroll chat to bottom after a tick
    setTimeout(() => {
      const box = this.el.nativeElement.querySelector(
        '.chat-messages'
      ) as HTMLElement | null;
      if (box) {
        box.scrollTop = box.scrollHeight;
      }
    }, 0);
  }

  private generateAiAnswer(q: string): string {
    // simple heuristic using readingData so it feels personal
    if (/love|heart/i.test(q)) {
      return (
        'Your Heartline shows deep loyalty and intensity in love. ' +
        'You bond strongly and expect honesty back. ' +
        'Emotional flow is stable, so emotional security matters more than drama.'
      );
    }
    if (/career|work|job|success|fate/i.test(q)) {
      return (
        'Your Fate line and Apollo energy suggest recognition and leadership. ' +
        'You’re not just a worker — you’re meant to be seen. ' +
        'Lean into visibility; people are already reading you as capable.'
      );
    }
    if (/health|life\s?line|energy|stress/i.test(q)) {
      return (
        'Your Lifeline indicates high resilience and recovery pattern. ' +
        'Take breaks before burnout, not after. ' +
        'Your system recharges fast, but don’t abuse that ability.'
      );
    }
    return (
      'Here’s how I read it: your palm shows charisma (Venus), visibility (Apollo), ' +
      'and upward trajectory (Destiny Vector: ' + this.readingData.meta.destinyVector +
      '). This is a rare combo — use it with intention.'
    );
  }
onInsightFromChat(msg: string) {
  console.log('AI said:', msg);
  // optional: update UI, log, etc.
}

}
