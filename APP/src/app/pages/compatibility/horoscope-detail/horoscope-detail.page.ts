import { Component, computed, signal, inject ,ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { RouterLink } from '@angular/router';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { BackgroundEffectsComponent } from 'src/shared/background-effects/background-effects.component';

type Sign =
  | '♈' | '♉' | '♊' | '♋' | '♌' | '♍'
  | '♎' | '♏' | '♐' | '♑' | '♒' | '♓';
type AspectKey = 'love'|'communication'|'trust'|'passion'|'values';
type Elements = { fire:number; air:number; water:number; earth:number; };
type Aspects  = Record<AspectKey, number>;
type DetailType = 'overlap'|'aspect'|'element'|'modality';

type HeatType = 'conjunction'|'sextile'|'square'|'trine'|'opposition'|'none';
type HeatCell = { type:HeatType; orb:number; note:string };
interface CosmicData {
  aspectHeatmap: { rows: string[]; cols: string[]; cells: HeatCell[][]; };
  houses: { selected: number[]; notes: Record<number, string>; };
  transits: { date: string|Date; label: string; severity: number; note?: string }[];
  ai: { strengths: string[]; frictions: string[]; glow: string[]; };
}

@Component({
  selector: 'app-horoscope-detail',
  standalone: true,
  imports: [CommonModule, IonicModule, RouterLink, HttpClientModule, BackgroundEffectsComponent],
  templateUrl: './horoscope-detail.page.html',
  styleUrls: ['./horoscope-detail.page.scss'],
})
export class HoroscopeDetailPage {
  private http = inject(HttpClient);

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
    love:'#f472b6', communication:'#60a5fa', trust:'#34d399', passion:'#f59e0b', values:'#a78bfa'
  };
  readonly aspectEmoji: Record<AspectKey,string> = {
    love:'❤️', communication:'💬', trust:'🛡️', passion:'🔥', values:'⚖️'
  };
  elIcon = (k: keyof Elements) => `assets/images/elements/${k}.png`;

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

  /* radar (unchanged) */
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
  emModalityPct(m:'cardinal'|'fixed'|'mutable'){
    const weights = {cardinal:0.30, fixed:0.38, mutable:0.32}[m];
    return Math.round(100 * weights);
  }

  cosmic = signal<CosmicData>(this.buildCosmicData());

  private buildCosmicData(): CosmicData {
    const rows = ['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto'];
    const cols = rows.slice();
    const rnd = (i:number,j:number) => ((i*37 + j*19) % 100);
    const pick:HeatType[] = ['conjunction','sextile','square','trine','opposition','none'];
    const cells: HeatCell[][] = rows.map((_,i)=> cols.map((__,j)=>{
      const r = rnd(i,j);
      const t = pick[(i+j) % pick.length];
      const orb = 40 + (r % 60);
      const note = `${rows[i]} ${t} ${cols[j]}`;
      return { type:t, orb, note };
    }));
    const housesNotes: Record<number,string> = {
      1:'Identity & first impressions', 2:'Values & possessions', 3:'Communication & siblings',
      4:'Home & roots', 5:'Romance & creativity', 6:'Habits & health',
      7:'Partnership & contracts', 8:'Intimacy & shared resources', 9:'Beliefs & travel',
      10:'Career & reputation', 11:'Friendship & groups', 12:'Inner world & closure'
    };
    const today = new Date();
    const transits = Array.from({length:7}, (_,k) => {
      const d = new Date(today); d.setDate(d.getDate()+k);
      const lab = ['Mercury sextile Moon','Mars trine Sun','Venus square Mars','Sun conjunct Mercury','Moon trine Jupiter','Mars sextile Venus','Saturn square Sun'][k%7];
      return { date: d.toISOString(), label: lab, severity: 35 + (k*9)%65, note: 'Stay present and speak clearly.' };
    });
    return {
      aspectHeatmap: { rows, cols, cells },
      houses: { selected: [], notes: housesNotes },
      transits,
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

  isHouseSelected(n:number){ return this.cosmic().houses.selected.includes(n); }
  selectHouse(n:number){
    this.cosmic.update(c => {
      const set = new Set<number>(c.houses.selected);
      if (set.has(n)) set.delete(n); else set.add(n);
      const selected = Array.from(set.values()).sort((a,b)=>a-b);
      return { ...c, houses: { ...c.houses, selected } };
    });
  }
  houseX(i:number){ return this.polar(110, 100, (i/12)*360).x - 17; }
  houseY(i:number){ return this.polar(110, 100, (i/12)*360).y - 17; }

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

  selectedTransit = signal(0);
  selectTransit(i:number){ this.selectedTransit.set(i); }

  /* ---------------- MODAL ---------------- */
  showModal   = signal(false);
  detailType  = signal<DetailType>('aspect');
  detailTitle = signal('');

  detailAspectKey = signal<AspectKey>('love');
  detailElementKey = signal<keyof Elements>('fire');

  detailOverlap = signal<{label:string; overlap:number; you:number; partner:number} | null>(null);

  slideIndex = signal(0);

  currentSlides(): any[] {
    switch (this.detailType()) {
      case 'aspect':   return this.aspectList.map(a => a.key);
      case 'element':  return this.elementKeys;
      case 'modality': return this.modalityKeys;
      case 'overlap':  return this.overlaps().map((_, i) => i);
      default: return [];
    }
  }

  private setHeroForSlide(idx:number){
    if (this.detailType()==='aspect'){
      const key = this.aspectList[idx]?.key ?? 'love';
      this.detailAspectKey.set(key);
      this.detailTitle.set(this.aspectLabel(key));
    } else if (this.detailType()==='element'){
      const key = this.elementKeys[idx] ?? 'fire';
      this.detailElementKey.set(key);
      this.detailTitle.set(`${key[0].toUpperCase()+key.slice(1)} Element`);
    } else if (this.detailType()==='modality'){
      const key = this.modalityKeys[idx] ?? 'cardinal';
      this.detailTitle.set(`${key[0].toUpperCase()+key.slice(1)} Modality`);
    } else if (this.detailType()==='overlap'){
      const r = this.overlaps()[idx];
      if (r) { this.detailOverlap.set(r); this.detailTitle.set(`${r.label} • Common Ground`); }
    }
  }

  onSlideScroll(ev: Event){
  const el = ev.target as HTMLElement;
  const w = el?.clientWidth || 1;
  const idx = Math.round((el?.scrollLeft || 0) / w);
  if (this.slideIndex() !== idx){
    this.slideIndex.set(idx);
    this.setHeroForSlide(idx);
  }
}

goToSlide(index: number){
  const el = this.sliderRef?.nativeElement;
  if (!el) return;
  const w = el.clientWidth || 0;
  el.scrollTo({ left: index * w, behavior: 'smooth' });
  this.slideIndex.set(index);
  this.setHeroForSlide(index);
}


  heroEmoji(){
    if (this.detailType()==='aspect')   return this.aspectEmoji[this.detailAspectKey()];
    if (this.detailType()==='element')  return this.elementEmoji(this.detailElementKey());
    if (this.detailType()==='modality') return '✨';
    return '✨';
  }

  clickElement(k:keyof Elements){
    this.detailType.set('element');
    const idx = this.elementKeys.indexOf(k);
    this.showModal.set(true);
    setTimeout(()=>this.scrollToIdx(idx), 30);
  }
  /** --- template-safe accessors (fix strict template errors) --- */
aspectVal(key: any): number {
  return this.aspects()[(key as AspectKey)] ?? 0;
}
elementVal(key: any): number {
  return this.elements()[(key as keyof Elements)] ?? 0;
}
aspectSubsSafe(key: any){
  return this.aspectSubs(key as AspectKey);
}
elementEmojiSafe(key: any){
  return this.elementEmoji(key as keyof Elements);
}

  openModality(m:'cardinal'|'fixed'|'mutable'){
    this.detailType.set('modality');
    const idx = this.modalityKeys.indexOf(m);
    this.showModal.set(true);
    setTimeout(()=>this.scrollToIdx(idx), 30);
  }
  clickOverlap(row:{label:string; overlap:number; you:number; partner:number}){
    this.detailType.set('overlap');
    const idx = this.overlaps().findIndex(o=>o.label===row.label);
    this.showModal.set(true);
    setTimeout(()=>this.scrollToIdx(Math.max(0, idx)), 30);
  }
private scrollToIdx(idx:number){
  const el = this.sliderRef?.nativeElement;
  if (!el) return;
  const w = el.clientWidth || 0;
  el.scrollTo({ left: Math.max(0, idx) * w, behavior: 'auto' });
  this.slideIndex.set(Math.max(0, idx));
  this.setHeroForSlide(Math.max(0, idx));
}

  closeModal(){ this.showModal.set(false); }
  onModalWillDismiss(){ this.showModal.set(false); }

  /* -------- analysis + JSON bind (unchanged, just calls) -------- */
  async startAnalysis(){
    if (!this.partner() || this.partner()!.symbol === this.yourSign()) return;
    this.loading.set(true);

    // optional long JSON if you have it
    try {
      const data = await this.http.get<CosmicData>('assets/Data/sample-compat.json').toPromise();
      if (data) this.cosmic.set(data);
    } catch {}

    // compute aspect + elements
    const idxYou = this.signs.indexOf(this.yourSign());
    const idxP   = this.signs.indexOf(this.partner()!.symbol);
    const clamp  = (n:number) => Math.max(0, Math.min(100, Math.round(n)));
    const base   = 70 + ((12 + idxYou - idxP) % 12) * 2;

    const a = {
      love:          clamp(base - 3),
      communication: clamp(base - 8 + ((idxYou+idxP)%6)),
      trust:         clamp(base - 10 + ((idxYou*3+idxP)%10)),
      passion:       clamp(base + 4 - (idxP%6)),
      values:        clamp(base - 5 + (idxYou%7)),
    };
    this.aspects.set(a);

    const overall = clamp((a.love + a.communication + a.trust + a.passion + a.values) / 5);
    this.score.set(overall);
    this.desc.set(this.headline(overall));

    const elementOf: Record<Sign, keyof Elements> = {
      '♈':'fire','♉':'earth','♊':'air','♋':'water','♌':'fire','♍':'earth',
      '♎':'air','♏':'water','♐':'fire','♑':'earth','♒':'air','♓':'water',
    };
    const el: Elements = { fire:10, air:10, water:10, earth:10 };
    el[elementOf[this.yourSign()]] += 35;
    el[elementOf[this.partner()!.symbol]] += 35;
    const t = el.fire + el.air + el.water + el.earth;
    (['fire','air','water','earth'] as (keyof Elements)[])
      .forEach(k => el[k] = Math.round(el[k] * 100 / t));
    this.elements.set(el);

    const raw = [
      { label:'Leadership',      you: clamp(60 + (idxYou%7)*5), partner: clamp(55 + (idxP%7)*5) },
      { label:'Creativity',      you: clamp(55 + (idxYou%5)*7), partner: clamp(60 + (idxP%5)*7) },
      { label:'Independence',    you: clamp(50 + (idxYou%8)*5), partner: clamp(50 + (idxP%8)*5) },
      { label:'Emotional Depth', you: clamp(50 + ((12-idxYou)%8)*5), partner: clamp(50 + ((12-idxP)%8)*5) },
    ];
    this.traits.set(raw);
    this.overlaps.set(raw.map(r => ({ label:r.label, overlap: Math.min(r.you, r.partner), you:r.you, partner:r.partner })));

    this.chooserOpen.set(false);
    this.resultsVisible.set(true);
    this.loading.set(false);
  }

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

  elementEmojiMap: Record<keyof Elements, string> = { fire:'🔥', air:'🌬️', water:'💧', earth:'🌱' };
  elementEmoji(k: keyof Elements){ return this.elementEmojiMap[k]; }
  detailCopy(){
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
    if (this.detailType()==='modality') return 'How this modality distributes across elements and overall weight.';
    return 'Cosmic detail.';
  }
  elementCopy(e: keyof Elements){
    const msg: Record<keyof Elements,string> = {
      fire:'Fire fuels courage, initiative and passion. When balanced, it inspires and protects.',
      air:'Air supports ideas, conversation and flexibility. It keeps the connection curious.',
      water:'Water brings empathy, intuition and emotional depth. It nurtures safety and care.',
      earth:'Earth grounds routines, reliability and commitment. It makes plans real.'
    };
    return msg[e];
  }

  /* misc */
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
  pieBg(){
    const e = this.elements();
    const p1 = e.fire, p2 = p1 + e.air, p3 = p2 + e.water;
    return `conic-gradient(#f43f5e 0 ${p1}%, #3b82f6 ${p1}% ${p2}%, #0ea5e9 ${p2}% ${p3}%, #22c55e ${p3}% 100%)`;
  }
  /** ===== Compatibility shims so old template calls keep working ===== **/

// allow (click)="openAspectDetail(a.key, a.label)"
openAspectDetail(key: AspectKey, _label?: string){
  this.detailType.set('aspect');
  const idx = this.aspectList.findIndex(a => a.key === key);
  this.showModal.set(true);
  setTimeout(()=>this.scrollToIdx(Math.max(0, idx)), 30);
}

// used by (click)="clickPie()"
clickPie(){
  this.detailType.set('element');
  this.showModal.set(true);
  setTimeout(()=>this.scrollToIdx(0), 30);
}

// used by (click)="shareResults()"
shareResults(){
  const title = 'Cosmic Compatibility Match';
  const text  = `Our cosmic match: ${this.score()}% — via SohumAstroAI ✨`;
  const url   = location.href;
  (async () => {
    try{
      if ((navigator as any).share) await (navigator as any).share({ title, text, url });
      else {
        await navigator.clipboard.writeText(`${title}\n${text}\n${url}`);
        alert('Copied to clipboard! Share anywhere ✨');
      }
    } catch {/* ignore */ }
  })();
}

// used by (click)="downloadPdf()"
downloadPdf(){ window.print(); }

// let templates keep using *ngFor="let _ of modalSlides"
get modalSlides(){ return this.currentSlides(); }

// ring value shown in some older templates
detailValue(): number {
  if (this.detailType()==='aspect')   return this.aspects()[this.detailAspectKey()];
  if (this.detailType()==='element')  return this.elements()[this.detailElementKey()];
  if (this.detailType()==='modality'){
    const idx = this.slideIndex();
    const key = this.modalityKeys[idx] ?? 'cardinal';
    return this.emModalityPct(key);
  }
  const o = this.overlaps()[this.slideIndex()];
  return o ? o.overlap : 0;
}

// long description line under aspect title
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

// bullets at bottom of the modal
modalGuidance(): string[] {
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
  if (this.detailType()==='modality'){
    const m = this.modalityKeys[this.slideIndex()] ?? 'cardinal';
    const name = m[0].toUpperCase()+m.slice(1);
    return [
      `${name}: pick one micro-goal that matches this mode`,
      'Balance routine with play this week',
      'Keep planning light and flexible'
    ];
  }
  return [];
}

}
