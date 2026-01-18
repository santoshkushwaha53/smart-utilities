import {
  Component, Input, OnChanges, OnInit, SimpleChanges, ViewEncapsulation,
  inject, ElementRef, ViewChild, Renderer2, AfterViewInit, OnDestroy
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule, IonModal } from '@ionic/angular';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { take } from 'rxjs/operators';

// ⭐ NEW: use cached/remote image URLs
import { AssetCacheService } from '../services/asset-cache.service';

type PlanetKey =
  | 'Sun' | 'Moon' | 'Mercury' | 'Venus' | 'Mars'
  | 'Jupiter' | 'Saturn' | 'Uranus' | 'Neptune' | 'Pluto';

interface PlanetStatus {
  body: PlanetKey | string;
  sign: string;
  degree: number;
  retrograde: boolean;
  note?: string;
}
interface MovementItem {
  body: PlanetKey | string;
  delta_deg: number;
  sign_change: boolean;
  to_sign: string;
  retro_flip: boolean;
}

/** Matches what Home passes: { ok: boolean; payload_text: string } */
interface Envelope { ok: boolean; payload_text: string; }

interface PlanetVM {
  key: string;
  name: PlanetKey;
  score: number;
  dignity: 'exalted' | 'domicile' | 'neutral' | 'detriment' | 'fall';
  retrograde: boolean;
  visibility: string | null;
  speedZ: number;
  sign: string;
  degree: number;
  delta: number;
  orbitRadius: number;
  orbitAngle: number;
  leftPx: number;
  topPx: number;

  // ⭐ NEW: resolved image URLs (used by ring + modal)
  img?: string;
  modalImg?: string;
}

const DEFAULT_JSON_URL = '/assets/data/planet-data.json';

@Component({
  selector: 'app-planet-widgets',
  standalone: true,
  imports: [CommonModule, IonicModule, HttpClientModule],
  templateUrl: './planet-widgets.html',
  styleUrls: ['./planet-widgets.scss'],
  encapsulation: ViewEncapsulation.None
})
export class PlanetWidgetsComponent implements OnInit, OnChanges, AfterViewInit, OnDestroy {

  /** NEW: envelope pushed from Home (re-parsed on change) */
  @Input() envelope?: Envelope;

  /** (Optional) If you want to also pass period for debugging/logging. */
  @Input() period?: 'yesterday'| 'today'|'tomorrow'|'week'|'month'|'year';

  /** Keep the “full page vs embedded” toggle */
  @Input() asPage: boolean = false;

  @ViewChild('overlay', { static: false }) overlayRef?: ElementRef<HTMLDivElement>;
  @ViewChild('planetModal', { static: false }) planetModal?: IonModal;
  private overlayInBody = false;

  private http = inject(HttpClient);
  private scrollLockY = 0;

  planets: PlanetVM[] = [];
  active?: PlanetVM;
  showModal = false;
  loading = true;
  error?: string;

  readonly planetIcons: Record<string,string> = {
    sun:'☀️', moon:'🌙', mercury:'☿️', venus:'♀️', mars:'♂️',
    jupiter:'♃', saturn:'♄', uranus:'⛢', neptune:'♆', pluto:'♇'
  };
  readonly planetColors: Record<string,string> = {
    sun:'#fbbf24', moon:'#e5e7eb', mercury:'#a3a3a3', venus:'#f472b6',
    mars:'#ef4444', jupiter:'#f59e0b', saturn:'#8b5cf6', uranus:'#06b6d4',
    neptune:'#3b82f6', pluto:'#6b7280'
  };

  readonly impacts: Record<string,{description:string;effects:string[]}> = {
    /* … (unchanged) … */
    sun: { description: "The Sun represents your core identity, vitality, and life purpose. When strong, it brings confidence, leadership abilities, and a clear sense of direction.", effects: ["Enhanced self-confidence and charisma","Strong leadership qualities","Increased vitality and energy","Clear life purpose and direction","Recognition and success in career"] },
    moon:{ description: "The Moon governs emotions, intuition, and subconscious patterns. A strong Moon brings emotional stability and heightened intuitive abilities.", effects: ["Enhanced emotional intelligence","Strong intuitive abilities","Better relationships with family","Improved mental peace","Heightened creativity and imagination"] },
    mercury:{ description:"Mercury rules communication, intellect, and learning. When well-placed, it enhances analytical thinking and communication skills.", effects:["Sharp analytical thinking","Excellent communication skills","Quick learning abilities","Success in writing and speaking","Strong business acumen"] },
    venus:{ description:"Venus governs love, beauty, and harmony. A strong Venus brings artistic talents, harmonious relationships, and material comforts.", effects:["Harmonious relationships","Artistic and creative talents","Material prosperity","Enhanced beauty and charm","Success in arts and entertainment"] },
    mars:{ description:"Mars represents energy, courage, and action. When strong, it provides determination, physical strength, and the ability to overcome obstacles.", effects:["Increased physical energy and strength","Courage to face challenges","Strong determination and willpower","Leadership in competitive fields","Success through hard work"] },
    jupiter:{ description:"Jupiter is the planet of wisdom, expansion, and good fortune. A strong Jupiter brings knowledge, spiritual growth, and prosperity.", effects:["Wisdom and higher knowledge","Spiritual growth and understanding","Good fortune and luck","Success in education and teaching","Prosperity and abundance"] },
    saturn:{ description:"Saturn represents discipline, responsibility, and life lessons. When well-placed, it brings patience, perseverance, and long-term success.", effects:["Strong discipline and patience","Ability to handle responsibilities","Long-term success through hard work","Wisdom gained through experience","Respect and authority in society"] },
    uranus:{ description:"Uranus brings innovation, originality, and sudden changes. A strong Uranus enhances creativity and brings breakthrough moments.", effects:["Innovative thinking and originality","Sudden positive changes","Technological aptitude","Freedom from conventional thinking","Breakthrough discoveries"] },
    neptune:{ description:"Neptune governs spirituality, imagination, and psychic abilities. When strong, it enhances intuition and spiritual connection.", effects:["Enhanced psychic and intuitive abilities","Deep spiritual connection","Artistic and musical talents","Compassion and empathy","Connection to higher consciousness"] },
    pluto:{ description:"Pluto represents transformation, power, and regeneration. A strong Pluto brings the ability to transform and heal.", effects:["Powerful transformation abilities","Deep psychological insights","Healing and regenerative powers","Ability to overcome major challenges","Influence and personal magnetism"] }
  };

  // ⭐ inject AssetCacheService alongside Renderer2
  constructor(
    private renderer: Renderer2,
    private assets: AssetCacheService,
  ) {}

  /* ---------------- Lifecycle ---------------- */

  ngOnInit() {
    // If Home didn’t pass an envelope (e.g. direct nav), keep working with local JSON
    if (!this.envelope) {
      this.loadFromFile(DEFAULT_JSON_URL);
    } else {
      this.applyEnvelope(this.envelope);
    }
    window.addEventListener('keydown', this.onKeydown);
  }

  ngOnChanges(changes: SimpleChanges) {
    // CHANGED: Re-parse when envelope changes (Home period switch sets a new object)
    if (changes['envelope'] && this.envelope) {
      this.applyEnvelope(this.envelope);
    }
    // Optional: log when only period input changes
    if (changes['period'] && !changes['envelope'] && this.envelope) {
      // if Home only updates [period] but reuses same envelope object (rare),
      // force a refresh anyway:
      this.applyEnvelope(this.envelope);
    }
  }

  ngAfterViewInit() {
    this.ensureOverlayInBody();
  }

  ngOnDestroy() {
    window.removeEventListener('keydown', this.onKeydown);
    if (this.overlayRef?.nativeElement && this.overlayInBody) {
      try { document.body.removeChild(this.overlayRef.nativeElement); } catch {}
      this.overlayInBody = false;
    }
  }

  /* ---------------- Overlay plumbing (unchanged) ---------------- */

  private onKeydown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && this.showModal) this.closeModal();
  };

  private ensureOverlayInBody() {
    const el = this.overlayRef?.nativeElement;
    if (!el || this.overlayInBody) return;
    this.renderer.appendChild(document.body, el);
    this.overlayInBody = true;
  }

  /* ---------------- Public helpers used by template (unchanged) ---------------- */

  public animateAll(): void { /* … unchanged animation code … */ }

  rangeStart(p: PlanetVM): number {
    const windowSize = 24;
    const half = windowSize / 2;
    const lo = Math.max(0, p.score - half);
    return lo;
  }
  rangeWidth(p: PlanetVM): number {
    const windowSize = 24;
    const lo = this.rangeStart(p);
    return Math.min(100 - lo, windowSize);
  }

  /* ---------------- Data I/O ---------------- */

  /** Local fallback for standalone usage */
  async loadFromFile(url: string) {
    this.loading = true; this.error = undefined;
    try {
      const raw = await firstValueFrom(this.http.get<any>(url));
      const env: Envelope =
        (raw && 'payload_text' in raw)
          ? (raw as Envelope)
          : { ok: true, payload_text: JSON.stringify(raw) };
      this.applyEnvelope(env);
    } catch (e: any) {
      this.error = 'Failed to load planet data JSON';
      this.planets = [];
    } finally {
      this.loading = false;
    }
  }

  /** Apply incoming envelope (from Home) to build view-models */
  private applyEnvelope(env: Envelope | any) {
    try {
      const payload = this.parsePayload(env);
      const list = this.fromPayload(payload);
      this.planets = list;
      this.error = undefined;

      // ⭐ Fire-and-forget: resolve PNG URLs via AssetCacheService
      this.hydratePlanetImages(list);
    } catch (err: any) {
      this.error = 'Invalid JSON in planet data: ' + (err?.message || err);
      this.planets = [];
    } finally {
      this.loading = false;
    }
  }

  /** Accept raw object | {payload_text} | full envelope */
  private parsePayload(envOrPayload: any): any {
    const candidate = envOrPayload?.payload ?? envOrPayload?.payload_text ?? envOrPayload;
    if (typeof candidate === 'string') {
      try { return JSON.parse(candidate); }
      catch {
        const cleaned = candidate
          .replace(/^\uFEFF/, '')
          .replace(/[“”]/g, '"')
          .replace(/,\s*([}\]])/g, '$1');
        return JSON.parse(cleaned);
      }
    }
    return candidate;
  }

  private fromPayload(payload: any): PlanetVM[] {
    const statuses: PlanetStatus[] = payload?.planet_status ?? [];
    const moves: MovementItem[] = payload?.planet_movements?.since_yesterday ?? [];
    const mvMap = new Map<string, MovementItem>(moves.map(m => [m.body, m]));
    const main: PlanetKey[] = ['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto'];

    const rad = (deg:number) => deg * Math.PI / 180;

    return statuses
      .filter(p => main.includes(p.body as PlanetKey))
      .map((p, i) => {
        const orbitRadius = 80 + (i * 25);
        const orbitAngle = (i * 36) % 360;
        const delta = mvMap.get(p.body)?.delta_deg ?? 0;
        const score = this.scorePlanet(p.body, p.sign, p.retrograde, delta);
        const key = p.body.toLowerCase();

        const leftPx = orbitRadius + Math.cos(rad(orbitAngle)) * orbitRadius - 10;
        const topPx  = orbitRadius + Math.sin(rad(orbitAngle)) * orbitRadius - 10;

        return {
          key,
          name: p.body as PlanetKey,
          score,
          dignity: this.dignityTag(p.body, p.sign),
          retrograde: p.retrograde,
          visibility: null,
          speedZ: delta,
          sign: p.sign,
          degree: p.degree,
          delta,
          orbitRadius,
          orbitAngle,
          leftPx,
          topPx
        } as PlanetVM;
      })
      .sort((a,b)=>b.score-a.score);
  }

  // ⭐ NEW: resolve each planet’s PNG + hero PNG via AssetCacheService
  private async hydratePlanetImages(list: PlanetVM[]): Promise<void> {
    try {
      await Promise.all(
        list.map(async (p) => {
          const key = p.key.toLowerCase();
          const barRel  = `images/planets/${key}.png`;
          const heroRel = `images/planets-hero/${key}.png`;

          try {
            p.img = await this.assets.resolveUrl(barRel);
          } catch {
            p.img = undefined;
          }

          try {
            p.modalImg = await this.assets.resolveUrl(heroRel);
          } catch {
            p.modalImg = p.img;
          }
        })
      );
    } catch {
      // swallow – if cache fails, component still works with emojis
    }
  }

  /* ---------------- Astro helpers (unchanged) ---------------- */

  private opposite(sign: string): string {
    const ring = ['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
    const i = ring.indexOf(sign);
    return i === -1 ? '' : ring[(i + 6) % 12];
  }
  private domicile: Record<string, string[]> = {
    Sun:['Leo'], Moon:['Cancer'], Mercury:['Gemini','Virgo'], Venus:['Taurus','Libra'],
    Mars:['Aries','Scorpio'], Jupiter:['Sagittarius','Pisces'], Saturn:['Capricorn','Aquarius']
  };
  private exaltation: Record<string,string> = {
    Sun:'Aries', Moon:'Taurus', Mercury:'Virgo', Venus:'Pisces',
    Mars:'Capricorn', Jupiter:'Cancer', Saturn:'Libra'
  };
  private clamp(v:number, lo=0, hi=100){ return Math.max(lo, Math.min(hi, v)); }
  private dignityTag(body:string, sign:string): PlanetVM['dignity'] {
    const dom = this.domicile[body] || [];
    if (dom.includes(sign)) return 'domicile';
    const ex = this.exaltation[body];
    if (ex === sign) return 'exalted';
    if (dom.some(d => this.opposite(d) === sign)) return 'detriment';
    if (ex && this.opposite(ex) === sign) return 'fall';
    return 'neutral';
  }
  private scorePlanet(body:string, sign:string, retro:boolean, delta:number): number {
    let s = 50;
    const dom = this.domicile[body] || [];
    if (dom.includes(sign)) s += 20;
    else if (dom.some(d => this.opposite(d) === sign)) s -= 20;
    const ex = this.exaltation[body];
    if (ex === sign) s += 25;
    else if (ex && this.opposite(ex) === sign) s -= 25;
    const penalizable = !['Sun','Moon','Ascendant','Descendant','MC','IC','Mean Node','True Node','Lilith'].includes(body);
    if (retro && penalizable) s -= 15;
    if (body === 'Moon' && delta > 10) s += 5;
    if ((body === 'Mercury' || body === 'Venus') && delta > 1.2) s += 3;
    if (body === 'Mars' && delta > 0.6) s += 2;
    return this.clamp(Math.round(s));
  }

  /* ---------------- Template utilities (used by HTML) ---------------- */

  public colorFor(p?: PlanetVM): string {
    if (!p) return '#22c55e';
    return this.planetColors?.[p.key] ?? '#22c55e';
  }
  public iconFor(p?: PlanetVM): string {
    if (!p) return '🪐';
    return this.planetIcons?.[p.key] ?? '🪐';
  }
  impactFor(p: PlanetVM): { description: string; effects: string[] } {
    if (!p) return { description: '', effects: [] };
    const v = this.impacts[p.key];
    return v ?? { description: '', effects: [] };
  }

  /* ---------------- Modal controls (unchanged) ---------------- */

  openPlanetModal(key: string) {
    this.active = this.planets.find(x => x.key === key);
    if (!this.active) return;
    this.showModal = true;
    requestAnimationFrame(() => this.planetModal?.present());
  }
  closeModal() {
    this.showModal = false;
    this.planetModal?.dismiss();
  }
  onModalWillDismiss() { this.showModal = false; }
}
