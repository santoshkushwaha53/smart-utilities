// src/app/pages/feature/feature.ts
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { Location } from '@angular/common';
import { SkyLayerComponent } from '../../shared/sky-layer/sky-layer.component';
import { SkyFxLayerComponent } from '../../shared/sky-fx/sky-fx.component';
type Spec = { metric: string; label: string; sub?: string };
type Mini = { icon: string; title: string; sub: string };
type Demo = { icon: string; title: string; sub: string };
type PlanRow = { feature: string; free: string; pro: string; elite: string }; // kept for type, unused

export type FeatureDef = {
  slug: string;
  title: string;
  subtitle: string;
  emoji?: string;
  heroIcon?: string;        // optional inline SVG
  heroFrom?: string;        // gradient start
  heroTo?: string;          // gradient end
  primaryCta?: { label: string; href: string };
  tags?: string[];
  points?: string[];        // “Why you’ll love it”
  specs?: Spec[];           // compact KPIs
  how?: string;             // paragraph
  inputs?: Mini[];          // small tiles
  demos?: Demo[];           // “See it in action”
  faq?: { q: string; a: string }[];
};

const FEATURE_DATA: Record<string, FeatureDef> = {
  // -------------------- CORE (existing) --------------------
  horoscope: {
    slug: 'horoscope',
    title: 'AI Horoscope',
    subtitle: 'Personalized daily, weekly & monthly guidance tuned to your unique sky.',
    emoji: '🔭',
    heroFrom: '#0a1a33',
    heroTo:   '#121c3a',
    primaryCta: { label: 'Try AI Horoscope', href: '/signin' },
    tags: ['Realtime ephemerides', 'Birth profile fusion', 'Clarity score', 'PDF snapshots (Pro)'],
    points: [
      'Mood & energy trendlines (day • week • month)',
      'Auspicious windows with clarity score',
      'Do/Don’t list aligned to transit tone',
      'Short mantra + color cue to harmonize your day',
    ],
    specs: [
      { metric: '3–5 themes', label: 'Daily focus', sub: 'Concise & actionable' },
      { metric: '24–72h', label: 'Accuracy window', sub: 'Continuously refreshed' },
      { metric: '< 400ms', label: 'Latency', sub: 'Edge-cached' },
    ],
    how: 'We merge NASA-grade ephemerides with your birth profile and our fine-tuned AI oracle to produce clear, timely guidance.',
    inputs: [
      { icon: '☀️', title: 'Solar cycle', sub: 'Vitality & drive' },
      { icon: '🌙', title: 'Lunar phase', sub: 'Mood & instincts' },
      { icon: '☿', title: 'Mercury', sub: 'Mind & messages' },
      { icon: '♀️', title: 'Venus', sub: 'Love & harmony' },
      { icon: '♂️', title: 'Mars', sub: 'Action & courage' },
    ],
    demos: [
      { icon: '🌅', title: 'Morning snapshot', sub: 'Confidence • Focus • Social vibe' },
      { icon: '🕒', title: 'Auspicious window', sub: '15:00–18:00 launch-friendly' },
      { icon: '🧘', title: 'Ritual cue', sub: '2-min breath + teal accent' },
    ],
    faq: [
      { q: 'How are scores computed?', a: 'Scores blend transit strength, natal resonance, and historical accuracy windows.' },
      { q: 'What if my timezone changes?', a: 'Windows auto-adjust to your device timezone.' },
    ],
  },

  compatibility: {
    slug: 'compatibility',
    title: 'Compatibility Radar',
    subtitle: 'Synastry insights powered by Moon & Venus with practical, kind guidance.',
    emoji: '💖',
    heroFrom: '#1c0f2a',
    heroTo:   '#0a1a33',
    primaryCta: { label: 'Check compatibility', href: '/signin' },
    tags: ['Synastry core', 'Moon/Venus lens', 'Conversation tips'],
    points: [
      'Top 5 harmony/strain aspects in plain English',
      'Live “vibe bar” for today & this week',
      'Do/Don’t talk points for dates & tough chats',
      'Green-flag & red-flag patterns called out gently',
    ],
    specs: [
      { metric: '⟂ / △ / ☌', label: 'Aspect engine', sub: 'Weighted by orb' },
      { metric: 'Live', label: 'Day/Week vibe', sub: 'Refreshes hourly' },
    ],
    how: 'We overlay two charts, weight fast-moving lights, and contextualize with relationship intent (friends, partner, work).',
    inputs: [
      { icon: '🌙', title: 'Moon ↔ Moon', sub: 'Emotional rhythm' },
      { icon: '♀️', title: 'Venus links', sub: 'Affection & tastes' },
      { icon: '☿', title: 'Mercury links', sub: 'Talk style' },
    ],
    demos: [
      { icon: '🟢', title: 'Harmony meter', sub: 'Warm & open' },
      { icon: '🗣️', title: 'Talk starters', sub: 'Kind, specific prompts' },
    ],
    faq: [{ q: 'Does it replace therapy?', a: 'No—use it as insight, not diagnosis or therapy.' }],
  },

  transit: {
    slug: 'transit',
    title: 'Transit Tracker',
    subtitle: 'Live planetary movements with clear impact notes and timing windows.',
    emoji: '🪐',
    heroFrom: '#0a1a33',
    heroTo:   '#081325',
    primaryCta: { label: 'Open Transit Timeline', href: '/signin' },
    tags: ['Live feed', 'Impact notes', 'Peak markers'],
    points: [
      'Per-planet cards with strength & tone',
      'Auto-generated “impact notes” you can skim',
      'Weekly arc with mini “peak” badges',
      'Launch/interview windows called out',
    ],
    specs: [
      { metric: 'Real-time', label: 'Refresh', sub: '1–5 min' },
      { metric: '12', label: 'Planets/points', sub: 'Sun..Pluto + Nodes' },
    ],
    how: 'We compute transits to your natal chart and summarize tone with a clarity score and suggested actions.',
    inputs: [
      { icon: '☀️', title: 'Sun', sub: 'Theme & visibility' },
      { icon: '♂️', title: 'Mars', sub: 'Push & urgency' },
      { icon: '♃', title: 'Jupiter', sub: 'Luck & growth' },
    ],
    demos: [
      { icon: '📈', title: 'Weekly arc', sub: 'Momentum curve' },
      { icon: '🚀', title: 'Launch slot', sub: 'Best window badge' },
    ],
    faq: [{ q: 'How exact is timing?', a: 'Peaks are ±30–90 min depending on body and location granularity.' }],
  },

  wellness: {
    slug: 'wellness',
    title: 'Wellness & Chakra',
    subtitle: 'Balance moods with breath, color rituals, and gentle movement—synced to the sky.',
    emoji: '🧘',
    heroFrom: '#0e1931',
    heroTo:   '#10223f',
    primaryCta: { label: 'Open Wellness', href: '/signin' },
    tags: ['Breath & color', 'Micro-rituals', 'Chakra cues'],
    points: [
      'Daily breath pattern & color cue',
      'Mini movements for tense transits',
      'Two-minute resets that actually fit meetings',
      'Gentle reminders when energy dips',
    ],
    specs: [
      { metric: '120s', label: 'Quick reset', sub: 'Audio & haptic' },
      { metric: '7', label: 'Chakra cues', sub: 'Tone-matched' },
    ],
    how: 'Transit tone → chakra mapping → micro-ritual kit with audio timing and optional color overlay.',
    inputs: [
      { icon: '💨', title: 'Breath', sub: 'Pace & holds' },
      { icon: '🎨', title: 'Color', sub: 'Tone overlay' },
      { icon: '🎧', title: 'Audio', sub: 'Soft guidance' },
    ],
    demos: [
      { icon: '🟣', title: 'Crown calm', sub: 'When mind overfires' },
      { icon: '🟢', title: 'Heart soften', sub: 'When Venus tense' },
    ],
    faq: [{ q: 'Medical advice?', a: 'No. Always follow your physician for medical concerns.' }],
  },

  career: {
    slug: 'career',
    title: 'Career & Money',
    subtitle: 'Timing windows, pitch days, and focus themes you can act on.',
    emoji: '💼',
    heroFrom: '#0b1b34',
    heroTo:   '#0f2742',
    primaryCta: { label: 'Find next window', href: '/signin' },
    tags: ['Pitch timing', 'Deep-work slots', 'Money days'],
    points: [
      'Best outreach windows with rationale',
      'Deep-work slots (avoid meetings!)',
      'Pitch tone tips (confident vs. warm)',
      'Budget & buy windows with caution flags',
    ],
    specs: [
      { metric: '⚡', label: 'Momentum pings', sub: 'Slack/email optional' },
      { metric: '↗︎', label: 'Clarity dots', sub: 'Faster skim' },
    ],
    how: 'We score transits relevant to career/money and surface actions you can schedule.',
    inputs: [
      { icon: '📞', title: 'Outreach', sub: 'Calls, emails' },
      { icon: '🧠', title: 'Deep work', sub: 'Blocks & sprints' },
      { icon: '💳', title: 'Spend/Save', sub: 'Cues & cautions' },
    ],
    demos: [
      { icon: '📆', title: 'Week planner', sub: 'Auto-slots' },
      { icon: '🧩', title: 'Tone tips', sub: 'Pitch phrasing' },
    ],
    faq: [],
  },

  oracle: {
    slug: 'oracle',
    title: 'Oracle Chat',
    subtitle: 'Ask anything—empathetic, wise answers backed by live sky context.',
    emoji: '🔮',
    heroFrom: '#0a1330',
    heroTo:   '#141e44',
    primaryCta: { label: 'Chat with Oracle', href: '/signin' },
    tags: ['Context-aware', 'Kind tone', 'Source snippets'],
    points: [
      'Understands your profile + today’s sky',
      'Explains “why” with short astro snippets',
      'Gentle nudges, never doom',
      'Saves favorite answers to your Library',
    ],
    specs: [
      { metric: '≈ 2s', label: 'First token', sub: 'Streaming' },
      { metric: 'Context', label: 'Live sky + profile' },
    ],
    how: 'Our assistant blends your profile, current transits, and your question to generate specific, kind guidance.',
    inputs: [
      { icon: '🗂️', title: 'Profile', sub: 'Birth data & prefs' },
      { icon: '🕰️', title: 'Now', sub: 'Live transits' },
      { icon: '✍️', title: 'Intent', sub: 'What you ask' },
    ],
    demos: [
      { icon: '💬', title: 'Actionable reply', sub: 'Steps + timing' },
      { icon: '⭐', title: 'Save to Library', sub: 'One tap' },
    ],
    faq: [{ q: 'Private?', a: 'Yes—your chats are encrypted at rest.' }],
  },

  // -------------------- NEW FEATURES --------------------
  'birth-chart': {
    slug: 'birth-chart',
    title: 'Birth Chart',
    subtitle: 'Precise natal wheel with houses, nakṣatras & aspects.',
    emoji: '♁',
    heroFrom: '#08172c',
    heroTo:   '#0e2342',
    primaryCta: { label: 'View My Chart', href: '/signin' },
    tags: ['Rāśi & Bhāva', 'Nakṣatras', 'Aspects & dignities'],
    points: [
      'Interactive wheel with hover tooltips',
      'House rulers, dispositors & yogas',
      'Nakṣatra & pada insights',
      'Interpretation cards by house & planet',
    ],
    specs: [
      { metric: '±1s', label: 'Time precision', sub: 'Ephemeris-grade' },
      { metric: '12', label: 'Houses', sub: 'Whole Sign / Placidus' },
      { metric: '27', label: 'Nakṣatras', sub: 'with padas' },
    ],
    how: 'We compute a high-precision natal chart and map strengths so themes are obvious at a glance.',
    inputs: [
      { icon: '🕰️', title: 'Birth time', sub: 'Exact helps' },
      { icon: '📍', title: 'Place', sub: 'Coordinates & TZ' },
      { icon: '📄', title: 'Notes', sub: 'Life context' },
    ],
    demos: [
      { icon: '🌀', title: 'Chart wheel', sub: 'Zoom & hover' },
      { icon: '📊', title: 'Strength bars', sub: 'Role-based shadbala' },
    ],
    faq: [{ q: 'No exact time?', a: 'We offer rectification hints and a “time window” mode.' }],
  },

  'palm-reading': {
    slug: 'palm-reading',
    title: 'Palm Reading',
    subtitle: 'Scan palm lines & mounts—AI explains in plain language.',
    emoji: '✋',
    heroFrom: '#0a1230',
    heroTo:   '#0d274c',
    primaryCta: { label: 'Scan My Palm', href: '/signin' },
    tags: ['On-device capture', 'Line clarity', 'Gentle guidance'],
    points: [
      'Life, Head, Heart, Fate lines',
      'Mount prominence & hand shape',
      'Soft guidance, not fortune-telling',
    ],
    specs: [
      { metric: 'Camera', label: 'Input', sub: 'On-device checks' },
      { metric: '~10s', label: 'Analysis', sub: 'Edge + cloud' },
    ],
    how: 'Guided framing → quality checks → AI decodes key markers & offers soft, practical notes.',
    inputs: [
      { icon: '📸', title: 'Capture', sub: 'Auto-crop' },
      { icon: '✨', title: 'Lines', sub: 'Detected markers' },
      { icon: '🧠', title: 'Notes', sub: 'Plain language' },
    ],
    demos: [
      { icon: '🖐️', title: 'Line map', sub: 'Overlay view' },
      { icon: '📝', title: 'Reading card', sub: 'Actionable tips' },
    ],
    faq: [{ q: 'Privacy?', a: 'You control deletion; images are never sold.' }],
  },

  // Renamed & expanded: Planet Positions → Celestial Positions
  'celestial-positions': {
    slug: 'celestial-positions',
    title: 'Celestial Positions',
    subtitle: 'Live positions of Sun, Moon, planets & nodes with house placement & visibility.',
    emoji: '🧭',
    heroFrom: '#081a34',
    heroTo:   '#0b2a4f',
    primaryCta: { label: 'See Now', href: '/signin' },
    tags: ['Longitudes', 'Houses', 'Visibility/Retro'],
    points: [
      'Realtime ecliptic longitudes (°) with signs',
      'House placement for your location/time',
      'Retrograde & combustion/visibility hints',
      'Node & Chiron support for deeper reads',
    ],
    specs: [
      { metric: 'Live', label: 'Ephemerides', sub: 'NASA-grade' },
      { metric: '<400ms', label: 'Latency', sub: 'Edge cached' },
    ],
    how: 'We resolve geocentric positions for Sun, Moon, classical & outer planets, plus nodes—then map them to your houses.',
    inputs: [
      { icon: '📍', title: 'Location', sub: 'TZ & coords' },
      { icon: '🕰️', title: 'Moment', sub: 'Now/Custom' },
      { icon: '🏠', title: 'Houses', sub: 'System of choice' },
    ],
    demos: [
      { icon: '🧭', title: 'Degree readout', sub: 'Exact longitudes' },
      { icon: '🏠', title: 'House cards', sub: 'Area-of-life focus' },
    ],
    faq: [{ q: 'Topocentric vs geocentric?', a: 'Default geocentric; topocentric is available in settings.' }],
  },

  'auspicious-times': {
    slug: 'auspicious-times',
    title: 'Auspicious Times',
    subtitle: 'Launch/meeting windows with clarity score & reason.',
    emoji: '⏱️',
    heroFrom: '#08152a',
    heroTo:   '#0a213d',
    primaryCta: { label: 'Find Window', href: '/signin' },
    tags: ['Clarity score', 'Local TZ', 'Reasons'],
    points: [
      'Clarity score 0–100 with rationale (e.g., “Mars+Sun strong”)',
      'Local timezone aware & DST safe',
      'Green/Amber/Red windows you can act on',
    ],
    specs: [
      { metric: '24–72h', label: 'Forecast', sub: 'Rolling' },
      { metric: '✓', label: 'Localised', sub: 'Auto-TZ' },
    ],
    how: 'We sweep the near-term sky for supportive patterns and label windows with tone and reasons.',
    inputs: [
      { icon: '🎯', title: 'Intent', sub: 'Launch/Interview/Health' },
      { icon: '📍', title: 'Place', sub: 'Auto or set' },
      { icon: '🗓️', title: 'Range', sub: 'Today/This week' },
    ],
    demos: [
      { icon: '🟢', title: '15:00–18:00', sub: 'Launch friendly' },
      { icon: '🟡', title: '11:30–13:00', sub: 'Stay flexible' },
    ],
    faq: [],
  },

  planner: {
    slug: 'planner',
    title: 'Cosmic Planner',
    subtitle: 'Your schedule with sign-aware nudges & tasks.',
    emoji: '🗓️',
    heroFrom: '#091a31',
    heroTo:   '#0c2749',
    primaryCta: { label: 'Plan My Week', href: '/signin' },
    tags: ['Nudges', 'Tasks', 'Calendar sync'],
    points: [
      'Auto-suggest tasks by transit tone',
      'Drag-drop cards & reminders',
      'Optional device calendar sync',
    ],
    specs: [
      { metric: 'Week', label: 'View', sub: 'Day/Week/Month' },
      { metric: 'Smart', label: 'Nudges', sub: 'Transit-aware' },
    ],
    how: 'We convert transits into suggestions and micro-deadlines that fit your routine.',
    inputs: [
      { icon: '🧠', title: 'Focus', sub: 'Deep-work cues' },
      { icon: '🤝', title: 'Outreach', sub: 'Best windows' },
      { icon: '🔔', title: 'Reminders', sub: 'Right moment' },
    ],
    demos: [
      { icon: '📅', title: 'Agenda', sub: 'Cosmic cues' },
      { icon: '🪄', title: 'Auto-slot', sub: 'Smart placement' },
    ],
    faq: [],
  },

  'sun-moon': {
    slug: 'sun-moon',
    title: 'Sun & Moon Transit',
    subtitle: 'Rise/set arcs, phases & your daily energy curve.',
    emoji: '🌞🌙',
    heroFrom: '#081a30',
    heroTo:   '#0f2a4a',
    primaryCta: { label: 'See Today', href: '/signin' },
    tags: ['Rise/Set', 'Phase', 'Widgets'],
    points: [
      'Sunrise/Sunset & Moonrise/Moonset',
      'Phase, visibility & sign',
      'Home & lock-screen widgets',
    ],
    specs: [
      { metric: 'Arc', label: 'Widget', sub: 'iPhone-style' },
      { metric: 'Live', label: 'Data', sub: 'Ephemeris' },
    ],
    how: 'Simple, readable tiles that make “today’s energy” obvious.',
    inputs: [
      { icon: '📍', title: 'Location', sub: 'Auto-TZ' },
      { icon: '🕒', title: 'Now', sub: 'Refreshes live' },
      { icon: '🌗', title: 'Phase', sub: 'Illumination' },
    ],
    demos: [
      { icon: '🌅', title: 'Sun arc', sub: 'Golden hour' },
      { icon: '🌔', title: 'Moon phase', sub: 'Tonight’s vibe' },
    ],
    faq: [],
  },

  tarot: {
    slug: 'tarot',
    title: 'Tarot Reading',
    subtitle: '3-card spread with upright/reversed meanings.',
    emoji: '🃏',
    heroFrom: '#0a1531',
    heroTo:   '#11254d',
    primaryCta: { label: 'Draw Cards', href: '/signin' },
    tags: ['3-card', 'Reversed', 'Shareable'],
    points: [
      'Past • Present • Potential spread',
      'Upright/reversed with concise meaning',
      'Shareable snapshot',
    ],
    specs: [
      { metric: '3', label: 'Cards', sub: 'Quick insights' },
      { metric: 'Auto', label: 'Explain', sub: 'Symbol → meaning' },
    ],
    how: 'Cinematic flip, then clear meaning + one actionable tip.',
    inputs: [
      { icon: '🪄', title: 'Shuffle', sub: 'Ground + breathe' },
      { icon: '🎴', title: 'Draw', sub: 'Reveal flow' },
      { icon: '💡', title: 'Insight', sub: 'Action step' },
    ],
    demos: [
      { icon: '🔁', title: 'Flip', sub: 'Smooth reveal' },
      { icon: '📤', title: 'Share', sub: 'Story-ready' },
    ],
    faq: [],
  },

  'ai-astrologer': {
    slug: 'ai-astrologer',
    title: 'AI Astrologer',
    subtitle: 'Chat with an empathetic oracle using real ephemerides.',
    emoji: '🤖🔯',
    heroFrom: '#08132a',
    heroTo:   '#0f2546',
    primaryCta: { label: 'Ask Now', href: '/signin' },
    tags: ['Live context', 'Tone aware', 'Safe-guarded'],
    points: [
      'Understands your birth profile',
      'Uses live transits & location',
      'Tone-aware, supportive replies',
    ],
    specs: [
      { metric: '<2s', label: 'Response', sub: 'Priority routing' },
      { metric: 'Safe', label: 'Guardrails', sub: 'Supportive' },
    ],
    how: 'We stream responses that blend the sky with your question—clear, kind, and specific.',
    inputs: [
      { icon: '🗂️', title: 'Profile', sub: 'Birth & prefs' },
      { icon: '🕰️', title: 'Now', sub: 'Current sky' },
      { icon: '🧭', title: 'Intent', sub: 'Your aim' },
    ],
    demos: [
      { icon: '💬', title: 'Oracle chat', sub: 'Cosmic but clear' },
      { icon: '📎', title: 'Context', sub: 'Birth-aware' },
    ],
    faq: [],
  },
};

@Component({
  selector: 'feature-page',
  standalone: true,
  imports: [CommonModule,SkyLayerComponent,SkyFxLayerComponent],
  templateUrl: './feature.html',
  styleUrls: ['./feature.scss'],
})
export class FeaturePage {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private location = inject(Location);

  // read slug from /feature/:slug
  private slug = signal<string>(this.route.snapshot.paramMap.get('slug')?.toLowerCase() ?? '');

  feature = computed<FeatureDef | null>(() => {
    const key = this.slug().toLowerCase();
    return FEATURE_DATA[key] ?? null;
  });

  all = Object.values(FEATURE_DATA);

  back() {
    const from = (history.state && history.state.from) as string | undefined;
    if (from === 'features') {
      this.router.navigate(['/'], { fragment: 'features' });
      return;
    }
    if (history.length > 1) {
      this.location.back();
    } else {
      this.router.navigate(['/']);
    }
  }

  ngOnInit() {
    // Force top in case global scroll restoration hasn’t fired yet.
    queueMicrotask(() =>
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
    );
  }
}
