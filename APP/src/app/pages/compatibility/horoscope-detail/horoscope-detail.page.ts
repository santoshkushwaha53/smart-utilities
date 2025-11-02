import { Component, computed, signal, inject, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule, ToastController, Platform } from '@ionic/angular';
import { RouterLink } from '@angular/router';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { BackgroundEffectsComponent } from 'src/shared/background-effects/background-effects.component';
import html2pdf from 'html2pdf.js';
import { ChatWidgetComponent } from '../../../chat-widget/chat-widget.component';
// Service (keep narrow to avoid name collisions)
import { SynastryService, BirthDetails } from '../../../services/synastry.service';

/* ============================================================
   Types that the template and computed VMs depend on
   ============================================================ */

interface BreakdownVM {
  key: AspectKey;
  title: string;
  emoji: string;
  score: number;
  lines: {
    highlights: string[];
    watchouts: string[];
    actions: string[];
  };
}

type Sign =
  | '♈' | '♉' | '♊' | '♋' | '♌' | '♍'
  | '♎' | '♏' | '♐' | '♑' | '♒' | '♓';

type DetailType =
  'overlap'
  | 'aspect'
  | 'element'
  | 'modality'
  | 'content'
  | 'transit'
  | 'breakdown';

interface ContentCard {
  id: string;
  type: 'insight'|'ritual'|'playlist'|'quote'|'faq'|'transit';
  title: string;
  summary: string;
  icon?: string;
  color?: string;
  meta?: Record<string, any>;
}

type AspectKey = 'love'|'communication'|'trust'|'passion'|'values';
type Elements = { fire:number; air:number; water:number; earth:number; };
type Aspects  = Record<AspectKey, number>;

type HeatType = 'conjunction'|'sextile'|'square'|'trine'|'opposition'|'none';
type HeatCell = { type:HeatType; orb:number; note:string };

type PlanetKey = 'Sun'|'Moon'|'Mercury'|'Venus'|'Mars';
interface PlanetPairVM {
  key: PlanetKey;
  title: string;
  heading: string;
  iconL: string;
  iconR: string;
  summary: string;
  disabled?: boolean;
  details: {
    intro: string;
    strengths: string[];
    challenges: string[];
    navigate: string[];
  };
}

interface CosmicData {
  aspectHeatmap: { rows: string[]; cols: string[]; cells: HeatCell[][]; };
  houses: { selected: number[]; notes: Record<number, string>; };
  transits: { date: string|Date; label: string; severity: number; note?: string }[];
  ai: { strengths: string[]; frictions: string[]; glow: string[]; };
}

type SunPairRecord = {
  aspects: Aspects;
  desc?: string;
  elements?: Elements;
  traits?: Array<{label:string; you:number; partner:number}>;
};

type ArchKey = 'archetype' | 'conflict';
interface ArchTileVM {
  key: ArchKey;
  title: string;
  heading: string;
  iconL: string;
  iconR: string;
  joiner: string;
  details: {
    intro: string;
    strengths: string[];
    watchouts: string[];
    tryThis: string[];
  };
}

type LoveKey = 'shared' | 'yours' | 'partner';
interface LoveTileVM {
  key: LoveKey;
  title: string;
  iconL: string;
  iconR: string;
  joiner: string;
  summary: string;
  details: {
    intro: string;
    strengths: string[];
    watchouts: string[];
    tryThis: string[];
  };
}

interface BreakdownDetail {
  key: AspectKey;
  title: string;
  emoji: string;
  score: number;
  lines: {
    highlights: string[];
    watchouts: string[];
    actions: string[];
  };
}

/* ============================================================
   Component
   ============================================================ */

@Component({
  selector: 'app-horoscope-detail',
  standalone: true,
  imports: [CommonModule, IonicModule, RouterLink, HttpClientModule, BackgroundEffectsComponent,ChatWidgetComponent],
  templateUrl: './horoscope-detail.page.html',
  styleUrls: ['./horoscope-detail.page.scss'],
})
export class HoroscopeDetailPage {
  /* ------------------ DI & optional birth details ------------------ */
  private http = inject(HttpClient);
  private syn  = inject(SynastryService);
  constructor(private toast: ToastController, private platform: Platform) {}

  yourBirth    = signal<BirthDetails | null>(null);
  partnerBirth = signal<BirthDetails | null>(null);

  /* --------------------------- Dictionaries -------------------------- */
  readonly signs: Sign[] = ['♈','♉','♊','♋','♌','♍','♎','♏','♐','♑','♒','♓'];
  readonly names: Record<Sign,string> = {
    '♈':'Aries','♉':'Taurus','♊':'Gemini','♋':'Cancer','♌':'Leo','♍':'Virgo',
    '♎':'Libra','♏':'Scorpio','♐':'Sagittarius','♑':'Capricorn','♒':'Aquarius','♓':'Pisces'
  };
  private readonly slug: Record<Sign,string> = {
    '♈':'aries','♉':'taurus','♊':'gemini','♋':'cancer','♌':'leo','♍':'virgo',
    '♎':'libra','♏':'scorpio','♐':'sagittarius','♑':'capricorn','♒':'aquarius','♓':'pisces'
  };
  signImg = (s: Sign) => `assets/zodiac/sign/${this.slug[s]}.png`;

   readonly aspectColor: Record<AspectKey,string> = {
    love:'#f472b6',
    communication:'#60a5fa',
    trust:'#34d399',
    passion:'#f59e0b',
    values:'#a78bfa'
  };
   readonly aspectEmoji: Record<AspectKey,string> = {
    love:'❤️',
    communication:'💬',
    trust:'🛡️',
    passion:'🔥',
    values:'⚖️'
  };

  elementEmojiMap: Record<keyof Elements, string> = { fire:'🔥', air:'🌬️', water:'💧', earth:'🌱' };
  elementEmoji(k: keyof Elements){ return this.elementEmojiMap[k]; }
  elIcon = (k: keyof Elements) => `assets/images/elements/${k}.png`;

  readonly elementOf: Record<Sign, keyof Elements> = {
    '♈':'fire','♉':'earth','♊':'air','♋':'water','♌':'fire','♍':'earth',
    '♎':'air','♏':'water','♐':'fire','♑':'earth','♒':'air','♓':'water',
  };
  readonly modalityOf: Record<Sign, 'cardinal'|'fixed'|'mutable'> = {
    '♈':'cardinal','♉':'fixed','♊':'mutable','♋':'cardinal','♌':'fixed','♍':'mutable',
    '♎':'cardinal','♏':'fixed','♐':'mutable','♑':'cardinal','♒':'fixed','♓':'mutable',
  };

  /* ------------------------------ State ------------------------------ */
  yourSign  = signal<Sign>('♌');
  partner   = signal<{symbol: Sign; name: string} | null>(null);

  chooserOpen     = signal(true);
  resultsVisible  = signal(false);
  loading         = signal(false);

  @ViewChild('sliderRef', { read: ElementRef }) sliderRef?: ElementRef<HTMLElement>;

  score = signal(0);
  desc  = signal('Pick a partner sign to see your detailed cosmic report.');

  aspects  = signal<Aspects>({ love:0, communication:0, trust:0, passion:0, values:0 });
  aspectList = [
    { key:'love' as AspectKey,          label:'Love' },
    { key:'communication' as AspectKey, label:'Communication' },
    { key:'trust' as AspectKey,         label:'Trust' },
    { key:'passion' as AspectKey,       label:'Passion' },
    { key:'values' as AspectKey,        label:'Values' },
  ];
  aspectLabel = (k:AspectKey) => this.aspectList.find(a=>a.key===k)?.label || k;

  elements = signal<Elements>({ fire:25, air:25, water:25, earth:25 });

  traits = signal<Array<{label:string; you:number; partner:number}>>([
    { label:'Leadership',      you:0, partner:0 },
    { label:'Creativity',      you:0, partner:0 },
    { label:'Independence',    you:0, partner:0 },
    { label:'Emotional Depth', you:0, partner:0 },
  ]);
  overlaps = signal<Array<{label:string; overlap:number; you:number; partner:number}>>([]);

  showVSHeader  = computed(() => this.resultsVisible());
  partnerSymbol = computed<Sign|''>(() => this.partner()?.symbol ?? '');

  /* ------------------------------ Radar ------------------------------ */
  radarKeys: AspectKey[] = ['love','communication','trust','passion','values'];
  radarHover = signal<AspectKey | null>(null);
  radarVal = (k:AspectKey) => this.aspects()[k] || 0;
  private polar(center:number, radius:number, angleDeg:number){
    const a = (angleDeg-90) * Math.PI/180;
    return { x: center + radius * Math.cos(a), y: center + radius * Math.sin(a) };
  }
  axisX(i:number, r:number=110){ return this.polar(120, r, (360/this.radarKeys.length)*i).x; }
  axisY(i:number, r:number=110){ return this.polar(120, r, (360/this.radarKeys.length)*i).y; }
  radarPointX(i:number, pct:number){ return this.polar(120, 1.1*pct, (360/this.radarKeys.length)*i).x; }
  radarPointY(i:number, pct:number){ return this.polar(120, 1.1*pct, (360/this.radarKeys.length)*i).y; }
  radarPolygonPoints(){
    return this.radarKeys.map((k,i)=>`${this.radarPointX(i,this.radarVal(k))},${this.radarPointY(i,this.radarVal(k))}`).join(' ');
  }
  setRadarHover(k:AspectKey|null){ this.radarHover.set(k); }

  /* ------------------------ Element/Modality grid --------------------- */
  elementKeys: Array<keyof Elements> = ['fire','air','water','earth'];
  modalityKeys: Array<'cardinal'|'fixed'|'mutable'> = ['cardinal','fixed','mutable'];

  emScore(e:keyof Elements, m:'cardinal'|'fixed'|'mutable'){
    const base = this.elements()[e];
    const bump = {cardinal:6, fixed:4, mutable:2}[m];
    return Math.min(100, Math.max(0, Math.round(base*0.6 + bump)));
  }
  emNote(e:keyof Elements, m:'cardinal'|'fixed'|'mutable'){
    const labels = {fire:'drive', air:'ideas', water:'feel', earth:'build'};
    return `${e.toUpperCase()} in ${m} — strong ${labels[e]} energy`;
  }
  emElementPct(e:keyof Elements){ return this.elements()[e] || 0; }

  modality = signal<{cardinal:number; fixed:number; mutable:number}>({cardinal:34,fixed:33,mutable:33});
  emModalityPct(m:'cardinal'|'fixed'|'mutable'){ return this.modality()[m]; }

  private computeModalityFromSuns(){
    if (!this.partner()) return;
    const base = { cardinal: 1, fixed: 1, mutable: 1 };
    const add = (k:'cardinal'|'fixed'|'mutable', w:number)=> base[k]+=w;
    add(this.modalityOf[this.yourSign()], 4);
    add(this.modalityOf[this.partner()!.symbol], 4);
    const t = base.cardinal + base.fixed + base.mutable;
    this.modality.set({
      cardinal: Math.round(100*base.cardinal/t),
      fixed:    Math.round(100*base.fixed/t),
      mutable:  Math.round(100*base.mutable/t),
    });
  }
  private computeModalityFromChart(
    planetsA: Record<string,{sign:Sign}>,
    planetsB: Record<string,{sign:Sign}>
  ){
    const w: Record<string, number> = {
      Sun:3, Moon:3, Asc:2, Venus:2, Mars:2, Mercury:1.5,
      Jupiter:1, Saturn:1, Uranus:0.5, Neptune:0.5, Pluto:0.5,
    };
    const accum = { cardinal: 1, fixed: 1, mutable: 1 };
    const bump = (sign:Sign, weight:number)=>{
      const m = this.modalityOf[sign]; accum[m] += weight;
    };
    const pushAll = (p:Record<string,{sign:Sign}>)=>{
      Object.keys(p).forEach(k => bump(p[k].sign, w[k] ?? 0.5));
    };
    pushAll(planetsA); pushAll(planetsB);
    const t = accum.cardinal + accum.fixed + accum.mutable;
    this.modality.set({
      cardinal: Math.round(100*accum.cardinal/t),
      fixed:    Math.round(100*accum.fixed/t),
      mutable:  Math.round(100*accum.mutable/t),
    });
  }

  /* ---------------- Heatmap / Houses / Transits helpers ---------------- */
  private readonly heatPlanets = ['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto'];

  private buildEmptyHeatmap(){
    const rows = this.heatPlanets.slice(); const cols = this.heatPlanets.slice();
    const cells = rows.map(() => cols.map(() => ({ type: 'none' as HeatType, orb: 0, note: '' })));
    return { rows, cols, cells };
  }
  private hydrateHeatmap(aspects: Array<{a:string; b:string; type:HeatType; orb:number; note?:string}>){
    const hm = this.buildEmptyHeatmap();
    const idx = (name:string)=> Math.max(0, this.heatPlanets.indexOf(name));
    aspects.forEach(x => {
      const i = idx(x.a), j = idx(x.b);
      if (i>-1 && j>-1) hm.cells[i][j] = { type: x.type, orb: x.orb, note: x.note || `${x.a} ${x.type} ${x.b}` };
    });
    return hm;
  }

  private readonly houseMeaning: Record<number,string> = {
    1:'Identity & first impressions', 2:'Values & possessions', 3:'Communication & siblings',
    4:'Home & roots', 5:'Romance & creativity', 6:'Habits & health',
    7:'Partnership & contracts', 8:'Intimacy & shared resources', 9:'Beliefs & travel',
    10:'Career & reputation', 11:'Friendship & groups', 12:'Inner world & closure'
  };
  private hydrateHouses(over?: Array<{house:number; planets:string[]; note?:string}>){
    const notes = { ...this.houseMeaning };
    const selected: number[] = [];
    (over || []).forEach(h => {
      selected.push(h.house);
      const plist = h.planets.join(', ');
      const add = h.note ? ` — ${h.note}` : '';
      notes[h.house] = `Partner’s ${plist} in your ${h.house}ᵗʰ house${add}`;
    });
    selected.sort((a,b)=>a-b);
    return { selected, notes };
  }
  private hydrateTransits(t?: Array<{date:string; label:string; severity:number; note?:string}>){
    return (t || []).map(x => ({
      date: x.date, label: x.label,
      severity: Math.max(0, Math.min(100, Math.round(x.severity))), note: x.note
    }));
  }

  /* -------------------- Cosmic scaffold (UI placeholder) ------------------- */
  cosmic = signal<CosmicData>(this.buildCosmicData());
  private buildCosmicData(): CosmicData {
    const rows = this.heatPlanets.slice();
    const cols = rows.slice();
    const pick:HeatType[] = ['conjunction','sextile','square','trine','opposition','none'];
    const cells: HeatCell[][] = rows.map((_,i)=> cols.map((__,j)=>{
      const t = pick[(i+j) % pick.length];
      const orb = 40 + ((i*37 + j*19) % 60);
      const note = `${rows[i]} ${t} ${cols[j]}`;
      return { type:t, orb, note };
    }));
    const housesNotes: Record<number,string> = { ...this.houseMeaning };
    const today = new Date();
    const transits = Array.from({length:7}, (_,k) => {
      const d = new Date(today); d.setDate(d.getDate()+k);
      const lab = ['Mercury sextile Moon','Mars trine Sun','Venus square Mars','Sun conjunct Mercury','Moon trine Jupiter','Mars sextile Venus','Saturn square Sun'][k%7];
      return { date: d.toISOString(), label: lab, severity: 35 + (k*9)%65, note: 'Stay present and speak clearly.' };
    });
    return { aspectHeatmap: { rows, cols, cells }, houses: { selected: [], notes: housesNotes }, transits,
      ai: {
        strengths: [
          'Natural leadership balance creates dynamic partnership energy',
          'Shared creativity and passion for self-expression amplifies joy',
          'Complementary fire and air elements fuel each other’s growth'
        ],
        frictions: [
          'Different styles of emotional expression require patience',
          'Both need recognition — balance consciously',
          'Keep commitments simple during busy weeks'
        ],
        glow: [
          'Weekly appreciation ritual builds warmth',
          'Plan small creative collabs',
          'Celebrate individual wins'
        ]
      }
    };
  }

  /* ------------------------ Houses UI helpers ------------------------- */
  isHouseSelected(n:number){ return this.cosmic().houses.selected.includes(n); }
  selectHouse(h: number) {
    const sel = this.cosmic().houses.selected;
    const idx = sel.indexOf(h);
    if (idx >= 0) sel.splice(idx, 1); else sel.push(h);
    this.recomputeActivePlanets();
  }
  houseX(i:number){ return this.polar(110, 100, (i/12)*360).x - 17; }
  houseY(i:number){ return this.polar(110, 100, (i/12)*360).y - 17; }

  /* ----------------------- Heatmap bg gradients ----------------------- */
  aspectBg(c:HeatCell){
    const m: Record<HeatType,string> = {
      conjunction:'linear-gradient(135deg,#f6c76e,#f59e0b)',
      sextile:    'linear-gradient(135deg,#22d3ee,#60a5fa)',
      square:     'linear-gradient(135deg,#ef4444,#f97316)',
      trine:      'linear-gradient(135deg,#34d399,#10b981)',
      opposition: 'linear-gradient(135deg,#ec4899,#a78bfa)',
      none:       'linear-gradient(135deg,#a1a1aa,#52525b)',
    };
    return m[c.type];
  }

  /* ----------------------------- Modal -------------------------------- */
  showModal   = signal(false);
  detailType  = signal<DetailType>('aspect');
  detailTitle = signal('');

  detailAspectKey = signal<AspectKey>('love');
  detailElementKey = signal<keyof Elements>('fire');
  detailOverlap = signal<{label:string; overlap:number; you:number; partner:number} | null>(null);

  @ViewChild('sliderRef', { read: ElementRef }) cbModalRef?: ElementRef<HTMLElement>;
  slideIndex = signal(0);

  get modalSlides(): number[] {
    const t = this.detailType();
    if (t === 'aspect') return [0,1,2];
    if (t === 'element') return [0,1,2];
    if (t === 'overlap') return [0,1];
    if (t === 'modality') return [0,1,2];
    return [0];
  }
  private refreshHero(){
    const t = this.detailType();
    if (t === 'aspect'){
      const k = this.detailAspectKey();
      this.detailTitle.set(this.aspectLabel(k));
    } else if (t === 'element'){
      const k = this.detailElementKey();
      this.detailTitle.set(`${k[0].toUpperCase()+k.slice(1)} Element`);
    } else if (t === 'overlap' && this.detailOverlap()){
      const r = this.detailOverlap()!;
      this.detailTitle.set(`${r.label} • Common Ground`);
    } else if (t === 'modality'){
      this.detailTitle.set('Modality');
    }
  }
  onSlideScroll(ev: Event){
    const el = ev.target as HTMLElement;
    const w = el?.clientWidth || 1;
    const idx = Math.round((el?.scrollLeft || 0) / w);
    if (this.slideIndex() !== idx){
      this.slideIndex.set(idx);
      this.refreshHero();
    }
  }
  goToSlide(index: number){
    const el = this.sliderRef?.nativeElement;
    if (!el) return;
    const w = el.clientWidth || 0;
    el.scrollTo({ left: index * w, behavior: 'smooth' });
    this.slideIndex.set(index);
    this.refreshHero();
  }
  private scrollToIdx(idx:number){
    const el = this.sliderRef?.nativeElement;
    if (!el) return;
    const w = el.clientWidth || 0;
    el.scrollTo({ left: Math.max(0, idx) * w, behavior: 'auto' });
    this.slideIndex.set(Math.max(0, idx));
    this.refreshHero();
  }
  heroEmoji(){
    if (this.detailType()==='aspect')   return this.aspectEmoji[this.detailAspectKey()];
    if (this.detailType()==='element')  return this.elementEmoji(this.detailElementKey());
    if (this.detailType()==='modality') return '✨';
    return '✨';
  }

  openAspectDetail(key: AspectKey, _label?: string) {
    (document.activeElement as HTMLElement | null)?.blur();
    this.detailType.set('aspect');
    this.detailAspectKey.set(key);
    requestAnimationFrame(() => {
      this.showModal.set(true);
      setTimeout(() => this.scrollToIdx(0), 30);
    });
  }

  clickPie(){
    this.detailType.set('element');
    this.detailElementKey.set('fire');
    this.showModal.set(true);
    setTimeout(()=>{ this.scrollToIdx(0); }, 30);
  }
  clickElement(k:keyof Elements){
    this.detailType.set('element');
    this.detailElementKey.set(k);
    this.showModal.set(true);
    setTimeout(()=>{ this.scrollToIdx(0); }, 30);
  }
  openModality(){
    this.detailType.set('modality');
    this.showModal.set(true);
    setTimeout(()=>{ this.scrollToIdx(0); }, 30);
  }
  clickOverlap(row:{label:string; overlap:number; you:number; partner:number}){
    this.detailType.set('overlap');
    this.detailOverlap.set(row);
    this.showModal.set(true);
    setTimeout(()=>{ this.scrollToIdx(0); }, 30);
  }
  closeModal(){ this.showModal.set(false); }
  onModalWillDismiss(){ this.showModal.set(false); }

  /* ---------------------- Data loading (Sun pair) ---------------------- */
  private async loadSunPairCompat(y: Sign, p: Sign): Promise<SunPairRecord | null> {
    try {
      const apiAny: any = this.syn as any;
      if (typeof apiAny?.getSunPair === 'function') {
        const r = await apiAny.getSunPair(y, p);
        if (r?.aspects) return r as SunPairRecord;
      }
    } catch { /* ignore and fall through */ }

    try {
      const db = await this.http
        .get<Record<string, SunPairRecord>>('assets/data/sun-compat.json')
        .toPromise();
      if (db) {
        const key = [this.slug[y], this.slug[p]].sort().join('-');
        if (db[key]) return db[key];
      }
    } catch { /* ignore */ }

    return null;
  }
  private computePairFallback(y: Sign, p: Sign): SunPairRecord {
    const idxYou = this.signs.indexOf(y);
    const idxP   = this.signs.indexOf(p);
    const clamp  = (n:number) => Math.max(0, Math.min(100, Math.round(n)));
    const base   = 70 + ((12 + idxYou - idxP) % 12) * 2;
    const aspects: Aspects = {
      love:          clamp(base - 3),
      communication: clamp(base - 8 + ((idxYou+idxP)%6)),
      trust:         clamp(base - 10 + ((idxYou*3+idxP)%10)),
      passion:       clamp(base + 4 - (idxP%6)),
      values:        clamp(base - 5 + (idxYou%7)),
    };
    return { aspects };
  }

  /* ----------------- Synastry enrichment (if available) ---------------- */
  private async loadSynastryIfAvailable(){
    const A = this.yourBirth(); const B = this.partnerBirth();
    if (!A || !B) return;

    let syn: any | null = null;
    try { syn = await this.syn.getSynastry(A, B); } catch { syn = null; }

    if (!syn) {
      try { syn = await this.http.get('assets/Data/synastry-fallback.json').toPromise(); }
      catch { syn = null; }
    }
    if (!syn) return;

    if (syn.planetsA && syn.planetsB) this.computeModalityFromChart(syn.planetsA, syn.planetsB);
    const heatmap  = this.hydrateHeatmap(syn.aspects || []);
    const houses   = this.hydrateHouses(syn.housesOverlay || []);
    const transits = this.hydrateTransits(syn.transits || []);
    this.cosmic.update(c => ({ ...c, aspectHeatmap: heatmap, houses, transits }));
  }

  /* --------------------------- CTA: Analyze ---------------------------- */
  async startAnalysis(){
    if (!this.partner() || this.partner()!.symbol === this.yourSign()) return;
    this.loading.set(true);

    // Optional visual copy scaffold (kept; API enrichment will overwrite heatmap/houses/transits)
    try {
      const data = await this.http.get<CosmicData>('assets/data/sample-compat.json').toPromise();
      if (data) this.cosmic.set(data);
    } catch {}

    const you  = this.yourSign();
    const them = this.partner()!.symbol;

    let pair = await this.loadSunPairCompat(you, them);
    if (!pair) pair = this.computePairFallback(you, them);

    // aspects + headline
    this.aspects.set(pair.aspects);
    const avg = Math.round(
      (pair.aspects.love + pair.aspects.communication + pair.aspects.trust + pair.aspects.passion + pair.aspects.values) / 5
    );
    this.score.set(avg);
    this.desc.set(pair.desc || this.headline(avg));

    // elements
    if (pair.elements) {
      this.elements.set(pair.elements);
    } else {
      const el: Elements = { fire:10, air:10, water:10, earth:10 };
      el[this.elementOf[you]]  += 35;
      el[this.elementOf[them]] += 35;
      const t = el.fire + el.air + el.water + el.earth;
      (['fire','air','water','earth'] as (keyof Elements)[])
        .forEach(k => el[k] = Math.round(el[k] * 100 / t));
      this.elements.set(el);
    }

    // traits/overlaps
    if (pair.traits?.length) {
      this.traits.set(pair.traits);
      this.overlaps.set(pair.traits.map(r => ({ label:r.label, overlap: Math.min(r.you, r.partner), you:r.you, partner:r.partner })));
    } else {
      const idxYou = this.signs.indexOf(you);
      const idxP   = this.signs.indexOf(them);
      const clamp  = (n:number)=> Math.max(0, Math.min(100, Math.round(n)));
      const raw = [
        { label:'Leadership',      you: clamp(60 + (idxYou%7)*5), partner: clamp(55 + (idxP%7)*5) },
        { label:'Creativity',      you: clamp(55 + (idxYou%5)*7), partner: clamp(60 + (idxP%5)*7) },
        { label:'Independence',    you: clamp(50 + (idxYou%8)*5), partner: clamp(50 + (idxP%8)*5) },
        { label:'Emotional Depth', you: clamp(50 + ((12-idxYou)%8)*5), partner: clamp(50 + ((12-idxP)%8)*5) },
      ];
      this.traits.set(raw);
      this.overlaps.set(raw.map(r => ({ label:r.label, overlap: Math.min(r.you, r.partner), you:r.you, partner:r.partner })));
    }

    // reveal
    this.chooserOpen.set(false);
    this.resultsVisible.set(true);

    // baseline modality, then enrich if birth details present
    this.computeModalityFromSuns();
    await this.loadSynastryIfAvailable();

    this.loading.set(false);
  }

  /* ---------------------- Copy helpers (template) ---------------------- */
  aspectSubs(k:AspectKey){
    const base = this.aspects()[k];
    const clamp = (n:number)=>Math.max(0,Math.min(100,Math.round(n)));
    return [
      { name: 'Baseline',  value: clamp(base) },
      { name: 'Momentum',  value: clamp(base - 6 + (base%11)) },
      { name: 'Stability', value: clamp(base - 10 + (base%7)) },
    ];
  }
  private headline(n:number){
    if (n>=90) return 'Soul-level synergy — epic connection!';
    if (n>=80) return 'Wit + warmth — social magic together.';
    if (n>=70) return 'Plenty of spark — nurture the rhythm.';
    return 'Different tempos — patience grows harmony.';
  }

  pieBg(): string {
    const e = this.elements();
    const a1 = e.fire  * 3.6;
    const a2 = a1 + e.air   * 3.6;
    const a3 = a2 + e.water * 3.6;
    const a4 = 360;

    const cFire  = '#ff6b6b';
    const cAir   = '#56c4ff';
    const cWater = '#58a6ff';
    const cEarth = '#5bd18a';

    return `conic-gradient(
      ${cFire}  0deg ${a1}deg,
      ${cAir}   ${a1}deg ${a2}deg,
      ${cWater} ${a2}deg ${a3}deg,
      ${cEarth} ${a3}deg ${a4}deg
    )`;
  }

  aspectVal(key: any): number { return this.aspects()[(key as AspectKey)] ?? 0; }
  elementVal(key: any): number { return this.elements()[(key as keyof Elements)] ?? 0; }
  aspectSubsSafe(key: any){ return this.aspectSubs(key as AspectKey); }
  elementEmojiSafe(key: any){ return this.elementEmoji(key as keyof Elements); }
  detailValue(): number {
    if (this.detailType()==='aspect')   return this.aspects()[this.detailAspectKey()];
    if (this.detailType()==='element')  return this.elements()[this.detailElementKey()];
    if (this.detailType()==='modality') return 100;
    const o = this.detailOverlap(); return o ? o.overlap : 0;
  }
  aspectLong(k: AspectKey, v: number){
    const tone = v>=90?'exceptional': v>=80?'strong': v>=70?'good':'developing';
    const map: Record<AspectKey,string> = {
      love:`Love is ${tone}. Keep the rituals that make you feel seen.`,
      communication:`Communication is ${tone}. Pace & tone check-ins keep it smooth.`,
      trust:`Trust is ${tone}. Be reliably honest; name needs early.`,
      passion:`Passion is ${tone}. Balance spark with rest & play.`,
      values:`Values are ${tone}. Revisit priorities together monthly.`
    };
    return map[k];
  }
  public elementCopy(e: keyof Elements){
    const msg: Record<keyof Elements,string> = {
      fire:'Fire fuels courage, initiative and passion. When balanced, it inspires and protects.',
      air:'Air supports ideas, conversation and flexibility. It keeps the connection curious.',
      water:'Water brings empathy, intuition and emotional depth. It nurtures safety and care.',
      earth:'Earth grounds routines, reliability and commitment. It makes plans real.'
    };
    return msg[e];
  }
  public detailCopy(){
    if (this.detailType()==='aspect'){
      const k = this.detailAspectKey(); const v = this.aspects()[k];
      const tone = v>=90?'exceptional':v>=80?'strong':v>=70?'good':'developing';
      const map: Record<AspectKey,string> = {
        love:`Hearts in ${tone} resonance. Keep the rituals that make you feel seen.`,
        communication:`Signal clarity is ${tone}. Pace & tone check-ins keep it smooth.`,
        trust:`Trust baseline is ${tone}. Be reliably honest and name needs early.`,
        passion:`Chemistry reads ${tone}. Balance spark with rest & play.`,
        values:`Long-term alignment is ${tone}. Revisit priorities monthly.`
      };
      return map[k];
    }
    if (this.detailType()==='element') return this.elementCopy(this.detailElementKey());
    if (this.detailType()==='overlap' && this.detailOverlap()){
      const r = this.detailOverlap()!;
      return `Shared strength in ${r.label.toLowerCase()} at ${r.overlap}%. You ${r.you}% • Partner ${r.partner}%.`;
    }
    return 'Cosmic detail.';
  }
  public modalGuidance(): string[] {
    if (this.detailType()==='aspect'){
      const k = this.detailAspectKey(); const v = this.aspects()[k];
      const boost = v>=85 ? 'lean all the way in' : v>=70 ? 'nurture it' : 'keep it gentle';
      const name = this.aspectLabel(k);
      return [
        `${name}: ${boost} with a 10-minute weekly check-in`,
        'Name one small win you appreciate in each other',
        'Plan a short activity that fits both of your energies'
      ];
    }
    if (this.detailType()==='element'){
      const el = this.detailElementKey();
      const label = {fire:'Fire', air:'Air', water:'Water', earth:'Earth'}[el];
      return [
        `${label}: schedule one activity that expresses this element`,
        'Share a note on what makes you feel seen this week',
        'End the day with a 2-minute gratitude swap'
      ];
    }
    if (this.detailType()==='overlap' && this.detailOverlap()){
      const r = this.detailOverlap()!;
      return [
        `${r.label}: celebrate your ${r.overlap}% common ground`,
        'Pick a tiny habit to do together for 7 days',
        'Create a “pause & praise” ritual mid-week'
      ];
    }
    return [];
  }

  /* ------------- Sun↔Sun, Moon↔Moon & love-language view models ------------- */
  private sunPairNote(a: Sign, b: Sign){
    const ea = this.elementOf[a], eb = this.elementOf[b];
    const ePair = [ea, eb].sort().join('+');
    const msg: Record<string,string> = {
      'fire+air'   : 'High sparkle: boldness meets ideas. Keep a shared calendar so spontaneity doesn’t derail plans.',
      'fire+water' : 'Power + heart: passion can steam. Use cool-down rituals after heated moments.',
      'fire+earth' : 'Spark + structure: one ignites, one grounds. Agree on “who leads when”.',
      'air+water'  : 'Mind + feeling: talk it out, then feel it through. Summarize decisions in writing.',
      'air+earth'  : 'Concepts + craft: great builders. Set realistic timelines for all the cool ideas.',
      'water+earth': 'Nurture + stability: deeply loyal. Protect alone-time to prevent over-merging.',
    };
    return msg[ePair] || 'Different rhythms that can complement—name needs early and revisit pace monthly.';
  }
  private moonPairNote(a: Sign, b: Sign){
    const ea = this.elementOf[a], eb = this.elementOf[b];
    const ePair = [ea, eb].sort().join('+');
    const msg: Record<string,string> = {
      'fire+air'   : 'Emotional weather: quick, light, talk-it-out. Laughter is medicine.',
      'fire+water' : 'Intense tides: validate feelings before fixing.',
      'fire+earth' : 'Practical soothing: physical care + simple plans calm storms.',
      'air+water'  : 'Name feelings and give space to process—both.',
      'air+earth'  : 'Steady minds: routines + conversation build safety.',
      'water+earth': 'Quiet devotion: touch + acts of service feel safest.',
    };
    return msg[ePair] || 'Blend of styles—mirror back feelings and agree on cool-off rules.';
  }
  private conflictStyle(a: Sign, b: Sign){
    const ma = this.modalityOf[a], mb = this.modalityOf[b];
    if (ma === mb) {
      return `${ma[0].toUpperCase()+ma.slice(1)} + ${mb}: similar pace—watch blind spots and set “red-flag words” to pause fast.`;
    }
    const pair = [ma, mb].sort().join('+');
    const map: Record<string,string> = {
      'cardinal+fixed'  : 'Starter vs stabilizer: power tugs. Decide ownership areas and escalation windows.',
      'cardinal+mutable': 'Initiator vs adapter: plans change mid-flight. Lock goals, stay flexible on path.',
      'fixed+mutable'   : 'Consistency vs variety: pace mismatch. Time-box experiments then commit.',
    };
    return map[pair] || 'Different rhythms—agree on decision rules and review weekly.';
  }
  private loveLangsByElement(e: keyof Elements): string[] {
    if (e === 'fire')  return ['Physical Touch','Words of Affirmation','Quality Time'];
    if (e === 'air')   return ['Words of Affirmation','Quality Time','Gifts'];
    if (e === 'water') return ['Quality Time','Acts of Service','Physical Touch'];
    return ['Acts of Service','Physical Touch','Gifts']; // earth
  }
  private loveLanguagePair(a: Sign, b: Sign){
    const A = new Set(this.loveLangsByElement(this.elementOf[a]));
    const B = new Set(this.loveLangsByElement(this.elementOf[b]));
    const shared: string[] = [];
    A.forEach(x => { if (B.has(x)) shared.push(x); });
    const yours   = Array.from(A).filter(x => !B.has(x));
    const partner = Array.from(B).filter(x => !A.has(x));
    return { shared, yours, partner };
  }

  yourMoon      = signal<Sign | null>(null);
  partnerMoon   = signal<Sign | null>(null);
  setMoonSigns(y: Sign, p: Sign){ this.yourMoon.set(y); this.partnerMoon.set(p); }

  havePartner   = computed<boolean>(() => !!this.partner());
  haveMoons     = computed<boolean>(() => !!this.yourMoon() && !!this.partnerMoon());

  sunPairText   = computed(() => this.partner() ? this.sunPairNote(this.yourSign(), this.partner()!.symbol) : '');
  moonPairText  = computed(() => (this.yourMoon() && this.partnerMoon()) ? this.moonPairNote(this.yourMoon()!, this.partnerMoon()!) : '');
  famousArchetype = computed(() => {
    const p = this.partner(); if (!p) return '';
    const ea = this.elementOf[this.yourSign()], eb = this.elementOf[p.symbol];
    const pair = [ea, eb].sort().join('+');
    const arche: Record<string,string> = {
      'fire+air'   : 'Showman × Storyteller — sparkle + banter.',
      'fire+earth' : 'Trailblazer × Builder — vision + execution.',
      'water+earth': 'Healer × Gardener — care + constancy.',
      'air+water'  : 'Thinker × Empath — ideas meet feeling.',
    };
    return arche[pair] || 'Complementary duo—different strengths, same horizon.';
  });
  conflictSnippetText = computed(() => this.partner() ? this.conflictStyle(this.yourSign(), this.partner()!.symbol) : '');
  loveLangVM = computed(() => {
    const p = this.partner();
    if (!p) return { shared:[], yours:[], partner:[] };
    return this.loveLanguagePair(this.yourSign(), p.symbol);
  });

  /* ----------------------------- UI actions --------------------------- */
  reopenChooser() { this.resetView(); }
  cycleYourSign() {
    const i = this.signs.indexOf(this.yourSign());
    this.yourSign.set(this.signs[(i+1) % this.signs.length]);
    this.partner.set(null);
    this.resetView();
  }
  choosePartner(s: Sign) {
    if (s === this.yourSign()) return;
    this.partner.set({symbol: s, name: this.names[s]});
    this.resultsVisible.set(false);
  }
  private resetView(){
    this.chooserOpen.set(true);
    this.resultsVisible.set(false);
    this.score.set(0);
    this.desc.set('Pick a partner sign to see your detailed cosmic report.');
  }

  /* ---------------------------- Share / PDF --------------------------- */
  private pdfName(): string {
    const you = (this as any).names?.[(this as any).yourSign?.()] || 'You';
    const p = (this as any).partner?.()?.name || 'Partner';
    return `Cosmic-Match_${you}-x-${p}.pdf`;
  }
  async downloadPdf() {
    const el = document.getElementById('print-root');
    if (!el) return;
    window.scrollTo({ top: 0 });
    const opts: any = {
      margin: [0.35, 0.35, 0.5, 0.35],
      filename: this.pdfName(),
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: {
        scale: 2, useCORS: true, logging: false,
        scrollX: 0, scrollY: -window.scrollY,
        windowWidth: el.scrollWidth,
        windowHeight: el.scrollHeight
      },
      jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' },
      pagebreak: {
        mode: ['css', 'legacy'],
        avoid: ['.donut', '.radar', '.ring-wrap']
      }
    };
    await html2pdf().set(opts).from(el).save();
  }

  private shareUrl(): string {
    return (location && location.origin) ? location.href : 'https://example.com/';
  }
  private shareText(): string {
    const score = (this as any).score?.() ?? 0;
    const youName = (this as any).names?.[(this as any).yourSign?.()] ?? 'You';
    const p = (this as any).partner?.();
    const partnerName = p?.name ?? 'Partner';
    const hi = (this as any).cosmic?.()?.ai?.strengths?.slice(0, 2) || [];
    const doThis = (this as any).cosmic?.()?.ai?.glow?.[0];
    const lines = [
      `Cosmic Compatibility: ${score}% — ${youName} × ${partnerName}`,
      hi.length ? `Highlights: ${hi.join(' • ')}` : null,
      doThis ? `Try this week: ${doThis}` : null,
      `Found via SohumAstroAI ✨`
    ].filter(Boolean);
    return lines.join('\n');
  }
  async shareResults() {
    const text = this.shareText();
    const url = this.shareUrl();
    if ((navigator as any).share) {
      try { await (navigator as any).share({ title: 'Cosmic Compatibility Match', text, url }); return; }
      catch { /* user cancelled */ }
    }
    await navigator.clipboard.writeText(`${text}\n${url}`);
    const t = await this.toast.create({ message: 'Share text copied to clipboard ✨', duration: 1600, cssClass: 'toast-ok' });
    t.present();
  }
  async shareTo(target: 'whatsapp' | 'facebook' | 'instagram' | 'x') {
    const text = this.shareText();
    const url = this.shareUrl();
    const encodedText = encodeURIComponent(text);
    const encodedUrl = encodeURIComponent(url);
    let href = '';
    switch (target) {
      case 'whatsapp':
        href = `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`;
        break;
      case 'facebook':
        href = `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedText}`;
        break;
      case 'x':
        href = `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}&hashtags=Astrology,Horoscope,Compatibility`;
        break;
      case 'instagram':
        await navigator.clipboard.writeText(`${text}\n${url}`);
        try {
          window.location.href = 'instagram://library';
          setTimeout(() => window.open('https://www.instagram.com/', '_blank'), 600);
        } catch {
          window.open('https://www.instagram.com/', '_blank');
        }
        const toast = await this.toast.create({
          message: 'Caption copied. Paste in Instagram ✨',
          duration: 1800, cssClass: 'toast-ok'
        });
        toast.present();
        return;
    }
    if (href) window.open(href, '_blank', 'noopener');
  }

  /* ---------- tiny helpers (safe) ---------- */
  private copyToClipboard(s: string): void {
    if (navigator && (navigator.clipboard?.writeText)) {
      navigator.clipboard.writeText(s).catch(() => {});
    } else {
      const el = document.createElement('textarea');
      el.value = s;
      document.body.appendChild(el);
      el.select();
      try { document.execCommand('copy'); } catch {}
      document.body.removeChild(el);
    }
  }
  private notify(msg: string): void { try { alert(msg); } catch {} }
  requestBirthDetails(){ alert('To unlock Moon↔Moon, houses, transits, and real aspects, add birth date/time/place for both.'); }

  /* ---------- Planet Pair modal state ---------- */
  planetModalOpen = signal(false);
  selectedPair = signal<PlanetPairVM | null>(null);
  openPlanetPair(p: PlanetPairVM){ this.selectedPair.set(p); this.planetModalOpen.set(true); }
  closePlanetModal(){ this.planetModalOpen.set(false); this.selectedPair.set(null); }

  /* ---------- Planet pairs (reactive) ---------- */
  planetPairs = computed<PlanetPairVM[]>(() => {
    if (!this.partner()) return [];
    const youName = this.names[this.yourSign()];
    const partnerName = this.partner()!.name;

    const sunPair: PlanetPairVM = {
      key: 'Sun', title: 'Sun', heading: 'Core Identity & Life Purpose',
      iconL: '☀️', iconR: '☀️',
      summary: this.sunPairText() || 'Spark + perspective; celebrate individuality and sync rituals.',
      details: {
        intro: `Your Sun signs represent your core identity, ego, and life purpose. ${youName} and ${partnerName} create a magnetic dynamic of attraction and tension.`,
        strengths: ['Complementary perspectives fuel growth','Both are confident and independent','Creative problem-solving together','Mutual respect for individuality'],
        challenges: [`${youName} seeks personal recognition, ${partnerName} values collective impact`,'Different approaches to leadership',`Balancing warmth (${youName}) with detachment (${partnerName})`],
        navigate: ["Celebrate each other's unique strengths",'Create rituals that honor both personal and shared goals','Find causes you can champion together']
      }
    };

    const moonLocked = !this.haveMoons();
    const moonPair: PlanetPairVM = {
      key: 'Moon', title: 'Moon', heading: 'Emotional Needs & Safety',
      iconL: '🌙', iconR: '🌙',
      summary: moonLocked ? 'Talk feelings, then give space to process.' : (this.moonPairText() || 'Talk feelings, then give space to process.'),
      disabled: moonLocked,
      details: {
        intro: moonLocked
          ? 'Add birth date, time & place for both to unlock Moon compatibility with real accuracy.'
          : `Your Moon signs reflect emotions, instincts and what “home” feels like. ${youName} and ${partnerName} can deepen safety by naming feelings and pacing space.`,
        strengths: ['Space to process reduces reactivity','Shared rituals create warmth','Listening first, solving second'],
        challenges: ['Different emotional rhythms','Assuming instead of asking','Skipping repair after conflict'],
        navigate: ['Use feeling words + timeouts','Create a weekly check-in','Agree on “cool-off” rules']
      }
    };

    const mercuryPair: PlanetPairVM = {
      key: 'Mercury', title: 'Mercury', heading: 'Communication & Thinking',
      iconL: '💬', iconR: '💬',
      summary: 'Brilliant conversations, different frequencies.',
      details: {
        intro: 'How you share ideas, make plans and learn together. Expect clever banter and new perspectives.',
        strengths: ['Lively, curious dialogue','Idea-sharing sparks momentum','Both enjoy learning'],
        challenges: ['Talking past each other’s pace','Too many ideas, not enough choices','Assuming agreement without confirming'],
        navigate: ['Mirror back what you heard','Decide on 1–2 next steps per convo','Prefer questions over assumptions']
      }
    };

    const venusPair: PlanetPairVM = {
      key: 'Venus', title: 'Venus', heading: 'Affection, Romance & Aesthetics',
      iconL: '💕', iconR: '💕',
      summary: 'Grand gestures meet innovative romance.',
      details: {
        intro: 'How love is expressed, received and styled. Expect playful charm with modern twists.',
        strengths: ['Generous appreciation','Shared taste for novelty','Romance + humor balance'],
        challenges: ['Different expectations for consistency','Over-indexing on “big moments”','Love languages not always matched'],
        navigate: ['Name top love languages','Plan tiny, frequent gestures','Keep a shared “dates” note']
      }
    };

    const marsPair: PlanetPairVM = {
      key: 'Mars', title: 'Mars', heading: 'Drive, Desire & Conflict Style',
      iconL: '🔥', iconR: '🔥',
      summary: 'Dynamic energy meets innovative drive.',
      details: {
        intro: 'How you pursue goals, handle conflict and express desire. The spark here moves things forward.',
        strengths: ['Courage and initiative','High motivation when aligned','Clear yes/no energy'],
        challenges: ['Heat escalates quickly','Competing priorities','Win/lose framing in conflict'],
        navigate: ['Use time-boxed debates','Define ownership areas','Schedule play + rest after pushes']
      }
    };

    return [sunPair, moonPair, mercuryPair, venusPair, marsPair];
  });

  /* ---- Archetype / Conflict modal state ---- */
  archModalOpen = signal(false);
  selectedArch = signal<ArchTileVM | null>(null);
  openArchTile(key: ArchKey){
    const tile = this.archTiles().find(t => t.key === key);
    if (tile){ this.selectedArch.set(tile); this.archModalOpen.set(true); }
  }
  closeArchModal(){ this.archModalOpen.set(false); this.selectedArch.set(null); }

  /* ---- Archetype / Conflict tiles ---- */
  archTiles = computed<ArchTileVM[]>(() => {
    if (!this.partner()) return [];
    const ea = this.elementOf[this.yourSign()];
    const eb = this.elementOf[this.partner()!.symbol];
    const ePair = [ea, eb].sort().join('+');

    const ma = this.modalityOf[this.yourSign()];
    const mb = this.modalityOf[this.partner()!.symbol];
    const mPair = [ma, mb].sort().join('+');

    const elementStrengths: Record<string,string[]> = {
      'fire+air':   ['Bold vision + fast ideas','High social sparkle','Creative momentum together'],
      'fire+earth': ['Vision + execution','Courage grounded in craft','Can ship ambitious plans'],
      'water+earth':['Care + constancy','Deep loyalty','Strong nest-building energy'],
      'air+water':  ['Ideas meet empathy','Great at reframing feelings','Curious listening'],
    };
    const elementWatchouts: Record<string,string[]> = {
      'fire+air':   ['Can skip details','Burnout from nonstop pace','Talking over each other'],
      'fire+earth': ['Power tugs over “how”','Speed vs stability friction','Rigid roles'],
      'water+earth':['Over-merging needs','Stuck in comfort zones','Taking things personally'],
      'air+water':  ['Analysis vs emotion loops','Avoiding hard decisions','Mixed signals'],
    };
    const elementTry: Record<string,string[]> = {
      'fire+air':   ['Time-box brainstorm → pick 1','Shared calendar for spontaneity','Weekly “demo” of progress'],
      'fire+earth': ['Define owner/approver','Sprint then celebrate','Budget the big bets'],
      'water+earth':['Alone-time guarantees','Care + chores rota','Feelings first, fixes second'],
      'air+water':  ['Name feelings in one line','Summarize decisions in writing','Gentle end-of-day debrief'],
    };
    const defaultStrengths = ['Complementary strengths','Clear lanes build trust','High learning together'];
    const defaultWatchouts = ['Different pacing','Assumptions instead of asks','Unclear decision rules'];
    const defaultTry       = ['Weekly 10-min sync','Define roles for big goals','Name one appreciation daily'];

    const conflictSets: Record<string, { strengths: string[]; watchouts: string[]; tryThis: string[] }> = {
      'cardinal+fixed': {
        strengths: ['Decisive starts + steady follow-through','Strong ownership','High resilience'],
        watchouts: ['Starter vs stabilizer power tugs','Digging in on “my way”','Escalation speed'],
        tryThis:   ['Decide ownership areas','Time-boxed debates (10 min)','Escalation windows + cool-down word']
      },
      'cardinal+mutable': {
        strengths: ['Initiative + adaptability','Pivot skills','Many paths to the goal'],
        watchouts: ['Changing plans mid-flight','Too many priorities','Drift without checkpoints'],
        tryThis:   ['Lock goals, flex the path','Two priorities per week','Friday “what changed?” review']
      },
      'fixed+mutable': {
        strengths: ['Consistency + variety','Can perfect and iterate','Staying power'],
        watchouts: ['Pace mismatch','Stuck vs scattered polarity','All-or-nothing'],
        tryThis:   ['Experiment → commit cadence','Small wins before big shifts','Define “good enough”']
      }
    };

    const arche: ArchTileVM = {
      key: 'archetype',
      title: 'Archetype',
      heading: 'Famous-Style Duo',
      iconL: '🎭',
      iconR: '🏗️',
      joiner: '×',
      details: {
        intro: this.famousArchetype(),
        strengths: elementStrengths[ePair] || defaultStrengths,
        watchouts: elementWatchouts[ePair] || defaultWatchouts,
        tryThis:   elementTry[ePair]       || defaultTry,
      }
    };

    const cset = conflictSets[mPair] || conflictSets['cardinal+fixed'];
    const conflict: ArchTileVM = {
      key: 'conflict',
      title: 'Conflict Style',
      heading: 'How You Disagree & Repair',
      iconL: '⚔️',
      iconR: '🛡️',
      joiner: '↔',
      details: {
        intro: this.conflictSnippetText(),
        strengths: cset.strengths,
        watchouts: cset.watchouts,
        tryThis: cset.tryThis,
      }
    };

    return [arche, conflict];
  });

  /* ---- Love Languages modal state ---- */
  loveModalOpen = signal(false);
  selectedLove = signal<LoveTileVM | null>(null);
  trackByVal(_i: number, v: string){ return v; }
  openLoveTile(key: LoveKey){
    const t = this.loveTiles().find(x => x.key === key);
    if (t){ this.selectedLove.set(t); this.loveModalOpen.set(true); }
  }
  closeLoveModal(){ this.loveModalOpen.set(false); this.selectedLove.set(null); }
  private join2(list: string[]) { return list.length ? list.slice(0,2).join(' · ') : '—'; }

  /* ---- Love language tiles ---- */
  private readonly loveTips: Record<string, string[]> = {
    'Quality Time': ['Plan a no-phones hour','Weekly walk/date','Cook together mid-week'],
    'Words of Affirmation': ['Daily appreciation (1 line)','Midday kudos text','Celebrate tiny wins aloud'],
    'Physical Touch': ['20-second hug hello/goodbye','Couch time while chatting','Hold hands on walks'],
    'Acts of Service': ['Do one small task unasked','Prep tea/snack','Tidy a shared area'],
    'Gifts': ['Tiny surprise note/snack','Collect a shared memento','Thoughtful practical gift']
  };
  private tipsFor(list: string[]){
    const out: string[] = [];
    list.slice(0,2).forEach(k => (this.loveTips[k] || []).forEach(t => out.push(t)));
    return Array.from(new Set(out)).slice(0,6);
  }

  loveTiles = computed<LoveTileVM[]>(() => {
    if (!this.partner()) return [];
    const vm = this.loveLangVM();
    const you     = vm.yours || [];
    const partner = vm.partner || [];
    const shared  = vm.shared || [];

    const sharedTile: LoveTileVM = {
      key: 'shared',
      title: 'Shared',
      iconL: '🤝', iconR: '🤝', joiner: '×',
      summary: this.join2(shared),
      details: {
        intro: shared.length
          ? `You both light up with: ${shared.join(', ')}.`
          : `No obvious overlap — great chance to learn each other’s styles.`,
        strengths: shared.length
          ? shared.map(s => `Both feel seen when ${s.toLowerCase()}.`)
          : ['Curiosity about each other’s styles creates growth'],
        watchouts: ['Don’t rely on one style only; variety still matters','Different intensity/pacing can lead to missed signals'],
        tryThis: this.tipsFor(shared.length ? shared : (you.slice(0,1).concat(partner.slice(0,1))))
      }
    };

    const youTile: LoveTileVM = {
      key: 'yours',
      title: 'You',
      iconL: '🫶', iconR: '✨', joiner: '•',
      summary: this.join2(you),
      details: {
        intro: you.length
          ? `You feel most loved with: ${you.join(', ')}.`
          : 'Set your preferences so your partner can show up for you.',
        strengths: you.length ? you.map(s => `You recharge with ${s.toLowerCase()}.`) : ['Naming needs builds trust'],
        watchouts: ['Don’t assume your style is theirs','Ask clearly; avoid scorekeeping'],
        tryThis: this.tipsFor(you.length ? you : shared)
      }
    };

    const partnerTile: LoveTileVM = {
      key: 'partner',
      title: 'Partner',
      iconL: '💞', iconR: '🌟', joiner: '•',
      summary: this.join2(partner),
      details: {
        intro: partner.length
          ? `Partner feels most loved with: ${partner.join(', ')}.`
          : 'Ask their preferences to translate love effectively.',
        strengths: partner.length ? partner.map(s => `Trust grows when you offer ${s.toLowerCase()}.`) : ['Curious questions build safety'],
        watchouts: ['You may default to your own style','Mismatch can feel like “I don’t care” when it’s just translation'],
        tryThis: this.tipsFor(partner.length ? partner : shared)
      }
    };

    return [sharedTile, youTile, partnerTile];
  });

  /* ---- Compatibility Breakdown (two variants supported) ---- */
  breakdown = signal<BreakdownDetail | null>(null);
  private buildBreakdownDetail(k: AspectKey): BreakdownDetail {
    const s = this.aspects()[k] ?? 0;
    const titleMap: Record<AspectKey,string> = {
      love: 'Love', communication: 'Communication', trust: 'Trust', passion: 'Passion', values: 'Values'
    };
    const packs: Record<AspectKey, {high:string[]; warn:string[]; act:string[]}> = {
      love: {
        high: ['Warm chemistry','Appreciation comes easy','Affection feels natural'],
        warn: ['Different love-language pace','Grand vs steady gestures','Over/under pursuit'],
        act : ['Weekly date ritual','2-min appreciation swap nightly','Name the “love-language of the week”']
      },
      communication: {
        high: ['Lively conversations','Idea diversity','Good humor in debates'],
        warn: ['Different processing speeds','Talking past each other','Info overload'],
        act : ['Summarize decisions in notes','Use turn-taking in hard talks','Async doc for plans']
      },
      trust: {
        high: ['Reliable follow-through','Respect for boundaries','Transparency norms'],
        warn: ['Assumptions creep in','Slow repair loops','Ambiguity on commitments'],
        act : ['Define “done” together','24-hour repair window','Share calendars for visibility']
      },
      passion: {
        high: ['High spark','Adventure energy','Playful flirt vibe'],
        warn: ['Pacing mismatch','Competitive heat','Burnout after spikes'],
        act : ['Time-box intensity + rest','Shared workout/quest','Sunday slow-down ritual']
      },
      values: {
        high: ['Growth-oriented','Mutual respect','Future-friendly goals'],
        warn: ['Different timelines','Budget styles differ','Autonomy vs togetherness'],
        act : ['Monthly priorities check-in','Budget the fun stuff','Name personal non-negotiables']
      }
    };
    return {
      key: k,
      title: titleMap[k],
      emoji: this.aspectEmoji[k],
      score: s,
      lines: { highlights: packs[k].high, watchouts: packs[k].warn, actions: [...packs[k].act, s >= 80 ? 'Keep what works—double down' : 'Start small—keep it consistent'] }
    };
  }

  openBreakdown(key: AspectKey){
    this.blurActive();
    this.breakdown.set(this.buildBreakdownDetail(key));
    this.detailType.set('breakdown');
    this.showModal.set(true);
    setTimeout(()=> this.scrollToIdx(0), 30);
  }

  trackAspect = (_: number, a: {key: AspectKey}) => a.key;

  pct(key: AspectKey): number {
    const v = this.aspects()[key] as unknown;
    const n = typeof v === 'string' ? parseFloat(v) : (v as number);
    return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0;
  }

  subsMap: Record<AspectKey, {name:string; value:number}[]> = {
    love: [], communication: [], trust: [], passion: [], values: []
  };
  private refreshSubs() {
    (['love','communication','trust','passion','values'] as AspectKey[]).forEach(k => {
      const base = this.aspects()[k] || 0;
      const clamp = (n:number)=>Math.max(0,Math.min(100,Math.round(n)));
      this.subsMap[k] = [
        { name:'Baseline',  value: clamp(base) },
        { name:'Momentum',  value: clamp(base - 6 + (base%11)) },
        { name:'Stability', value: clamp(base - 10 + (base%7)) },
      ];
    });
  }
  private blurActive() {
    const el = document.activeElement as HTMLElement | null;
    if (el && typeof el.blur === 'function') el.blur();
  }

  /* ---- Compact “planet-sheet” breakdown modal variant (kept) ---- */
  bdOpen = signal(false);
  private bdKey = signal<AspectKey>('love');
  openBreakdownModal(k: AspectKey) {
    this.blurActive();
    this.bdKey.set(k);
    this.bdOpen.set(true);
    setTimeout(() => this.cbModalRef?.nativeElement?.focus(), 0);
  }
  closeBreakdownModal() { this.bdOpen.set(false); }
  bdData = computed(() => {
    const key = this.bdKey();
    const score = this.aspects()[key] ?? 0;
    const color = this.aspectColor[key];
    const emoji = this.aspectEmoji[key];
    const label = this.aspectLabel(key);
    const bars = this.aspectSubs(key);

    const strengthsMap: Record<AspectKey, string[]> = {
      love: ['Warmth comes easily','Shared appreciation rituals','Supportive affection','Playful chemistry'],
      communication: ['Honest exchanges','Good at clarifying','Humor lightens tension','Idea ping-pong'],
      trust: ['Reliability grows steadily','Respect for boundaries','Follow-through matters','Owning mistakes fast'],
      passion: ['Magnetic pull','Adventure energy','Flirt + fun rhythm','Excitement returns after rests'],
      values: ['Big-picture alignment','Compatible routines','Future planning works','Mutual respect']
    };
    const challengesMap: Record<AspectKey, string[]> = {
      love: ['Different affection tempos','Assumptions about needs','Forgetting to verbalize care'],
      communication: ['Talking past each other','Tone/pace mismatches','Decision loops'],
      trust: ['Reading silence as distance','Over-promising time','Old triggers resurface'],
      passion: ['Different recharge speeds','Signal fatigue vs disinterest','Overbooking'],
      values: ['Detail vs vision tussles','Budget priorities','Tradition vs novelty']
    };
    const tipsMap: Record<AspectKey, string[]> = {
      love: ['3-minute daily appreciation','Name one comfort signal','Schedule mini-dates'],
      communication: ['Weekly 10-min sync','Reflect back what you heard','Summarize decisions'],
      trust: ['Small promises, quick wins','Share calendars for clarity','“If late, text early” rule'],
      passion: ['Alternate planner each week','Plan a low-effort spark','Protect recharge time'],
      values: ['Monthly priorities check','Write shared 3× goals','One tradition, one experiment']
    };

    return { key, score, color, emoji, label, bars,
             strengths: strengthsMap[key],
             challenges: challengesMap[key],
             tips: tipsMap[key] };
  });

  donutBg(val: number, color: string) {
    const pct = Math.max(0, Math.min(100, Math.round(val)));
    return `conic-gradient(${color} 0 ${pct}%, rgba(255,255,255,.12) ${pct}% 100%)`;
  }
  ringBg(key: AspectKey){
    const p = Math.max(0, Math.min(100, this.pct(key)));
    const c = this.aspectColor[key];
    return `conic-gradient(${c} 0 ${p}%, rgba(255,255,255,.14) ${p}% 100%)`;
  }

  /* ---- Element modal (simple boolean variant) ---- */
  emModalOpen = false;
  emModalData: { kind: 'fire'|'earth'|'air'|'water'; pct: number } | null = null;
  openElementModal(kind: 'fire'|'earth'|'air'|'water') {
    const pct = this.emElementPct(kind);
    this.emModalData = { kind, pct };
    this.emModalOpen = true;
  }
  closeElementModal() { this.emModalOpen = false; }
  elementPercentCopy(kind: 'fire'|'earth'|'air'|'water', pct: number): string {
    const names: any = { fire: 'Fire', earth: 'Earth', air: 'Air', water: 'Water' };
    return `${names[kind]} energy contributes ${pct}% of your duo’s overall style. ` +
           `It colors the way you act, decide and connect together.`;
  }
  elementTips(kind: 'fire'|'earth'|'air'|'water'): string[] {
    switch (kind) {
      case 'fire':  return ['Lead with shared enthusiasm','Celebrate quick wins','Add movement & play to plans'];
      case 'earth': return ['Make goals concrete','Create simple routines you both keep','Show care with practical help'];
      case 'air':   return ['Talk it out often','Keep ideas visible (notes/boards)','Schedule curiosity dates'];
      default:      return ['Name feelings in real time','Protect decompression windows','Use warmth + reassurance'];
    }
  }

  /* ---- Heatmap “active cell” logic wired to houses ---- */
  private readonly HOUSE_PLANET_MAP: Record<number, string[]> = {
    1: ['Sun','Mars'], 2: ['Venus'], 3: ['Mercury'], 4: ['Moon'], 5: ['Sun','Venus'],
    6: ['Mercury','Saturn'], 7: ['Venus','Moon'], 8: ['Mars','Saturn'], 9: ['Jupiter'],
    10: ['Saturn'], 11: ['Jupiter','Mercury'], 12: ['Moon','Saturn'],
  };
  activePlanets = new Set<string>();
  private recomputeActivePlanets() {
    const sel = this.cosmic().houses.selected;
    const target = new Set<string>();
    (sel.length ? sel : []).forEach(h => (this.HOUSE_PLANET_MAP[h] || []).forEach(p => target.add(p)));
    this.activePlanets = target;
  }
  private hmRowPlanet(i: number): string { return this.cosmic().aspectHeatmap.rows[i]; }
  private hmColPlanet(j: number): string { return this.cosmic().aspectHeatmap.cols[j]; }
  isCellActive(i: number, j: number): boolean {
    if (!this.activePlanets || this.activePlanets.size === 0) return true;
    const pL = this.hmRowPlanet(i);
    const pR = this.hmColPlanet(j);
    return this.activePlanets.has(pL) || this.activePlanets.has(pR);
  }

  /* ---- Radar / bars helpers used in template ---- */
  ten = Array.from({ length: 10 }, (_, i) => i);
  heatSegments(v: number){ const n = Math.max(0, Math.min(100, Math.round(v))); return Math.round(n / 10); }
  aspectTone(_k: AspectKey, v: number){
    if (v >= 90) return 'Exceptional';
    if (v >= 80) return 'Strong';
    if (v >= 70) return 'Good';
    return 'Developing';
  }
  aspectVibe(k: AspectKey, v: number){
    const hi = (a:string,b:string)=> v>=80 ? a : b;
    switch (k){
      case 'love':          return hi('Warm & magnetic','Growing warmth');
      case 'communication': return hi('Clear & playful','Clarify pace');
      case 'trust':         return hi('Steady & safe','Build rituals');
      case 'passion':       return hi('Hot & lively','Spark + rest');
      case 'values':        return hi('Aligned & purposeful','Check-in monthly');
    }
  }
  aspectPriority(k: AspectKey){
    return ({ love:'Rituals', communication:'Clarity', trust:'Reliability', passion:'Rest & Play', values:'Shared Goals' })[k];
  }
  aspectCaption(k: AspectKey, v: number){ return this.aspectLong(k, v); }
  aspectTipsDo(k: AspectKey, v: number): string[] {
    const boost = v>=85 ? 'lean in' : v>=70 ? 'nurture' : 'go gently';
    switch (k){
      case 'love':          return ['Keep a weekly “us” ritual','Name one appreci­ation daily', `Plan mini-dates — ${boost}`];
      case 'communication': return ['Do pace check-ins','Summarize decisions in notes','Use “curious first” questions'];
      case 'trust':         return ['Small promises, delivered','Share expectations explicitly','Create a repair ritual'];
      case 'passion':       return ['Alternate initiator roles','Plan playful rest','Name hard-stops & aftercare'];
      case 'values':        return ['Monthly priority sync','Budget/energy check','Celebrate one progress pebble'];
    }
  }
  aspectTipsAvoid(k: AspectKey, _v: number): string[] {
    switch (k){
      case 'love':          return ['Skipping rituals','Scorekeeping','Mind-reading assumptions'];
      case 'communication': return ['Text fights','Interruptions','Ambiguous “later”'];
      case 'trust':         return ['Moving goalposts','Opaque plans','Weaponized silence'];
      case 'passion':       return ['All spark, no rest','Pressure to perform','Ignoring consent signals'];
      case 'values':        return ['Vague horizons','Unshared constraints','All-or-nothing plans'];
    }
  }
  aspectAffirmation(k: AspectKey, v: number){
    const tone = this.aspectTone(k, v);
    const base = {
      love: 'We choose small rituals that keep love vivid.',
      communication: 'We listen to learn and speak to connect.',
      trust: 'We keep promises small and visible.',
      passion: 'We play with spark and protect recovery.',
      values: 'We move toward a horizon we agree on.'
    }[k];
    return tone === 'Exceptional' ? base.replace('We','Together, we') : base;
  }
  aspectMicrocards(k: AspectKey){
    const m = {
      love: [
        { emoji:'🕰️', title:'Ritual Clock', copy:'Pick a 10-min “us” ritual every Sunday.' },
        { emoji:'💌', title:'Praise Ping',  copy:'One genuine appreciation before bed.' },
      ],
      communication: [
        { emoji:'🧭', title:'Pace Check',   copy:'Ask “fast or slow?” before hard talks.' },
        { emoji:'📝', title:'Decision Log', copy:'Note 3 key agreements this week.' },
      ],
      trust: [
        { emoji:'📦', title:'Tiny Promises', copy:'Commit to micro-deliverables only.' },
        { emoji:'🔁', title:'Repair Cue',    copy:'Use a reset phrase when tense.' },
      ],
      passion: [
        { emoji:'🎲', title:'Play Token',    copy:'Each picks one playful idea.' },
        { emoji:'🌙', title:'Aftercare',     copy:'Schedule wind-down after highs.' },
      ],
      values: [
        { emoji:'🎯', title:'North Star',    copy:'Name 1 shared focus for 2 weeks.' },
        { emoji:'🗺️', title:'Map & Milestone', copy:'Define the next visible step.' },
      ]
    } as Record<AspectKey, Array<{emoji:string; title:string; copy:string}>>;
    return m[k];
  }

  /* ---- Center label for Elemental pie ---- */
  activeEl: 'fire' | 'air' | 'water' | 'earth' | null = null;
  centerLabel(): string {
    return this.activeEl ? (this.activeEl.charAt(0).toUpperCase() + this.activeEl.slice(1)) : 'Elements';
    }
  centerVal(): string {
    const e = this.elements();
    return this.activeEl ? `${e[this.activeEl]}%` : '';
  }
  onInsightFromChat(msg: string) {
  console.log('AI said:', msg);
  // optional: update UI, log, etc.
}
}
