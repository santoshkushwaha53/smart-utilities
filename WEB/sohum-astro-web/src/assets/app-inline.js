// ========= app-inline.js (safe, idempotent, no crashes) =========

// ---------- helpers ----------
function qs(sel, root = document) { return root.querySelector(sel); }
function qsa(sel, root = document) { return Array.from(root.querySelectorAll(sel)); }

function getOrCreateRoot(selector, tag = 'div', parent = document.body) {
  let el = qs(selector);
  if (!el) {
    try {
      el = document.createElement(tag);
      if (selector.startsWith('#')) el.id = selector.slice(1);
      else if (selector.startsWith('.')) el.className = selector.slice(1);
      else return null;
      parent.appendChild(el);
    } catch { return null; }
  }
  return el;
}

function on(el, event, handler, opts) { if (el) el.addEventListener(event, handler, opts); }
function onceFlag(name, fn) { if (window[name]) return false; window[name] = true; try { fn(); } catch(e){console.error(e);} return true; }
const FX = { intervals: [], timeouts: [] };
function setSafeInterval(fn, ms){ const id=setInterval(fn,ms); FX.intervals.push(id); return id; }
function setSafeTimeout(fn, ms){ const id=setTimeout(fn,ms); FX.timeouts.push(id); return id; }
function clearFxTimers(){ FX.intervals.forEach(clearInterval); FX.timeouts.forEach(clearTimeout); FX.intervals.length=0; FX.timeouts.length=0; }

// ---------- effects (all guarded) ----------
function createCosmicParticles() {
  const particleContainer = document.body;
  if (!particleContainer) return;
  // add the keyframes once
  if (!qs('#kf-particle-twinkle')) {
    const style = document.createElement('style');
    style.id = 'kf-particle-twinkle';
    style.textContent = `
      @keyframes particle-twinkle {
        0% { opacity:0; transform:scale(0) rotate(0deg); }
        50%{ opacity:1; transform:scale(1) rotate(180deg); }
        100%{ opacity:0; transform:scale(0) rotate(360deg); }
      }
    `;
    document.head.appendChild(style);
  }
  setSafeInterval(() => {
    const p = document.createElement('div');
    p.style.cssText = `
      position: fixed; width: 2px; height: 2px;
      background: ${Math.random() > 0.5 ? '#14B8A6' : '#8B5CF6'};
      border-radius: 50%; top: ${Math.random()*100}vh; left: ${Math.random()*100}vw;
      opacity:0; pointer-events:none; z-index:1; animation: particle-twinkle 4s ease-out forwards;
    `;
    particleContainer.appendChild(p);
    setSafeTimeout(()=>p.remove(), 4200);
  }, 3000);
}

function createGlowingStars(selector = '#stars-root', count = 120) {
  const root = getOrCreateRoot(selector, 'div');
  if (!root) return;
  // avoid duplicating
  if (root.dataset.inited === '1') return;
  root.dataset.inited = '1';

  const frag = document.createDocumentFragment();
  for (let i=0;i<count;i++){
    const s = document.createElement('span');
    s.className = 'star';
    const x = Math.random()*100, y=Math.random()*100, size = Math.random()*2+1;
    s.style.cssText = `
      position:absolute; left:${x}vw; top:${y}vh; width:${size}px; height:${size}px;
      background:rgba(255,255,255,0.9); border-radius:50%; box-shadow:0 0 6px rgba(255,255,255,0.8);
    `;
    frag.appendChild(s);
  }
  root.appendChild(frag);
  root.style.cssText = 'position:fixed; inset:0; pointer-events:none; z-index:2;';
}

function createMeteor(selector = '#meteors-root') {
  const root = getOrCreateRoot(selector, 'div');
  if (!root) return;
  const m = document.createElement('div');
  m.className = 'meteor';
  const startTop = Math.random()*-20; // start above
  const startLeft = Math.random()*100;
  const dur = 1500 + Math.random()*1500;
  m.style.cssText = `
    position:fixed; top:${startTop}vh; left:${startLeft}vw;
    width:2px; height:2px; background:#fff; border-radius:50%;
    box-shadow: 0 0 8px rgba(255,255,255,0.9), 8px 0 12px rgba(20,184,166,0.6);
    transform: translate3d(0,0,0);
    animation: meteor-fall ${dur}ms linear forwards;
    pointer-events:none; z-index:3;
  `;
  if (!qs('#kf-meteor-fall')) {
    const style = document.createElement('style');
    style.id = 'kf-meteor-fall';
    style.textContent = `
      @keyframes meteor-fall {
        0% { transform: translate3d(0,0,0); opacity:1; }
        100% { transform: translate3d(40vw, 100vh, 0); opacity:0; }
      }
    `;
    document.head.appendChild(style);
  }
  root.appendChild(m);
  on(m, 'animationend', ()=> m.remove());
}

function createMeteorShower(selector = '#meteors-root') {
  getOrCreateRoot(selector, 'div');
  setSafeInterval(()=>{ if (Math.random() < 0.35) createMeteor(selector); }, 1200);
}

function createZodiacConstellations(selector = '#zodiac-root') {
  const layer = getOrCreateRoot(selector, 'div'); // using div groups, not SVG
  if (!layer) return;
  if (layer.dataset.inited === '1') return;
  layer.dataset.inited = '1';
  layer.style.cssText = 'position:fixed; inset:0; pointer-events:none; z-index:2;';

  const constellations = {
    aries: { pos:{top:'15%',left:'85%'}, stars:[[0,0,'b'],[25,15,'n'],[45,8,'d'],[35,-10,'n']], lines:[[0,1],[1,2],[1,3]] },
    taurus:{ pos:{top:'25%',right:'15%'}, stars:[[0,0,'b'],[-20,12,'n'],[-35,25,'d'],[-15,30,'n'],[10,20,'d']], lines:[[0,1],[1,2],[1,3],[0,4]] },
    // … you can keep adding others; the code is defensive
  };

  Object.values(constellations).forEach(c=>{
    const g = document.createElement('div');
    g.className = 'constellation-group';
    g.style.cssText = `
      position:absolute;
      ${c.pos.top?`top:${c.pos.top};`:''}
      ${c.pos.bottom?`bottom:${c.pos.bottom};`:''}
      ${c.pos.left?`left:${c.pos.left};`:''}
      ${c.pos.right?`right:${c.pos.right};`:''}
    `;
    c.stars.forEach(([x,y,br])=>{
      const s = document.createElement('div');
      const size = br==='b'?3.5:br==='n'?2.5:1.8;
      s.style.cssText = `
        position:absolute; left:${x}px; top:${y}px; width:${size}px; height:${size}px;
        background:#fff; border-radius:50%; opacity:0.9; box-shadow:0 0 6px rgba(255,255,255,0.8);
      `;
      g.appendChild(s);
    });
    c.lines?.forEach(([i,j])=>{
      const [x1,y1] = c.stars[i];
      const [x2,y2] = c.stars[j];
      const dx=x2-x1, dy=y2-y1;
      const dist=Math.sqrt(dx*dx+dy*dy);
      const ang=Math.atan2(dy,dx)*180/Math.PI;
      const l = document.createElement('div');
      l.style.cssText = `
        position:absolute; left:${x1}px; top:${y1}px; width:${dist}px; height:1px;
        background:linear-gradient(to right, rgba(255,255,255,.5), rgba(255,255,255,.1));
        transform-origin:left center; transform:rotate(${ang}deg);
      `;
      g.appendChild(l);
    });
    layer.appendChild(g);
  });
}

// ---------- UI bindings (all guarded) ----------
function bindParallax() {
  const planets = qsa('.parallax-planet');
  const wheel = qs('.zodiac-wheel');
  if (planets.length===0 && !wheel) return;
  on(window, 'scroll', ()=>{
    const sc = window.pageYOffset || document.documentElement.scrollTop || 0;
    planets.forEach((el, i)=>{ const speed = 0.5 + (i*0.2); el.style.transform = `translateY(${sc*speed}px)`; });
    if (wheel) wheel.style.transform = `translate(-50%, -50%) rotate(${sc*0.1}deg)`;
  });
}

function bindIntersectionReveal(){
  const sections = qsa('.section');
  if (sections.length===0) return;
  const obs = new IntersectionObserver((entries)=>{
    entries.forEach(e=>{
      if (e.isIntersecting){
        e.target.style.opacity = '1';
        e.target.style.transform = 'translateY(0)';
      }
    });
  }, {threshold:0.1, rootMargin:'0px 0px -50px 0px'});
  sections.forEach(s=>{
    s.style.opacity='0'; s.style.transform='translateY(50px)'; s.style.transition='all .8s ease-out';
    obs.observe(s);
  });
}

function bindNavbar(){
  const navbar = qs('.navbar');
  const toggle = qs('#nav-toggle');
  const menu = qs('#nav-menu');
  const links = qsa('.nav-link');

  on(toggle, 'click', ()=>{
    toggle.classList.toggle('active');
    if (menu) menu.classList.toggle('active');
  });
  links.forEach(a=>{
    on(a, 'click', ()=>{
      if (toggle) toggle.classList.remove('active');
      if (menu) menu.classList.remove('active');
    });
  });
  on(window, 'scroll', ()=>{
    if (!navbar) return;
    if (window.scrollY > 100) navbar.classList.add('scrolled');
    else navbar.classList.remove('scrolled');
  });
}

function bindSmoothAnchors(){
  qsa('a[href^="#"]').forEach(a=>{
    on(a,'click', (e)=>{
      const href = a.getAttribute('href');
      if (!href) return;
      const target = qs(href);
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({behavior:'smooth', block:'start'});
    });
  });
}

// PRICING (defensive)
function bindPricing(){
  const pills = qsa('.toggle-pill');
  const cards = qsa('.pricing-card');
  if (pills.length===0 || cards.length===0) return;
  const pricingData = {
    weekly:  { free:{amount:'$0', period:'forever'}, weekly:{amount:'$2.99', period:'/week'},  monthly:{amount:'$7.99', period:'/month'}, yearly:{amount:'$59', period:'/year'} },
    monthly: { free:{amount:'$0', period:'forever'}, weekly:{amount:'$2.99', period:'/week'},  monthly:{amount:'$7.99', period:'/month'}, yearly:{amount:'$59', period:'/year'} },
    yearly:  { free:{amount:'$0', period:'forever'}, weekly:{amount:'$2.99', period:'/week'},  monthly:{amount:'$7.99', period:'/month'}, yearly:{amount:'$59', period:'/year', highlight:true} }
  };
  function sparkle(el){
    if (!el) return;
    for (let i=0;i<6;i++){
      const s=document.createElement('div');
      s.style.cssText=`
        position:absolute;width:3px;height:3px;background:var(--teal);border-radius:50%;
        pointer-events:none;z-index:9999;left:${el.offsetLeft+el.offsetWidth/2}px;top:${el.offsetTop+el.offsetHeight/2}px;
        animation:pill-sparkle-burst 1s ease-out forwards;
      `;
      const ang=(i/6)*Math.PI*2, dist=30;
      s.style.setProperty('--end-x', (Math.cos(ang)*dist)+'px');
      s.style.setProperty('--end-y', (Math.sin(ang)*dist)+'px');
      document.body.appendChild(s); setSafeTimeout(()=>s.remove(), 1000);
    }
    if (!qs('#kf-pill-sparkle')){
      const st=document.createElement('style'); st.id='kf-pill-sparkle';
      st.textContent=`@keyframes pill-sparkle-burst{0%{transform:translate(0,0) scale(1);opacity:1}100%{transform:translate(var(--end-x),var(--end-y)) scale(0);opacity:0}}`;
      document.head.appendChild(st);
    }
  }
  pills.forEach(p=>{
    on(p,'click', ()=>{
      pills.forEach(pp=>pp.classList.remove('active'));
      p.classList.add('active');
      const sel = p.dataset.period || 'monthly';
      cards.forEach(card=>{
        const plan = card.dataset.plan;
        const priceAmt = qs('.price-amount', card);
        const pricePer = qs('.price-period', card);
        const d = pricingData[sel]?.[plan];
        if (d && priceAmt && pricePer){
          priceAmt.textContent = d.amount;
          pricePer.textContent = d.period;
        }
        if (d?.highlight) {
          card.style.transform='scale(1.08)';
          card.style.borderColor='rgba(250,204,21,0.5)';
        } else if (card.classList.contains('popular')) {
          card.style.transform='scale(1.05)';
          card.style.borderColor='rgba(20,184,166,0.4)';
        } else {
          card.style.transform='scale(1)';
          card.style.borderColor='rgba(255,255,255,0.08)';
        }
      });
      sparkle(p);
    });
  });
}

// ---------- exported runner (call after Angular paints) ----------
window.runLegacyScripts = function () {
  onceFlag('__legacy_initialized__', () => {
    clearFxTimers();

    // visual effects (safe even if containers absent)
    createCosmicParticles();
    createGlowingStars('#stars-root', 140);
    createMeteorShower('#meteors-root');
    createZodiacConstellations('#zodiac-root');

    // UI bindings (only attach if elements exist)
    bindParallax();
    bindIntersectionReveal();
    bindNavbar();
    bindSmoothAnchors();
    bindPricing();
  });
};

// ========= end app-inline.js =========
