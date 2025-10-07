import {
  Component, ElementRef, ViewChild, Input, AfterViewInit, OnDestroy,
  Renderer2, ChangeDetectionStrategy, ViewEncapsulation, Inject, PLATFORM_ID
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';

@Component({
  selector: 'app-background-effects',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './background-effects.component.html',
  styleUrls: ['./background-effects.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None, // dynamic children need global styles
  host: { class: 'cosmic-bg-host' }
})
export class BackgroundEffectsComponent implements AfterViewInit, OnDestroy {
  // density controls
  @Input() enabled = true;
  @Input() nodes = 24;
  @Input() connections = 18;
  @Input() planets = 6;
  @Input() asteroids = 12;
  @Input() stars = 120;

  // NEW: special bodies
  @Input() saturns = 1;   // how many Saturns (with rings)
  @Input() comets  = 2;   // how many comets (fast streaks)

  // big-planet controls
  @Input() giantPlanets = 3;
  @Input() giantMin = 26;
  @Input() giantMax = 40;

  @ViewChild('aiNetwork', { static: true }) aiNetworkRef!: ElementRef<HTMLDivElement>;
  @ViewChild('stardust', { static: true }) stardustRef!: ElementRef<HTMLDivElement>;

  private createdEls: HTMLElement[] = [];
  private prefersReducedMotion = false;

  constructor(
    private r2: Renderer2,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  ngAfterViewInit(): void {
    if (!this.enabled || !isPlatformBrowser(this.platformId)) return;

    this.ensureKeyframes();

    const mql = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    this.prefersReducedMotion = !!mql?.matches;
    const f = this.prefersReducedMotion ? 0.4 : 1;

    this.createAINetwork(
      Math.round(this.nodes * f),
      Math.round(this.connections * f),
      Math.round(this.planets * f),
      Math.round(this.asteroids * f),
      Math.round(this.saturns * f),
      Math.round(this.comets * f)
    );
    this.createStardust(Math.round(this.stars * f));
  }

  ngOnDestroy(): void {
    for (const el of this.createdEls) {
      try { this.r2.removeChild(el.parentElement, el); } catch {}
    }
    this.createdEls = [];
  }

  // --- helpers ---
  private randPct(): string { return (Math.random() * 100).toFixed(4) + '%'; }
  private rand(min: number, max: number): number { return Math.random() * (max - min) + min; }

  private ensureKeyframes() {
    if (document.getElementById('cosmic-keyframes')) return;
    const style = this.r2.createElement('style');
    this.r2.setAttribute(style, 'id', 'cosmic-keyframes');
    (style as HTMLStyleElement).textContent = `
      @keyframes planetOrbit {
        0% { transform: translate3d(0,0,0) rotate(0); }
        25% { transform: translate3d(100px,-50px,0) rotate(90deg); }
        50% { transform: translate3d(0,-100px,0) rotate(180deg); }
        75% { transform: translate3d(-100px,-50px,0) rotate(270deg); }
        100% { transform: translate3d(0,0,0) rotate(360deg); }
      }
      @keyframes asteroidFly {
        0% { transform: translate3d(-100px,100vh,0) rotate(0); opacity: 0; }
        10% { opacity: 1; }
        90% { opacity: 1; }
        100% { transform: translate3d(100vw,-100px,0) rotate(360deg); opacity: 0; }
      }
      @keyframes cometFly {
        0% { transform: translate3d(-12vw, 110vh, 0) rotate(0); opacity: 0; }
        10% { opacity: 1; }
        90% { opacity: 1; }
        100% { transform: translate3d(112vw, -12vh, 0) rotate(0); opacity: 0; }
      }
      @keyframes ringSpin { 0% { transform: rotate(0); } 100% { transform: rotate(360deg); } }
      @keyframes pulse { 0%,100% { opacity:.3; transform:scale(1);} 50% { opacity:1; transform:scale(1.5);} }
      @keyframes flow  { 0%{opacity:0;} 50%{opacity:.85;} 100%{opacity:0;} }
      @keyframes twinkle { 0%,100% { opacity:.3; } 50% { opacity:1; } }
    `;
    this.r2.appendChild(document.head, style);
  }

  private createAINetwork(
    nodes: number,
    connections: number,
    planets: number,
    asteroids: number,
    saturns: number,
    comets: number
  ) {
    const network = this.aiNetworkRef?.nativeElement;
    if (!network) return;

    // NODES
    for (let i = 0; i < nodes; i++) {
      const node = this.r2.createElement('div');
      this.r2.addClass(node, 'neural-node');
      this.r2.setStyle(node, 'position', 'absolute');
      this.r2.setStyle(node, 'left', this.randPct());
      this.r2.setStyle(node, 'top', this.randPct());
      this.r2.setStyle(node, 'width', '4px');
      this.r2.setStyle(node, 'height', '4px');
      this.r2.setStyle(node, 'borderRadius', '50%');
      this.r2.setStyle(node, 'background', '#9dd1ff');
      this.r2.setStyle(node, 'animation', 'pulse 2s infinite');
      this.r2.appendChild(network, node);
      this.createdEls.push(node);
    }

    // CONNECTIONS
    for (let i = 0; i < connections; i++) {
      const line = this.r2.createElement('div');
      this.r2.addClass(line, 'neural-connection');
      this.r2.setStyle(line, 'position', 'absolute');
      this.r2.setStyle(line, 'left', this.randPct());
      this.r2.setStyle(line, 'top', this.randPct());
      this.r2.setStyle(line, 'width', this.rand(50, 250).toFixed(0) + 'px');
      this.r2.setStyle(line, 'height', '1px');
      this.r2.setStyle(line, 'background', 'linear-gradient(90deg,transparent,rgba(157,209,255,.9),transparent)');
      this.r2.setStyle(line, 'transform', `rotate(${this.rand(0, 360).toFixed(2)}deg)`);
      this.r2.setStyle(line, 'animation', 'flow 3s infinite');
      this.r2.appendChild(network, line);
      this.createdEls.push(line);
    }

    // PLANETS (with giants)
    const palette = [
      { bg: 'radial-gradient(circle, #ff6b6b, #ff4757)', glow: '0 0 28px rgba(255,107,107,.75)' },
      { bg: 'radial-gradient(circle, #4ecdc4, #26d0ce)', glow: '0 0 32px rgba(78,205,196,.75)' },
      { bg: 'radial-gradient(circle, #f9ca24, #f0932b)', glow: '0 0 24px rgba(249,202,36,.75)' },
    ];
    const giantCount = Math.min(this.giantPlanets, planets);
    const giantSet = new Set<number>();
    while (giantSet.size < giantCount) giantSet.add(Math.floor(this.rand(0, planets)));

    for (let i = 0; i < planets; i++) {
      const theme = palette[i % 3];
      const p = this.r2.createElement('div');

      const base = (i % 3) === 1 ? 12 : ((i % 3) === 0 ? 8 : 6);
      const isGiant = giantSet.has(i);
      const size = isGiant ? this.rand(this.giantMin, this.giantMax) : base;

      this.r2.addClass(p, 'cosmic-planet');
      if (isGiant) this.r2.addClass(p, 'planet-giant');

      this.r2.setStyle(p, 'position', 'absolute');
      this.r2.setStyle(p, 'left', this.rand(10, 90).toFixed(2) + '%');
      this.r2.setStyle(p, 'top',  this.rand(10, 90).toFixed(2) + '%');
      this.r2.setStyle(p, 'width',  size + 'px');
      this.r2.setStyle(p, 'height', size + 'px');
      this.r2.setStyle(p, 'borderRadius', '50%');
      this.r2.setStyle(p, 'background', theme.bg);
      this.r2.setStyle(p, 'boxShadow', theme.glow);
      this.r2.setStyle(p, 'mixBlendMode', 'screen');

      const orbitSec = (isGiant ? this.rand(22, 32) : this.rand(16, 24)).toFixed(1);
      this.r2.setStyle(p, 'animation', `planetOrbit ${orbitSec}s linear infinite`);

      this.r2.appendChild(network, p);
      this.createdEls.push(p);
    }

    // NEW: SATURNS (core + ring)
    for (let i = 0; i < saturns; i++) {
      const sat = this.r2.createElement('div');
      this.r2.addClass(sat, 'saturn');
      const coreSize = this.rand(18, 26);

      // container position/orbit
      this.r2.setStyle(sat, 'position', 'absolute');
      this.r2.setStyle(sat, 'left', this.rand(10, 90).toFixed(2) + '%');
      this.r2.setStyle(sat, 'top',  this.rand(10, 90).toFixed(2) + '%');
      this.r2.setStyle(sat, 'width',  coreSize + 'px');
      this.r2.setStyle(sat, 'height', coreSize + 'px');
      this.r2.setStyle(sat, 'borderRadius', '50%');
      this.r2.setStyle(sat, 'mixBlendMode', 'screen');
      this.r2.setStyle(sat, 'animation', `planetOrbit ${this.rand(20, 30).toFixed(1)}s linear infinite`);

      // ring (behind core)
      const ring = this.r2.createElement('div');
      const ringW = coreSize * 2.2;
      const ringH = Math.max(6, coreSize * 0.45);
      this.r2.setStyle(ring, 'position', 'absolute');
      this.r2.setStyle(ring, 'left', `calc(50% - ${ringW / 2}px)`);
      this.r2.setStyle(ring, 'top',  `calc(50% - ${ringH / 2}px)`);
      this.r2.setStyle(ring, 'width',  ringW + 'px');
      this.r2.setStyle(ring, 'height', ringH + 'px');
      this.r2.setStyle(ring, 'borderRadius', '999px');
      this.r2.setStyle(ring, 'background', 'linear-gradient(90deg, rgba(255,255,255,.15), rgba(255,255,255,.65), rgba(255,255,255,.15))');
      this.r2.setStyle(ring, 'filter', 'blur(0.2px)');
      this.r2.setStyle(ring, 'transform', `rotate(${this.rand(-25, 35).toFixed(1)}deg)`);
      this.r2.setStyle(ring, 'animation', `ringSpin ${this.rand(10, 18).toFixed(1)}s linear infinite`);

      // core (on top)
      const core = this.r2.createElement('div');
      this.r2.setStyle(core, 'position', 'absolute');
      this.r2.setStyle(core, 'left', '0'); this.r2.setStyle(core, 'top', '0');
      this.r2.setStyle(core, 'width',  '100%'); this.r2.setStyle(core, 'height', '100%');
      this.r2.setStyle(core, 'borderRadius', '50%');
      this.r2.setStyle(core, 'background', 'radial-gradient(circle at 40% 40%, #f7d774, #d89b3a)');
      this.r2.setStyle(core, 'boxShadow', '0 0 22px rgba(247, 215, 116, .6)');

      this.r2.appendChild(sat, ring); // ring under core
      this.r2.appendChild(sat, core);
      this.r2.appendChild(network, sat);
      this.createdEls.push(sat, ring, core);
    }

    // NEW: COMETS (head + tail, fast path)
    for (let i = 0; i < comets; i++) {
      const comet = this.r2.createElement('div');
      this.r2.addClass(comet, 'comet');

      // container: start near bottom-left; motion is via keyframes
      this.r2.setStyle(comet, 'position', 'absolute');
      this.r2.setStyle(comet, 'left', this.rand(0, 15).toFixed(2) + 'vw');  // randomize a bit
      this.r2.setStyle(comet, 'top',  this.rand(80, 100).toFixed(2) + 'vh');
      this.r2.setStyle(comet, 'animation', `cometFly ${this.rand(8, 14).toFixed(1)}s linear infinite`);
      this.r2.setStyle(comet, 'animationDelay', this.rand(0, 8).toFixed(1) + 's');
      this.r2.setStyle(comet, 'mixBlendMode', 'screen');

      // head
      const head = this.r2.createElement('div');
      const headSize = this.rand(3, 5);
      this.r2.setStyle(head, 'position', 'absolute');
      this.r2.setStyle(head, 'left', '0'); this.r2.setStyle(head, 'top', '0');
      this.r2.setStyle(head, 'width', headSize + 'px');
      this.r2.setStyle(head, 'height', headSize + 'px');
      this.r2.setStyle(head, 'borderRadius', '50%');
      this.r2.setStyle(head, 'background', '#fff');
      this.r2.setStyle(head, 'boxShadow', '0 0 16px rgba(255,255,255,.9), 0 0 32px rgba(120,200,255,.6)');

      // tail
      const tail = this.r2.createElement('div');
      const tailLen = this.rand(45, 80);
      this.r2.setStyle(tail, 'position', 'absolute');
      this.r2.setStyle(tail, 'left', `-${tailLen}px`);
      this.r2.setStyle(tail, 'top', '0');
      this.r2.setStyle(tail, 'width', tailLen + 'px');
      this.r2.setStyle(tail, 'height', '4px');
      this.r2.setStyle(tail, 'borderRadius', '4px');
      this.r2.setStyle(tail, 'background', 'linear-gradient(90deg, rgba(255,255,255,.0), rgba(180,220,255,.65), rgba(255,255,255,.95))');
      this.r2.setStyle(tail, 'filter', 'blur(0.3px)');

      this.r2.appendChild(comet, tail);
      this.r2.appendChild(comet, head);
      this.r2.appendChild(network, comet);
      this.createdEls.push(comet, head, tail);
    }

    // ASTEROIDS
    for (let i = 0; i < asteroids; i++) {
      const a = this.r2.createElement('div');
      this.r2.addClass(a, 'asteroid');
      this.r2.setStyle(a, 'position', 'absolute');
      this.r2.setStyle(a, 'left', this.randPct());
      this.r2.setStyle(a, 'top', this.randPct());
      this.r2.setStyle(a, 'width', '3px');
      this.r2.setStyle(a, 'height', '3px');
      this.r2.setStyle(a, 'borderRadius', '50%');
      this.r2.setStyle(a, 'background', '#ddd');
      this.r2.setStyle(a, 'animation', `asteroidFly ${this.rand(6, 10).toFixed(1)}s linear infinite`);
      this.r2.appendChild(network, a);
      this.createdEls.push(a);
    }
  }

  private createStardust(count: number) {
    const layer = this.stardustRef?.nativeElement;
    if (!layer) return;

    for (let i = 0; i < count; i++) {
      const s = this.r2.createElement('div');
      this.r2.addClass(s, 'star');
      this.r2.setStyle(s, 'position', 'absolute');
      this.r2.setStyle(s, 'left', this.randPct());
      this.r2.setStyle(s, 'top', this.randPct());
      this.r2.setStyle(s, 'width', '2px');
      this.r2.setStyle(s, 'height', '2px');
      this.r2.setStyle(s, 'borderRadius', '50%');
      this.r2.setStyle(s, 'background', 'rgba(255,255,255,.9)');
      this.r2.setStyle(s, 'animation', 'twinkle 3s infinite');
      this.r2.appendChild(layer, s);
      this.createdEls.push(s);
    }
  }
}
