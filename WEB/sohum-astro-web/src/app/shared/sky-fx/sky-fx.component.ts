import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'sky-fx-layer',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="fx-wrap" aria-hidden="true">
      <!-- Comets (fast, bright tails) -->
      <div class="comet" style="--delay:0s;   --y:18%;  --rot:-12deg;"></div>
      <div class="comet" style="--delay:4s;   --y:42%;  --rot:-8deg;"></div>
      <div class="comet" style="--delay:8.5s; --y:65%;  --rot:-16deg;"></div>

      <!-- Asteroids (slower, rocky + occasional impact flash) -->
      <div class="asteroid" style="--delay:2.3s; --y:30%; --size:26px;"></div>
      <div class="asteroid" style="--delay:6.1s; --y:58%; --size:22px;"></div>
      <div class="asteroid" style="--delay:11.4s;--y:73%; --size:28px;"></div>

      <!-- Impact flashes timed to some passes -->
      <div class="impact" style="--delay:2.9s;  --x:62%; --y:36%;"></div>
      <div class="impact" style="--delay:7.0s;  --x:38%; --y:64%;"></div>
      <div class="impact" style="--delay:12.0s; --x:72%; --y:48%;"></div>
    </div>
  `,
  styles: [`
/* Wrapper sits ABOVE the sheet but never blocks clicks */
.fx-wrap{
  position: fixed; inset: 0; pointer-events: none; z-index: 3;
  overflow: hidden;
}

/* ========== COMETS ========== */
.comet{
  position: absolute;
  top: var(--y, 50%);
  left: -20%;
  width: 6px; height: 6px; border-radius: 50%;
  background: #fff;
  filter: drop-shadow(0 0 6px rgba(160,230,255,.95)) drop-shadow(0 0 16px rgba(160,230,255,.6));
  transform: translateY(-50%) rotate(var(--rot, -10deg));
  animation: comet-fly 9s linear infinite;
  animation-delay: var(--delay, 0s);
}
.comet::before{
  content:"";
  position: absolute; right: 3px; top: 50%; transform: translateY(-50%);
  width: 160px; height: 2px; border-radius: 2px;
  background: linear-gradient(90deg, rgba(160,230,255,.9), rgba(160,230,255,.25) 30%, transparent);
  filter: blur(0.6px);
}
@keyframes comet-fly{
  0%   { left:-25%; opacity:0; }
  5%   { opacity:1; }
  70%  { opacity:.95; }
  100% { left:125%; opacity:0; }
}

/* ========== ASTEROIDS ========== */
.asteroid{
  position:absolute;
  top: var(--y, 60%); left:-15%;
  width: var(--size, 24px); height: var(--size, 24px);
  border-radius: 50%;
  background:
    radial-gradient(circle at 35% 35%, #c9b089 0 38%, #9c825c 39% 60%, #6f5a3d 61% 100%);
  box-shadow: inset -6px -6px 12px rgba(0,0,0,.25), 0 0 18px rgba(255,214,150,.15);
  filter: blur(.2px);
  transform: translateY(-50%) rotate(0deg);
  animation:
    asteroid-fly 12s cubic-bezier(.35,.02,.25,1) infinite,
    asteroid-roll 12s linear infinite;
  animation-delay: var(--delay, 0s), var(--delay, 0s);
}
@keyframes asteroid-fly{
  0%   { left:-18%;   opacity:0; }
  6%   { opacity: .95; }
  80%  { opacity: .95; }
  100% { left:120%;  opacity:0; }
}
@keyframes asteroid-roll{
  0%   { transform: translateY(-50%) rotate(0deg); }
  100% { transform: translateY(-50%) rotate(540deg); }
}

/* ========== IMPACT FLASH (brief ring + glow) ========== */
.impact{
  position:absolute;
  top: var(--y, 50%); left: var(--x, 50%);
  width: 6px; height: 6px; border-radius: 50%;
  background: radial-gradient(circle, rgba(255,245,210,.95) 0 30%, rgba(255,220,120,.5) 31% 60%, transparent 61%);
  opacity:0; transform: translate(-50%,-50%) scale(.2);
  mix-blend-mode: screen;
  animation: impact-pop 12s ease-in-out infinite;
  animation-delay: var(--delay, 0s);
}
@keyframes impact-pop{
  0%, 35% { opacity:0; transform: translate(-50%,-50%) scale(.2); filter: blur(0); }
  36%    { opacity:.95; transform: translate(-50%,-50%) scale(1); filter: blur(0.5px); }
  42%    { opacity:.55; transform: translate(-50%,-50%) scale(2.4); filter: blur(1.2px); }
  46%    { opacity:0;   transform: translate(-50%,-50%) scale(3); }
}

/* Reduce motion for users who prefer it */
@media (prefers-reduced-motion: reduce){
  .comet, .asteroid, .impact{ animation: none !important; opacity: .2; }
}
  `]
})
export class SkyFxLayerComponent {}
