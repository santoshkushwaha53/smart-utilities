import { CommonModule } from "@angular/common";
import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { toShareableMp4 } from "../../../../services/media/media-encode";
import { RouterModule } from "@angular/router";

type AssetType = "image" | "video" | "color";
type MotionPreset =
  | "none"
  | "zoom-in"
  | "zoom-out"
  | "pan-left"
  | "pan-right"
  | "float"
  | "shake"
  | "bounce"
  | "slide-in-left"
  | "slide-in-right"
  | "rotate-slow"
  | "breathe"
  | "camera-push";
type FitMode = "cover" | "contain";
type TextPos = "top" | "center" | "bottom";
type TextAnim = "fade" | "slide-up" | "typewriter" | "bounce";
type ParticleStyle = "none" | "sparkles" | "confetti" | "glitter" | "light-leak";
type TransitionStyle = "none" | "fade" | "slide-left" | "slide-right" | "zoom-burst";
type SceneCategory = "auto" | "portrait" | "animal" | "devotional" | "landscape" | "nature" | "kids" | "wedding" | "couple" | "product" | "cartoon" | "business";
type EnvEffect = "none" | "rain" | "snow" | "fog" | "dust" | "sun-rays" | "divine-particles" | "fire-glow" | "aura-pulse" | "floating-flowers" | "rain-petals";
type MicroMotion = "none" | "breathe" | "sway" | "heartbeat" | "nod" | "hair-drift";

interface SceneModel {
  id: string;
  type: AssetType;
  title: string;
  fileName: string;
  url: string;
  duration: number;
  caption: string;
  subcaption: string;
  bgColor: string;
  overlay: number;
  fit: FitMode;
  motion: MotionPreset;
  zoom: number;
  textPos: TextPos;
  transition: TransitionStyle;
  offsetX: number;
  offsetY: number;
  textAnim: TextAnim;
  particleOverlay: ParticleStyle;
  envEffect: EnvEffect;
  microMotion: MicroMotion;
  category: SceneCategory;
  templateTag?: string;
  imageEl?: HTMLImageElement;
  videoEl?: HTMLVideoElement;
  naturalWidth?: number;
  naturalHeight?: number;
}

interface VideoPreset {
  key: string;
  label: string;
  width: number;
  height: number;
}

interface AudioTrackModel {
  id: string;
  name: string;
  url: string;
  startAt: number;
  volume: number;
}

interface EndingTemplate {
  key: string;
  title: string;
  badge: string;
  desc: string;
}

interface DemoTemplateScene {
  type: AssetType;
  title: string;
  url: string;
  duration: number;
  caption: string;
  subcaption: string;
  bgColor: string;
  overlay: number;
  fit: FitMode;
  motion: MotionPreset;
  zoom: number;
  textPos: TextPos;
  transition: TransitionStyle;
  templateTag?: string;
}

interface DemoTemplateAudio {
  name: string;
  url: string;
  startAt: number;
  volume: number;
}

interface DemoTemplatePack {
  key: string;
  title: string;
  badge: string;
  desc: string;
  thumb: string;
  scenes: DemoTemplateScene[];
  audios: DemoTemplateAudio[];
}

@Component({
  standalone: true,
  selector: "app-animation-video-studio",
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./animation-video-studio.page.html",
  styleUrls: ["./animation-video-studio.page.scss"],
})
export class AnimationVideoStudioPage implements AfterViewInit, OnDestroy {
  @ViewChild("previewCanvas", { static: true })
  previewCanvasRef!: ElementRef<HTMLCanvasElement>;
currentDemoTemplateKey = "";
lastAddedEndingTemplateKey = "";
statusMessage = "";
statusType: "ok" | "info" = "info";
recentActionKey = "";
editorFeedback = "";

cardPulse = {
  starters: false,
  upload: false,
  endings: false,
  preview: false,
  timeline: false,
  editor: false,
  audio: false,
  export: false,
};

private statusTimer: ReturnType<typeof setTimeout> | null = null;
private actionTimer: ReturnType<typeof setTimeout> | null = null;
private editorTimer: ReturnType<typeof setTimeout> | null = null;
private pulseTimers: Partial<Record<keyof typeof this.cardPulse, ReturnType<typeof setTimeout>>> = {};
private endingTimer: ReturnType<typeof setTimeout> | null = null;

  /* ── Smart Scene AI ─────────────────────────────── */
  detecting = false;
  detectingSceneId = "";

  readonly actionPresets: {
    group: string; icon: string;
    actions: { key: string; label: string; motion: MotionPreset; envEffect: EnvEffect; particle: ParticleStyle; zoom: number; microMotion?: MicroMotion }[];
  }[] = [
    { group: "Animals", icon: "🐾", actions: [
        { key: "run",    label: "🏃 Run",    motion: "pan-right",    envEffect: "dust",   particle: "none",     zoom: 0.10 },
        { key: "gallop", label: "🐎 Gallop", motion: "shake",        envEffect: "dust",   particle: "none",     zoom: 0.08 },
        { key: "jump",   label: "↑ Jump",    motion: "bounce",       envEffect: "none",   particle: "none",     zoom: 0.10 },
        { key: "fly",    label: "🦅 Fly",    motion: "float",        envEffect: "none",   particle: "sparkles", zoom: 0.06 },
    ]},
    { group: "Humans", icon: "👤", actions: [
        { key: "talk",      label: "💬 Talk",      motion: "float",     envEffect: "none", particle: "none",     zoom: 0.04, microMotion: "sway" },
        { key: "wave",      label: "👋 Wave",      motion: "shake",     envEffect: "none", particle: "sparkles", zoom: 0.05 },
        { key: "celebrate", label: "🎉 Celebrate", motion: "bounce",    envEffect: "none", particle: "confetti", zoom: 0.07 },
        { key: "walk",      label: "🚶 Walk",      motion: "pan-right", envEffect: "none", particle: "none",     zoom: 0.06 },
        { key: "dance",     label: "💃 Dance",     motion: "shake",     envEffect: "none", particle: "confetti", zoom: 0.08 },
    ]},
    { group: "Devotional", icon: "🙏", actions: [
        { key: "divine-glow",      label: "✨ Divine Glow",  motion: "float",    envEffect: "aura-pulse",       particle: "sparkles", zoom: 0.04, microMotion: "heartbeat" },
        { key: "diya-flicker",     label: "🪔 Diya",         motion: "float",    envEffect: "fire-glow",        particle: "sparkles", zoom: 0.03 },
        { key: "float-flowers",    label: "🌸 Flowers",      motion: "zoom-in",  envEffect: "floating-flowers", particle: "sparkles", zoom: 0.04 },
        { key: "aura-pulse",       label: "💫 Aura Pulse",   motion: "breathe",  envEffect: "aura-pulse",       particle: "glitter",  zoom: 0.03, microMotion: "breathe" },
    ]},
    { group: "Kids", icon: "🧒", actions: [
        { key: "laugh",    label: "😂 Laugh", motion: "bounce",    envEffect: "none", particle: "confetti", zoom: 0.07 },
        { key: "clap",     label: "👏 Clap",  motion: "shake",     envEffect: "none", particle: "confetti", zoom: 0.06 },
        { key: "kids-run", label: "🏃 Run",   motion: "pan-right", envEffect: "none", particle: "none",     zoom: 0.08 },
    ]},
    { group: "Products", icon: "📦", actions: [
        { key: "spotlight",  label: "💡 Spotlight",  motion: "zoom-in",    envEffect: "none", particle: "glitter",  zoom: 0.08 },
        { key: "shine",      label: "✨ Shine",      motion: "rotate-slow", envEffect: "none", particle: "glitter",  zoom: 0.05 },
        { key: "bounce-cta", label: "📢 Bounce CTA", motion: "bounce",     envEffect: "none", particle: "sparkles", zoom: 0.07 },
    ]},
    { group: "Nature", icon: "🌿", actions: [
        { key: "water-flow", label: "💧 Water Flow",  motion: "pan-left",  envEffect: "fog",       particle: "none", zoom: 0.08 },
        { key: "sun-rise",   label: "🌅 Sun Rise",   motion: "zoom-out",  envEffect: "sun-rays",  particle: "none", zoom: 0.06 },
        { key: "rain-scene", label: "🌧 Rain",        motion: "float",     envEffect: "rain",      particle: "none", zoom: 0.04 },
        { key: "snow-scene", label: "❄ Snow",         motion: "float",     envEffect: "snow",      particle: "none", zoom: 0.04 },
    ]},
    { group: "Romantic", icon: "💕", actions: [
        { key: "romance", label: "❤ Romance",  motion: "float",   envEffect: "floating-flowers", particle: "sparkles", zoom: 0.05, microMotion: "breathe" },
        { key: "wedding", label: "💍 Wedding", motion: "zoom-in", envEffect: "rain-petals",      particle: "glitter",  zoom: 0.04 },
    ]},
  ];

  private readonly categoryPresetsMap: Record<string, {
    motion: MotionPreset; envEffect: EnvEffect; microMotion: MicroMotion;
    particleOverlay: ParticleStyle; zoom: number; overlay: number; bgColor: string;
  }> = {
    portrait:   { motion: "zoom-in",       envEffect: "none",             microMotion: "breathe",   particleOverlay: "glitter",   zoom: 0.05, overlay: 0.22, bgColor: "#0d1a2e" },
    animal:     { motion: "pan-right",     envEffect: "dust",             microMotion: "sway",      particleOverlay: "none",      zoom: 0.10, overlay: 0.20, bgColor: "#1a1000" },
    devotional: { motion: "float",         envEffect: "divine-particles", microMotion: "heartbeat", particleOverlay: "sparkles",  zoom: 0.04, overlay: 0.20, bgColor: "#2a1500" },
    landscape:  { motion: "pan-left",      envEffect: "sun-rays",         microMotion: "none",      particleOverlay: "none",      zoom: 0.08, overlay: 0.18, bgColor: "#061220" },
    nature:     { motion: "pan-left",      envEffect: "sun-rays",         microMotion: "sway",      particleOverlay: "none",      zoom: 0.07, overlay: 0.18, bgColor: "#061a10" },
    kids:       { motion: "bounce",        envEffect: "none",             microMotion: "none",      particleOverlay: "confetti",  zoom: 0.06, overlay: 0.22, bgColor: "#1a0a2e" },
    wedding:    { motion: "float",         envEffect: "floating-flowers", microMotion: "breathe",   particleOverlay: "sparkles",  zoom: 0.04, overlay: 0.18, bgColor: "#1a1000" },
    couple:     { motion: "float",         envEffect: "floating-flowers", microMotion: "breathe",   particleOverlay: "sparkles",  zoom: 0.05, overlay: 0.20, bgColor: "#0f0a2e" },
    product:    { motion: "zoom-in",       envEffect: "none",             microMotion: "none",      particleOverlay: "glitter",   zoom: 0.08, overlay: 0.24, bgColor: "#0b1220" },
    cartoon:    { motion: "bounce",        envEffect: "none",             microMotion: "none",      particleOverlay: "confetti",  zoom: 0.06, overlay: 0.20, bgColor: "#14003a" },
    business:   { motion: "slide-in-left", envEffect: "none",             microMotion: "none",      particleOverlay: "none",      zoom: 0.04, overlay: 0.26, bgColor: "#0a1428" },
    auto:       { motion: "zoom-in",       envEffect: "none",             microMotion: "none",      particleOverlay: "sparkles",  zoom: 0.06, overlay: 0.22, bgColor: "#0b1220" },
  };

  readonly sceneCategories: { id: SceneCategory; label: string; icon: string }[] = [
    { id: "auto",       label: "Auto",       icon: "✨" },
    { id: "portrait",   label: "Portrait",   icon: "🧑" },
    { id: "animal",     label: "Animal",     icon: "🐾" },
    { id: "devotional", label: "Devotional", icon: "🙏" },
    { id: "landscape",  label: "Landscape",  icon: "🏔" },
    { id: "nature",     label: "Nature",     icon: "🌿" },
    { id: "kids",       label: "Kids",       icon: "🧒" },
    { id: "wedding",    label: "Wedding",    icon: "💍" },
    { id: "couple",     label: "Couple",     icon: "💕" },
    { id: "product",    label: "Product",    icon: "📦" },
    { id: "cartoon",    label: "Cartoon",    icon: "🎨" },
    { id: "business",   label: "Business",   icon: "💼" },
  ];

private showStatus(message: string, type: "ok" | "info" = "ok"): void {
  this.statusMessage = message;
  this.statusType = type;

  if (this.statusTimer) clearTimeout(this.statusTimer);

  this.statusTimer = setTimeout(() => {
    this.statusMessage = "";
  }, 1800);
}

private flashAction(key: string, ms = 1600): void {
  this.recentActionKey = key;

  if (this.actionTimer) clearTimeout(this.actionTimer);

  this.actionTimer = setTimeout(() => {
    if (this.recentActionKey === key) {
      this.recentActionKey = "";
    }
  }, ms);
}

private pulseCard(key: keyof typeof this.cardPulse, ms = 1200): void {
  this.cardPulse[key] = true;

  const oldTimer = this.pulseTimers[key];
  if (oldTimer) clearTimeout(oldTimer);

  this.pulseTimers[key] = setTimeout(() => {
    this.cardPulse[key] = false;
  }, ms);
}

private markEditorChange(message = "Changes applied"): void {
  this.editorFeedback = message;
  this.pulseCard("editor", 900);

  if (this.editorTimer) clearTimeout(this.editorTimer);

  this.editorTimer = setTimeout(() => {
    this.editorFeedback = "";
  }, 1400);
}

setSceneProp(
  scene: SceneModel,
  key: keyof SceneModel,
  value: SceneModel[keyof SceneModel],
  message = "Changes applied"
): void {
  (scene as any)[key] = value;
  this.redraw();
  this.markEditorChange(message);
}
  presets: VideoPreset[] = [
    {
      key: "landscape-hd",
      label: "YouTube / Landscape • 1280×720",
      width: 1280,
      height: 720,
    },
    {
      key: "square",
      label: "Square Post • 1080×1080",
      width: 1080,
      height: 1080,
    },
    {
      key: "reel",
      label: "Reels / Shorts • 1080×1920",
      width: 1080,
      height: 1920,
    },
    {
      key: "story",
      label: "Story • 720×1280",
      width: 720,
      height: 1280,
    },
  ];

  endingTemplates: EndingTemplate[] = [
    {
      key: "like-share-subscribe",
      title: "Like • Share • Subscribe",
      badge: "YouTube CTA",
      desc: "Classic creator ending with like, share and subscribe message.",
    },
    {
      key: "follow-for-more",
      title: "Follow for More",
      badge: "Reels CTA",
      desc: "Great for shorts, reels, tips and social clip videos.",
    },
    {
      key: "thanks-watch",
      title: "Thanks for Watching",
      badge: "Outro",
      desc: "Clean thank-you ending scene with a professional finish.",
    },
    {
      key: "comment-save",
      title: "Comment • Save • Share",
      badge: "Engagement",
      desc: "Built for higher interaction style endings and social prompts.",
    },
  ];

  demoTemplates: DemoTemplatePack[] = [
    {
      key: "beautiful-reel",
      title: "Beautiful Reel Starter",
      badge: "Demo Template",
      desc: "Soft cinematic intro with a clean social CTA ending.",
      thumb:
        "assets/animation-templates/beautiful/images/scene-01-golden-morning.jpg",
      scenes: [
        {
          type: "image",
          title: "Golden Morning",
          url: "assets/animation-templates/beautiful/images/scene-01-golden-morning.jpg",
          duration: 3.5,
          caption: "Start your day with beautiful energy",
          subcaption: "Create premium short videos in minutes",
          bgColor: "#0b1220",
          overlay: 0.24,
          fit: "cover",
          motion: "zoom-in",
          zoom: 0.08,
          textPos: "bottom",
          transition: "fade",
          templateTag: "BEAUTIFUL",
        },
        {
          type: "image",
          title: "Dream Big",
          url: "assets/animation-templates/beautiful/images/scene-02-dream-big.jpg",
          duration: 4,
          caption: "Dream big. Create more.",
          subcaption: "Turn simple visuals into social-ready reels",
          bgColor: "#0b1220",
          overlay: 0.22,
          fit: "cover",
          motion: "float",
          zoom: 0.06,
          textPos: "center",
          transition: "fade",
          templateTag: "BEAUTIFUL",
        },
        {
          type: "image",
          title: "Feel the Journey",
          url: "assets/animation-templates/beautiful/images/scene-03-feel-the-journey.jpg",
          duration: 4,
          caption: "Every small step builds something beautiful",
          subcaption: "Add motion, music and your brand message",
          bgColor: "#0b1220",
          overlay: 0.26,
          fit: "cover",
          motion: "zoom-out",
          zoom: 0.07,
          textPos: "bottom",
          transition: "fade",
          templateTag: "BEAUTIFUL",
        },
        {
          type: "image",
          title: "Like Share Subscribe",
          url: "assets/animation-templates/beautiful/images/scene-04-like-share-subscribe.jpg",
          duration: 3,
          caption: "Like • Share • Subscribe",
          subcaption: "Follow for more beautiful videos",
          bgColor: "#0b1220",
          overlay: 0.2,
          fit: "cover",
          motion: "none",
          zoom: 0.03,
          textPos: "center",
          transition: "fade",
          templateTag: "CTA",
        },
      ],
      audios: [
        {
          name: "Calm Cinematic Bed",
          url: "assets/animation-templates/beautiful/audio/calm-cinematic-bed.wav",
          startAt: 0,
          volume: 0.85,
        },
        {
          name: "Soft Outro Chime",
          url: "assets/animation-templates/beautiful/audio/soft-outro-chime.wav",
          startAt: 10.5,
          volume: 0.9,
        },
      ],
    },
    {
      key: "motivational-reel",
      title: "Motivational Reel",
      badge: "Demo Template",
      desc: "Fast social-ready motivational short with follow CTA.",
      thumb:
        "assets/animation-templates/motivational/images/motivation-01-start-small.jpg",
      scenes: [
        {
          type: "image",
          title: "Start Small",
          url: "assets/animation-templates/motivational/images/motivation-01-start-small.jpg",
          duration: 3.5,
          caption: "Start Small. Stay Consistent.",
          subcaption: "Tiny progress every day builds something powerful",
          bgColor: "#140f30",
          overlay: 0.24,
          fit: "cover",
          motion: "zoom-in",
          zoom: 0.08,
          textPos: "center",
          transition: "fade",
          templateTag: "MOTIVATION",
        },
        {
          type: "image",
          title: "Keep Going",
          url: "assets/animation-templates/motivational/images/motivation-02-keep-going.jpg",
          duration: 3.8,
          caption: "Keep Going",
          subcaption: "Your future self will thank you",
          bgColor: "#2f130a",
          overlay: 0.24,
          fit: "cover",
          motion: "float",
          zoom: 0.06,
          textPos: "center",
          transition: "fade",
          templateTag: "MOTIVATION",
        },
        {
          type: "image",
          title: "Follow For More",
          url: "assets/animation-templates/motivational/images/motivation-03-follow-for-more.jpg",
          duration: 3,
          caption: "Grow. Learn. Create More.",
          subcaption: "Follow for more",
          bgColor: "#0a2431",
          overlay: 0.22,
          fit: "cover",
          motion: "zoom-out",
          zoom: 0.05,
          textPos: "center",
          transition: "fade",
          templateTag: "CTA",
        },
      ],
      audios: [
        {
          name: "Uplifting Social Bed",
          url: "assets/animation-templates/motivational/audio/uplifting-social-bed.wav",
          startAt: 0,
          volume: 0.85,
        },
        {
          name: "Uplift End Hit",
          url: "assets/animation-templates/motivational/audio/uplift-end-hit.wav",
          startAt: 8.8,
          volume: 0.95,
        },
      ],
    },
  ];

  projectName = "My Animated Video";
  selectedPresetKey = "landscape-hd";
  editorWidth = 1280;
  editorHeight = 720;
  fps = 30;

  scenes: SceneModel[] = [];
  selectedSceneId = "";

  audioTracks: AudioTrackModel[] = [];

  previewing = false;
  exporting = false;
  exportProgress = 0;
  currentTime = 0;

  private rafId: number | null = null;
  private previewStartMs = 0;
  private activeVideoSceneId: string | null = null;
  private lastDrawnTime = -1;

  private previewAudioEls: HTMLAudioElement[] = [];
  private previewAudioTimers: number[] = [];

  // Canvas drag-to-reposition
  isDraggingCanvas = false;
  private dragStartClientX = 0;
  private dragStartClientY = 0;
  private dragStartOffsetX = 0;
  private dragStartOffsetY = 0;
ngAfterViewInit(): void {
  this.applyPreset(this.selectedPresetKey, true);
  this.addStarterScenes();
  this.redraw();
}

  ngOnDestroy(): void {
    this.stopPreview(false);
    this.cleanupObjectUrls();
  }

  get totalDuration(): number {
    return this.scenes.reduce((sum, s) => sum + Number(s.duration || 0), 0);
  }

  get selectedScene(): SceneModel | null {
    return this.scenes.find((s) => s.id === this.selectedSceneId) || null;
  }

  get selectedPresetLabel(): string {
    return (
      this.presets.find((p) => p.key === this.selectedPresetKey)?.label || ""
    );
  }

  trackBySceneId(_: number, item: SceneModel): string {
    return item.id;
  }

  trackByAudioId(_: number, item: AudioTrackModel): string {
    return item.id;
  }

  trackByEndingTemplateKey(_: number, item: EndingTemplate): string {
    return item.key;
  }

  trackByDemoTemplateKey(_: number, item: DemoTemplatePack): string {
    return item.key;
  }

 applyPreset(key: string, quiet = false): void {
  this.selectedPresetKey = key;
  const preset = this.presets.find((p) => p.key === key);
  if (!preset) return;

  this.editorWidth = preset.width;
  this.editorHeight = preset.height;
  this.redraw();

  if (!quiet) {
    this.showStatus(`${preset.label} applied`, "ok");
    this.flashAction("preset-changed");
    this.pulseCard("preview");
  }
}

  addStarterScenes(): void {
    if (this.scenes.length) return;

    const intro = this.makeColorScene({
      title: "Intro Scene",
      duration: 3.5,
      caption: "Create pro animated videos",
      subcaption:
        "Upload visuals • add motion • add audio • export locally",
      bgColor: "#0b1220",
      overlay: 0.34,
      motion: "float",
      zoom: 0.08,
      textPos: "center",
      transition: "fade",
    });

    const outro = this.makeColorScene({
      title: "Outro Scene",
      duration: 2.5,
      caption: "Made with SmartUtilitiesAI",
      subcaption: "Animation Video Studio",
      bgColor: "#101828",
      overlay: 0.22,
      motion: "none",
      zoom: 0.04,
      textPos: "center",
      transition: "fade",
    });

    this.scenes = [intro, outro];
    this.selectedSceneId = intro.id;
  }

  async onAssetInputChange(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files || []);
    if (!files.length) return;

    await this.addFiles(files);
    input.value = "";
  }

  async onDropAssets(event: DragEvent): Promise<void> {
    event.preventDefault();
    const files = Array.from(event.dataTransfer?.files || []);
    if (!files.length) return;
    await this.addFiles(files);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
  }

  async addFiles(files: File[]): Promise<void> {
    const built: SceneModel[] = [];

    for (const file of files) {
      const isImage = file.type.startsWith("image/");
      const isVideo = file.type.startsWith("video/");
      if (!isImage && !isVideo) continue;

      const url = URL.createObjectURL(file);

      if (isImage) {
        const img = await this.loadImage(url);
        built.push({
          id: this.uid(),
          type: "image",
          title: this.cleanTitle(file.name),
          fileName: file.name,
          url,
          duration: 4,
          caption: this.cleanTitle(file.name),
          subcaption: "Add your message here",
          bgColor: "#0b1220",
          overlay: 0.24,
          fit: "cover",
          motion: "zoom-in",
          zoom: 0.08,
          textPos: "bottom",
          transition: "fade",
          offsetX: 0,
          offsetY: 0,
          textAnim: "slide-up",
          particleOverlay: "none",
          envEffect: "none",
          microMotion: "none",
          category: "auto",
          imageEl: img,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
        });
      }

      if (isVideo) {
        const video = await this.loadVideo(url);
        built.push({
          id: this.uid(),
          type: "video",
          title: this.cleanTitle(file.name),
          fileName: file.name,
          url,
          duration:
            Number.isFinite(video.duration) && video.duration > 0
              ? Number(video.duration.toFixed(2))
              : 5,
          caption: this.cleanTitle(file.name),
          subcaption: "Video scene",
          bgColor: "#0b1220",
          overlay: 0.16,
          fit: "cover",
          motion: "none",
          zoom: 0.03,
          textPos: "bottom",
          transition: "fade",
          offsetX: 0,
          offsetY: 0,
          textAnim: "fade",
          particleOverlay: "none",
          envEffect: "none",
          microMotion: "none",
          category: "auto",
          videoEl: video,
          naturalWidth: video.videoWidth,
          naturalHeight: video.videoHeight,
        });
      }
    }

    if (!built.length) return;

    if (
      this.scenes.length === 2 &&
      this.scenes[0].type === "color" &&
      this.scenes[1].type === "color"
    ) {
      this.scenes = [this.scenes[0], ...built, this.scenes[1]];
    } else {
      this.scenes = [...this.scenes, ...built];
    }

    this.selectedSceneId = built[0].id;
    this.redraw();
    this.showStatus(`${built.length} asset${built.length > 1 ? "s" : ""} added`, "ok");
    this.flashAction("assets-added");
    this.pulseCard("upload");
    this.pulseCard("timeline");
    this.pulseCard("preview");
  }

 addColorScene(): void {
  const scene = this.makeColorScene({
    title: "Color Scene",
    duration: 3,
    caption: "New scene title",
    subcaption: "Add your supporting message here",
    bgColor: "#14213d",
    overlay: 0.2,
    motion: "float",
    zoom: 0.06,
    textPos: "center",
    transition: "fade",
  });

  this.scenes.push(scene);
  this.selectedSceneId = scene.id;
  this.redraw();

  this.showStatus("Color scene added", "ok");
  this.flashAction("add-color-scene");
  this.pulseCard("timeline");
  this.pulseCard("editor");
}

 addEndingTemplate(key: string): void {
  const pack = this.buildEndingTemplateScenes(key);
  if (!pack.length) return;

  this.scenes = [...this.scenes, ...pack];
  this.selectedSceneId = pack[0].id;
  this.lastAddedEndingTemplateKey = key;
  this.redraw();

  if (this.endingTimer) clearTimeout(this.endingTimer);
  this.endingTimer = setTimeout(() => {
    this.lastAddedEndingTemplateKey = "";
  }, 1800);

  const ending = this.endingTemplates.find((t) => t.key === key);
  this.showStatus(`${ending?.title || "Ending template"} added`, "ok");
  this.flashAction("ending-added");
  this.pulseCard("endings");
  this.pulseCard("timeline");
  this.pulseCard("preview");
}
  async loadDemoTemplate(key: string): Promise<void> {
    const pack = this.demoTemplates.find((t) => t.key === key);
    if (!pack) return;

    this.stopPreview(false);

    const builtScenes: SceneModel[] = [];

    for (const item of pack.scenes) {
      if (item.type === "image") {
        const img = await this.loadImage(item.url);
        builtScenes.push({
          id: this.uid(),
          type: "image",
          title: item.title,
          fileName: item.title,
          url: item.url,
          duration: item.duration,
          caption: item.caption,
          subcaption: item.subcaption,
          bgColor: item.bgColor,
          overlay: item.overlay,
          fit: item.fit,
          motion: item.motion,
          zoom: item.zoom,
          textPos: item.textPos,
          transition: item.transition,
          offsetX: 0,
          offsetY: 0,
          textAnim: "slide-up",
          particleOverlay: "none",
          envEffect: "none",
          microMotion: "none",
          category: "auto",
          templateTag: item.templateTag,
          imageEl: img,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
        });
      } else if (item.type === "video") {
        const video = await this.loadVideo(item.url);
        builtScenes.push({
          id: this.uid(),
          type: "video",
          title: item.title,
          fileName: item.title,
          url: item.url,
          duration: item.duration,
          caption: item.caption,
          subcaption: item.subcaption,
          bgColor: item.bgColor,
          overlay: item.overlay,
          fit: item.fit,
          motion: item.motion,
          zoom: item.zoom,
          textPos: item.textPos,
          transition: item.transition,
          offsetX: 0,
          offsetY: 0,
          textAnim: "fade",
          particleOverlay: "none",
          envEffect: "none",
          microMotion: "none",
          category: "auto",
          templateTag: item.templateTag,
          videoEl: video,
          naturalWidth: video.videoWidth,
          naturalHeight: video.videoHeight,
        });
      } else {
        builtScenes.push({
          id: this.uid(),
          type: "color",
          title: item.title,
          fileName: "",
          url: "",
          duration: item.duration,
          caption: item.caption,
          subcaption: item.subcaption,
          bgColor: item.bgColor,
          overlay: item.overlay,
          fit: item.fit,
          motion: item.motion,
          zoom: item.zoom,
          textPos: item.textPos,
          transition: item.transition,
          offsetX: 0,
          offsetY: 0,
          textAnim: "fade",
          particleOverlay: "none",
          envEffect: "none",
          microMotion: "none",
          category: "auto",
          templateTag: item.templateTag,
        });
      }
    }

    this.scenes = builtScenes;
    this.audioTracks = pack.audios.map((a) => ({
      id: this.uid(),
      name: a.name,
      url: a.url,
      startAt: a.startAt,
      volume: a.volume,
    }));

    this.selectedSceneId = this.scenes[0]?.id || "";
    this.currentTime = 0;
    this.redraw();
  }

  selectScene(id: string): void {
    this.selectedSceneId = id;
    this.redraw();
  }

 duplicateScene(scene: SceneModel): void {
  const clone: SceneModel = {
    ...scene,
    id: this.uid(),
    title: `${scene.title} Copy`,
  };
  this.scenes = [...this.scenes, clone];
  this.selectedSceneId = clone.id;
  this.redraw();

  this.showStatus("Scene duplicated", "ok");
  this.flashAction("scene-duplicated");
  this.pulseCard("timeline");
}
removeScene(scene: SceneModel): void {
  if (this.scenes.length <= 1) return;

  if (scene.url?.startsWith("blob:")) {
    URL.revokeObjectURL(scene.url);
  }

  this.scenes = this.scenes.filter((s) => s.id !== scene.id);
  this.selectedSceneId = this.scenes[0]?.id || "";
  this.currentTime = Math.min(
    this.currentTime,
    Math.max(0, this.totalDuration - 0.01)
  );
  this.redraw();

  this.showStatus("Scene removed", "ok");
  this.flashAction("scene-removed");
  this.pulseCard("timeline");
}

 moveScene(index: number, direction: -1 | 1): void {
  const target = index + direction;
  if (target < 0 || target >= this.scenes.length) return;

  const next = [...this.scenes];
  [next[index], next[target]] = [next[target], next[index]];
  this.scenes = next;
  this.redraw();

  this.showStatus("Scene moved", "ok");
  this.flashAction("scene-moved");
  this.pulseCard("timeline");
}

onAudioTrackInputChange(event: Event): void {
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files || []);
  if (!files.length) return;

  const nextTracks = files.map((file) => ({
    id: this.uid(),
    name: file.name,
    url: URL.createObjectURL(file),
    startAt: 0,
    volume: 0.85,
  }));

  this.audioTracks = [...this.audioTracks, ...nextTracks];
  input.value = "";

  this.showStatus(`${nextTracks.length} audio track${nextTracks.length > 1 ? "s" : ""} added`, "ok");
  this.flashAction("audio-added");
  this.pulseCard("audio");
  this.pulseCard("export");
}
 removeAudioTrack(track: AudioTrackModel): void {
  if (track.url.startsWith("blob:")) {
    URL.revokeObjectURL(track.url);
  }
  this.audioTracks = this.audioTracks.filter((t) => t.id !== track.id);

  this.showStatus("Audio track removed", "ok");
  this.flashAction("audio-removed");
  this.pulseCard("audio");
}
clearAllAudioTracks(): void {
  this.audioTracks.forEach((track) => {
    if (track.url.startsWith("blob:")) {
      URL.revokeObjectURL(track.url);
    }
  });
  this.audioTracks = [];

  this.showStatus("All audio removed", "ok");
  this.flashAction("audio-cleared");
  this.pulseCard("audio");
}

  playPreview(): void {
  if (!this.scenes.length || this.previewing) return;

  if (this.currentTime >= this.totalDuration) {
    this.currentTime = 0;
  }

  this.previewing = true;
  this.previewStartMs = performance.now() - this.currentTime * 1000;
  this.startPreviewAudioTracks(this.currentTime);

  this.showStatus("Preview started", "info");
  this.flashAction("preview-play");
  this.pulseCard("preview");

  const tick = (now: number) => {
    if (!this.previewing) return;

    const t = (now - this.previewStartMs) / 1000;
    this.currentTime = t;

    if (t >= this.totalDuration) {
      this.currentTime = this.totalDuration;
      this.redraw();
      this.stopPreview(false);
      return;
    }

    this.drawAtTime(this.currentTime, true);
    this.rafId = window.requestAnimationFrame(tick);
  };

  this.rafId = window.requestAnimationFrame(tick);
}

 pausePreview(): void {
  if (!this.previewing) return;
  this.stopPreview(false);

  this.showStatus("Preview paused", "info");
  this.flashAction("preview-pause");
  this.pulseCard("preview");
}

stopAndReset(): void {
  this.stopPreview(false);
  this.currentTime = 0;
  this.redraw();

  this.showStatus("Preview reset", "ok");
  this.flashAction("preview-reset");
  this.pulseCard("preview");
}
  stopPreview(resetAudioTime = false): void {
    this.previewing = false;

    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.stopPreviewAudioTracks(resetAudioTime);
    this.pauseAllSceneVideos();
  }

  onCanvasPointerDown(event: PointerEvent): void {
    const scene = this.selectedScene;
    if (!scene || scene.type === "color") return;

    this.isDraggingCanvas = true;
    this.dragStartClientX = event.clientX;
    this.dragStartClientY = event.clientY;
    this.dragStartOffsetX = scene.offsetX || 0;
    this.dragStartOffsetY = scene.offsetY || 0;
    (event.target as HTMLElement).setPointerCapture(event.pointerId);
  }

  onCanvasPointerMove(event: PointerEvent): void {
    if (!this.isDraggingCanvas) return;
    const scene = this.selectedScene;
    if (!scene) return;

    const canvas = this.previewCanvasRef?.nativeElement;
    if (!canvas) return;

    // Scale factor: canvas logical size vs displayed CSS size
    const rect = canvas.getBoundingClientRect();
    const scaleX = this.editorWidth / rect.width;
    const scaleY = this.editorHeight / rect.height;

    const dx = (event.clientX - this.dragStartClientX) * scaleX / this.editorWidth;
    const dy = (event.clientY - this.dragStartClientY) * scaleY / this.editorHeight;

    scene.offsetX = this.clamp(this.dragStartOffsetX + dx, -0.45, 0.45);
    scene.offsetY = this.clamp(this.dragStartOffsetY + dy, -0.45, 0.45);
    this.redraw();
  }

  onCanvasPointerUp(): void {
    if (!this.isDraggingCanvas) return;
    this.isDraggingCanvas = false;
    this.markEditorChange("Position updated");
  }

  seekTo(value: number | string): void {
    const seconds = Number(value || 0);
    this.currentTime = this.clamp(seconds, 0, this.totalDuration || 0);
    this.stopPreview(false);
    this.redraw();
  }

  redraw(): void {
    this.lastDrawnTime = -1;
    this.drawAtTime(this.currentTime, false);
  }

  private drawAtTime(time: number, autoplaySceneVideos: boolean): void {
    const canvas = this.previewCanvasRef?.nativeElement;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (this.lastDrawnTime === time && !autoplaySceneVideos) return;
    this.lastDrawnTime = time;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#08101e";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (!this.scenes.length) return;

    const located = this.findSceneAtTime(time);
    if (!located) return;

    const { scene, localTime, progress, index } = located;
    const transitionDur = Math.min(0.5, Math.max(0.25, scene.duration * 0.18));
    const isInTransition = localTime < transitionDur && index > 0;

    if (isInTransition) {
      const t = this.clamp(localTime / transitionDur, 0, 1);
      const eased = this.easeOutCubic(t);
      const prevScene = this.scenes[index - 1];

      switch (scene.transition) {
        case "fade":
          this.renderSceneLayer(ctx, prevScene, prevScene.duration, 1, false, 1, 0, 0, 1);
          this.renderSceneLayer(ctx, scene, localTime, progress, autoplaySceneVideos, t, 0, 0, 1);
          break;

        case "slide-left":
          this.renderSceneLayer(ctx, prevScene, prevScene.duration, 1, false, 1, -this.editorWidth * eased, 0, 1);
          this.renderSceneLayer(ctx, scene, localTime, progress, autoplaySceneVideos, 1, this.editorWidth * (1 - eased), 0, 1);
          break;

        case "slide-right":
          this.renderSceneLayer(ctx, prevScene, prevScene.duration, 1, false, 1, this.editorWidth * eased, 0, 1);
          this.renderSceneLayer(ctx, scene, localTime, progress, autoplaySceneVideos, 1, -this.editorWidth * (1 - eased), 0, 1);
          break;

        case "zoom-burst": {
          const scaleIn = 1 + (1 - eased) * 0.35;
          this.renderSceneLayer(ctx, prevScene, prevScene.duration, 1, false, 1 - eased, 0, 0, 1 + eased * 0.35);
          this.renderSceneLayer(ctx, scene, localTime, progress, autoplaySceneVideos, eased, 0, 0, scaleIn);
          break;
        }

        default:
          this.renderSceneLayer(ctx, scene, localTime, progress, autoplaySceneVideos, 1, 0, 0, 1);
      }
    } else {
      this.renderSceneLayer(ctx, scene, localTime, progress, autoplaySceneVideos, 1, 0, 0, 1);
    }

    this.drawSafeFrame(ctx);
  }

  private renderSceneLayer(
    ctx: CanvasRenderingContext2D,
    scene: SceneModel,
    localTime: number,
    progress: number,
    autoplaySceneVideos: boolean,
    alpha: number,
    translateX = 0,
    translateY = 0,
    scaleOverride = 1
  ): void {
    ctx.save();
    ctx.globalAlpha = alpha;

    if (translateX !== 0 || translateY !== 0 || scaleOverride !== 1) {
      ctx.translate(translateX + this.editorWidth / 2, translateY + this.editorHeight / 2);
      ctx.scale(scaleOverride, scaleOverride);
      ctx.translate(-this.editorWidth / 2, -this.editorHeight / 2);
    }

    ctx.fillStyle = scene.bgColor || "#08101e";
    ctx.fillRect(0, 0, this.editorWidth, this.editorHeight);

    if (scene.type === "color") {
      this.pauseAllSceneVideos();
      this.drawColorScene(ctx, scene, progress);
    }

    if (scene.type === "image" && scene.imageEl) {
      this.pauseAllSceneVideos();
      this.drawMediaScene(
        ctx,
        scene.imageEl,
        scene.naturalWidth || scene.imageEl.naturalWidth || 1,
        scene.naturalHeight || scene.imageEl.naturalHeight || 1,
        scene,
        progress
      );
    }

    if (scene.type === "video" && scene.videoEl) {
      this.syncVideoScene(scene, localTime, autoplaySceneVideos);
      this.drawMediaScene(
        ctx,
        scene.videoEl,
        scene.naturalWidth || scene.videoEl.videoWidth || 1,
        scene.naturalHeight || scene.videoEl.videoHeight || 1,
        scene,
        progress
      );
    }

    this.drawSceneOverlay(ctx, scene);
    this.drawParticleOverlay(ctx, scene, progress);
    this.drawEnvEffect(ctx, scene, progress);
    this.drawSceneText(ctx, scene, progress, alpha);
    this.drawTemplateBadge(ctx, scene);
    ctx.restore();
  }

  private drawColorScene(
    ctx: CanvasRenderingContext2D,
    scene: SceneModel,
    progress: number
  ): void {
    const grad = ctx.createLinearGradient(
      0,
      0,
      this.editorWidth,
      this.editorHeight
    );
    grad.addColorStop(0, this.mixHex(scene.bgColor, "#ffffff", 0.04));
    grad.addColorStop(1, this.mixHex(scene.bgColor, "#000000", 0.14));

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.editorWidth, this.editorHeight);

    const pulse = 22 * Math.sin(progress * Math.PI * 2);

    ctx.save();
    ctx.globalAlpha = 0.18;

    ctx.beginPath();
    ctx.arc(
      this.editorWidth * 0.16,
      this.editorHeight * 0.22,
      120 + pulse,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = "#60a5fa";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(
      this.editorWidth * 0.78,
      this.editorHeight * 0.7,
      160 - pulse,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = "#34d399";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(
      this.editorWidth * 0.58,
      this.editorHeight * 0.18,
      90 + pulse * 0.5,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = "#8b5cf6";
    ctx.fill();

    ctx.restore();
  }

  private drawMediaScene(
    ctx: CanvasRenderingContext2D,
    source: CanvasImageSource,
    sourceW: number,
    sourceH: number,
    scene: SceneModel,
    progress: number
  ): void {
    const canvasW = this.editorWidth;
    const canvasH = this.editorHeight;

    const baseScale =
      scene.fit === "cover"
        ? Math.max(canvasW / sourceW, canvasH / sourceH)
        : Math.min(canvasW / sourceW, canvasH / sourceH);

    let scale = baseScale;
    let extraRotation = 0;

    switch (scene.motion) {
      case "zoom-in":
        scale = baseScale * (1 + scene.zoom * progress);
        break;
      case "zoom-out":
        scale = baseScale * (1 + scene.zoom * (1 - progress));
        break;
      case "rotate-slow":
        scale = baseScale * (1 + scene.zoom * 0.3);
        extraRotation = progress * Math.PI * 0.12;
        break;
      case "breathe":
        scale = baseScale * (1 + Math.sin(progress * Math.PI * 4) * 0.016);
        break;
      case "camera-push":
        scale = baseScale * (1 + scene.zoom * 1.5 * progress);
        break;
      default:
        scale = baseScale * (1 + scene.zoom * 0.25);
        break;
    }

    const drawW = sourceW * scale;
    const drawH = sourceH * scale;

    // apply user-set offset (range -0.5 to 0.5 of canvas size)
    const userOffsetX = (scene.offsetX || 0) * canvasW;
    const userOffsetY = (scene.offsetY || 0) * canvasH;

    let x = (canvasW - drawW) / 2 + userOffsetX;
    let y = (canvasH - drawH) / 2 + userOffsetY;

    const overflowX = Math.max(0, drawW - canvasW);

    switch (scene.motion) {
      case "pan-left":
        x = -overflowX * progress + userOffsetX;
        break;
      case "pan-right":
        x = -(overflowX * (1 - progress)) + userOffsetX;
        break;
      case "float":
        x += Math.sin(progress * Math.PI * 2) * 10;
        y += Math.cos(progress * Math.PI * 2) * 8;
        break;
      case "shake": {
        const shakeAmt = 6 * (1 - progress);
        const seed = Math.floor(progress * 60);
        x += Math.sin(seed * 7.3) * shakeAmt;
        y += Math.cos(seed * 5.9) * shakeAmt * 0.7;
        break;
      }
      case "bounce": {
        const bounceY = Math.abs(Math.sin(progress * Math.PI * 3)) * canvasH * 0.04;
        y -= bounceY;
        break;
      }
      case "slide-in-left": {
        const eased = this.easeOutCubic(Math.min(1, progress * 4));
        x = (canvasW - drawW) / 2 + userOffsetX - canvasW * (1 - eased);
        break;
      }
      case "slide-in-right": {
        const eased = this.easeOutCubic(Math.min(1, progress * 4));
        x = (canvasW - drawW) / 2 + userOffsetX + canvasW * (1 - eased);
        break;
      }
    }

    // Micro-motion post-processing
    const mm = scene.microMotion || "none";
    let mmScale = 1, mmDx = 0, mmDy = 0;
    if (mm === "breathe")  mmScale = 1 + Math.sin(progress * Math.PI * 3.5) * 0.013;
    if (mm === "sway")     mmDx = Math.sin(progress * Math.PI * 2.4) * 14;
    if (mm === "heartbeat") mmScale = 1 + Math.pow(Math.sin(progress * Math.PI * 4), 3) * 0.022;
    if (mm === "nod")      mmDy = Math.sin(progress * Math.PI * 6) * 9 * Math.min(1, progress * 5);
    if (mm === "hair-drift") mmDx = Math.sin(progress * Math.PI * 1.8) * 6;

    const fW = drawW * mmScale, fH = drawH * mmScale;
    const fX = x + mmDx - (fW - drawW) / 2;
    const fY = y + mmDy - (fH - drawH) / 2;

    if (extraRotation) {
      ctx.save();
      ctx.translate(canvasW / 2, canvasH / 2);
      ctx.rotate(extraRotation);
      ctx.drawImage(source, fX - canvasW / 2, fY - canvasH / 2, fW, fH);
      ctx.restore();
    } else {
      ctx.drawImage(source, fX, fY, fW, fH);
    }
  }

  private easeOutCubic(t: number): number {
    return 1 - Math.pow(1 - t, 3);
  }

  private drawSceneOverlay(ctx: CanvasRenderingContext2D, scene: SceneModel): void {
    const overlay = this.clamp(scene.overlay, 0, 0.92);
    if (!overlay) return;

    const grad = ctx.createLinearGradient(0, 0, 0, this.editorHeight);
    grad.addColorStop(0, `rgba(0,0,0,${overlay * 0.28})`);
    grad.addColorStop(0.55, `rgba(0,0,0,${overlay * 0.48})`);
    grad.addColorStop(1, `rgba(0,0,0,${overlay})`);

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.editorWidth, this.editorHeight);
  }

  private drawSceneText(
    ctx: CanvasRenderingContext2D,
    scene: SceneModel,
    progress: number,
    alpha: number
  ): void {
    const title = (scene.caption || "").trim();
    const subtitle = (scene.subcaption || "").trim();
    if (!title && !subtitle) return;

    const fadeIn = progress < 0.12 ? progress / 0.12 : 1;
    const fadeOut = progress > 0.9 ? Math.max(0, (1 - progress) / 0.1) : 1;
    const combinedAlpha = alpha * Math.min(fadeIn, fadeOut);

    const titleSize = Math.max(28, Math.round(this.editorHeight * 0.06));
    const subSize = Math.max(16, Math.round(this.editorHeight * 0.028));
    const maxWidth = this.editorWidth * 0.78;
    const lineGap = Math.round(titleSize * 0.18);

    let baseY = this.editorHeight * 0.84;
    if (scene.textPos === "top") baseY = this.editorHeight * 0.18;
    if (scene.textPos === "center") baseY = this.editorHeight * 0.53;

    const textAnim = scene.textAnim || "fade";

    // Compute animation-specific offset/alpha modifier
    let animOffsetY = 0;
    let animAlpha = combinedAlpha;

    switch (textAnim) {
      case "slide-up": {
        const slideEase = this.easeOutCubic(Math.min(1, progress / 0.2));
        animOffsetY = (1 - slideEase) * 38;
        animAlpha = combinedAlpha * Math.min(1, progress / 0.18);
        break;
      }
      case "bounce": {
        const bounceEase = Math.min(1, progress / 0.22);
        const overshoot = bounceEase < 1 ? Math.sin(bounceEase * Math.PI) * 18 * (1 - bounceEase) : 0;
        animOffsetY = -overshoot;
        animAlpha = combinedAlpha * Math.min(1, progress / 0.1);
        break;
      }
      case "typewriter":
      case "fade":
      default: {
        const drift = (1 - combinedAlpha) * 22;
        animOffsetY = drift;
        break;
      }
    }

    ctx.save();
    ctx.globalAlpha = animAlpha;
    ctx.textAlign = "center";
    ctx.shadowColor = "rgba(0,0,0,0.38)";
    ctx.shadowBlur = 18;

    if (title) {
      ctx.font = `800 ${titleSize}px Inter, ui-sans-serif, system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = "#ffffff";
      const titleLines = this.wrapText(ctx, title, maxWidth);
      const startY =
        baseY - ((titleLines.length - 1) * (titleSize + lineGap)) / 2 + animOffsetY;

      if (textAnim === "typewriter") {
        const fullText = titleLines.join(" ");
        const visibleChars = Math.floor(fullText.length * Math.min(1, progress / 0.6));
        const visibleText = fullText.slice(0, visibleChars);
        const wrappedVisible = this.wrapText(ctx, visibleText, maxWidth);
        wrappedVisible.forEach((line, i) => {
          ctx.fillText(line, this.editorWidth / 2, startY + i * (titleSize + lineGap));
        });
      } else {
        titleLines.forEach((line, i) => {
          ctx.fillText(line, this.editorWidth / 2, startY + i * (titleSize + lineGap));
        });
      }

      if (subtitle) {
        ctx.font = `600 ${subSize}px Inter, ui-sans-serif, system-ui, -apple-system, sans-serif`;
        ctx.fillStyle = "rgba(255,255,255,0.92)";
        const subtitleLines = this.wrapText(ctx, subtitle, maxWidth);
        const subtitleY =
          startY +
          titleLines.length * (titleSize + lineGap) +
          Math.max(12, subSize * 0.85);

        subtitleLines.forEach((line, i) => {
          ctx.fillText(line, this.editorWidth / 2, subtitleY + i * (subSize + 8));
        });
      }
    } else if (subtitle) {
      ctx.font = `600 ${subSize}px Inter, ui-sans-serif, system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = "#ffffff";
      const lines = this.wrapText(ctx, subtitle, maxWidth);
      lines.forEach((line, i) => {
        ctx.fillText(line, this.editorWidth / 2, baseY + animOffsetY + i * (subSize + 8));
      });
    }

    ctx.restore();
  }

  private drawParticleOverlay(
    ctx: CanvasRenderingContext2D,
    scene: SceneModel,
    progress: number
  ): void {
    const style = scene.particleOverlay || "none";
    if (style === "none") return;

    const W = this.editorWidth;
    const H = this.editorHeight;
    const seed = (n: number) => Math.abs(Math.sin(n * 127.1 + 311.7));

    ctx.save();

    switch (style) {
      case "sparkles": {
        const count = 28;
        for (let i = 0; i < count; i++) {
          const bx = seed(i * 3) * W;
          const by = seed(i * 3 + 1) * H;
          const phase = (seed(i * 3 + 2) + progress * 2) % 1;
          const a = Math.sin(phase * Math.PI) * 0.9;
          const r = 2 + seed(i * 7) * 3;
          ctx.globalAlpha = a;
          ctx.fillStyle = `hsl(${(i * 47 + 180) % 360}, 100%, 90%)`;
          ctx.beginPath();
          ctx.arc(bx, by, r, 0, Math.PI * 2);
          ctx.fill();
          // cross sparkle
          ctx.globalAlpha = a * 0.6;
          ctx.strokeStyle = `hsl(${(i * 47 + 180) % 360}, 100%, 95%)`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(bx - r * 2.5, by);
          ctx.lineTo(bx + r * 2.5, by);
          ctx.moveTo(bx, by - r * 2.5);
          ctx.lineTo(bx, by + r * 2.5);
          ctx.stroke();
        }
        break;
      }

      case "confetti": {
        const count = 40;
        for (let i = 0; i < count; i++) {
          const xBase = seed(i * 5) * W;
          const fallSpeed = 0.18 + seed(i * 5 + 1) * 0.3;
          const y = ((progress * fallSpeed + seed(i * 5 + 2)) % 1) * (H + 30) - 15;
          const rot = progress * Math.PI * 4 * seed(i * 2);
          const w = 7 + seed(i * 3) * 6;
          const h = 4 + seed(i * 3 + 1) * 3;
          ctx.globalAlpha = 0.75;
          ctx.fillStyle = `hsl(${(i * 37) % 360}, 90%, 65%)`;
          ctx.save();
          ctx.translate(xBase, y);
          ctx.rotate(rot);
          ctx.fillRect(-w / 2, -h / 2, w, h);
          ctx.restore();
        }
        break;
      }

      case "glitter": {
        const count = 60;
        for (let i = 0; i < count; i++) {
          const bx = seed(i * 11) * W;
          const by = seed(i * 11 + 1) * H;
          const phase = (seed(i * 11 + 2) + progress * 3.5) % 1;
          const a = Math.pow(Math.sin(phase * Math.PI), 2) * 0.85;
          const r = 1 + seed(i * 13) * 2.5;
          ctx.globalAlpha = a;
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(bx, by, r, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case "light-leak": {
        const grad1 = ctx.createRadialGradient(W * 0.1, H * 0.1, 0, W * 0.1, H * 0.1, W * 0.7);
        const a1 = 0.08 + Math.sin(progress * Math.PI) * 0.06;
        grad1.addColorStop(0, `rgba(255,200,120,${a1})`);
        grad1.addColorStop(0.5, `rgba(255,160,60,${a1 * 0.4})`);
        grad1.addColorStop(1, "rgba(255,100,30,0)");
        ctx.globalAlpha = 1;
        ctx.fillStyle = grad1;
        ctx.fillRect(0, 0, W, H);

        const grad2 = ctx.createLinearGradient(0, 0, W * 0.6, H * 0.6);
        const a2 = 0.06 + Math.cos(progress * Math.PI * 1.3) * 0.04;
        grad2.addColorStop(0, `rgba(180,120,255,${a2})`);
        grad2.addColorStop(1, "rgba(60,80,255,0)");
        ctx.fillStyle = grad2;
        ctx.fillRect(0, 0, W, H);
        break;
      }
    }

    ctx.restore();
  }

  private drawTemplateBadge(ctx: CanvasRenderingContext2D, scene: SceneModel): void {
    if (!scene.templateTag) return;

    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    this.roundRect(ctx, 28, 24, 170, 38, 19);
    ctx.fill();

    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.stroke();

    ctx.font = "700 16px Inter, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "left";
    ctx.fillText(scene.templateTag, 44, 49);
    ctx.restore();
  }

  private drawSafeFrame(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 10]);
    const m = Math.max(24, Math.round(this.editorWidth * 0.035));
    ctx.strokeRect(m, m, this.editorWidth - m * 2, this.editorHeight - m * 2);
    ctx.restore();
  }

  private findSceneAtTime(time: number): {
    scene: SceneModel;
    localTime: number;
    progress: number;
    index: number;
  } | null {
    if (!this.scenes.length) return null;

    const safeTime = this.clamp(time, 0, Math.max(0, this.totalDuration - 0.0001));
    let cursor = 0;

    for (let i = 0; i < this.scenes.length; i++) {
      const scene = this.scenes[i];
      const end = cursor + scene.duration;
      if (safeTime <= end) {
        const localTime = Math.max(0, safeTime - cursor);
        const progress = scene.duration > 0
          ? this.clamp(localTime / scene.duration, 0, 1)
          : 0;
        return { scene, localTime, progress, index: i };
      }
      cursor = end;
    }

    const lastIndex = this.scenes.length - 1;
    const last = this.scenes[lastIndex];
    return {
      scene: last,
      localTime: last.duration,
      progress: 1,
      index: lastIndex,
    };
  }

  private syncVideoScene(
    scene: SceneModel,
    localTime: number,
    autoplay: boolean
  ): void {
    const video = scene.videoEl;
    if (!video) return;

    if (this.activeVideoSceneId !== scene.id) {
      this.pauseAllSceneVideos();
      this.activeVideoSceneId = scene.id;
    }

    video.muted = true;
    video.playsInline = true;

    const diff = Math.abs((video.currentTime || 0) - localTime);
    if (diff > 0.18 && localTime < (video.duration || Infinity)) {
      try {
        video.currentTime = localTime;
      } catch {
        // ignore
      }
    }

    if (autoplay) {
      void video.play().catch(() => {});
    } else {
      video.pause();
    }
  }

  private pauseAllSceneVideos(): void {
    this.activeVideoSceneId = null;
    for (const scene of this.scenes) {
      scene.videoEl?.pause();
    }
  }

  private startPreviewAudioTracks(currentVideoTime: number): void {
    this.stopPreviewAudioTracks(false);

    for (const track of this.audioTracks) {
      const delay = track.startAt - currentVideoTime;

      if (delay <= 0) {
        const audio = new Audio(track.url);
        audio.volume = track.volume;
        try {
          audio.currentTime = Math.max(0, currentVideoTime - track.startAt);
        } catch {
          // ignore
        }
        this.previewAudioEls.push(audio);
        void audio.play().catch(() => {});
      } else {
        const timer = window.setTimeout(() => {
          const audio = new Audio(track.url);
          audio.volume = track.volume;
          this.previewAudioEls.push(audio);
          void audio.play().catch(() => {});
        }, delay * 1000);
        this.previewAudioTimers.push(timer);
      }
    }
  }

  private stopPreviewAudioTracks(resetTime: boolean): void {
    this.previewAudioTimers.forEach((id) => window.clearTimeout(id));
    this.previewAudioTimers = [];

    this.previewAudioEls.forEach((audio) => {
      audio.pause();
      if (resetTime) {
        try {
          audio.currentTime = 0;
        } catch {
          // ignore
        }
      }
    });
    this.previewAudioEls = [];
  }

  async exportVideo(): Promise<void> {
    if (!this.scenes.length || this.exporting) return;

    this.stopPreview(false);
    this.exporting = true;
    this.showStatus("Rendering started", "info");
    this.flashAction("export-started");
    this.pulseCard("export");
    this.exportProgress = 0;
    this.currentTime = 0;
    this.redraw();

    const canvas = this.previewCanvasRef.nativeElement;
    const canvasStream = canvas.captureStream(this.fps);
    const finalStream = new MediaStream();

    canvasStream.getVideoTracks().forEach((track) => finalStream.addTrack(track));

    let audioCtx: AudioContext | null = null;
    let exportTrackEls: HTMLAudioElement[] = [];
    let exportTrackTimers: number[] = [];

    if (this.audioTracks.length) {
      audioCtx = new AudioContext();
      const destination = audioCtx.createMediaStreamDestination();
      await audioCtx.resume();

      exportTrackEls = this.audioTracks.map((track) => {
        const audio = new Audio(track.url);
        audio.preload = "auto";
        const source = audioCtx!.createMediaElementSource(audio);
        const gain = audioCtx!.createGain();
        gain.gain.value = track.volume;

        source.connect(gain);
        gain.connect(destination);
        return audio;
      });

      destination.stream.getAudioTracks().forEach((track) => {
        finalStream.addTrack(track);
      });
    }

    const mimeType = this.pickSupportedMimeType();
    const recorder = mimeType
      ? new MediaRecorder(finalStream, { mimeType, videoBitsPerSecond: 10_000_000 })
      : new MediaRecorder(finalStream);

    const chunks: BlobPart[] = [];

    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data.size > 0) chunks.push(event.data);
    };

    const stopPromise = new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        resolve(new Blob(chunks, { type: mimeType || "video/webm" }));
      };
    });

    recorder.start(250);

    exportTrackEls.forEach((audio, index) => {
      const track = this.audioTracks[index];
      const delay = Math.max(0, track.startAt * 1000);

      const timer = window.setTimeout(() => {
        void audio.play().catch(() => {});
      }, delay);

      exportTrackTimers.push(timer);
    });

    await new Promise<void>((resolve) => {
      const start = performance.now();

      const loop = (now: number) => {
        const t = (now - start) / 1000;
        this.currentTime = Math.min(t, this.totalDuration);
        this.exportProgress =
          this.totalDuration > 0
            ? (this.currentTime / this.totalDuration) * 100
            : 0;

        this.drawAtTime(this.currentTime, true);

        if (t >= this.totalDuration) {
          resolve();
          return;
        }

        requestAnimationFrame(loop);
      };

      requestAnimationFrame(loop);
    });

    recorder.stop();

    exportTrackTimers.forEach((id) => window.clearTimeout(id));
    exportTrackEls.forEach((audio) => audio.pause());
    this.pauseAllSceneVideos();

    const blob = await stopPromise;

    if (audioCtx) {
      await audioCtx.close().catch(() => {});
    }

    const fileBase = this.slugify(this.projectName || "animated-video");
    try {
      this.showStatus("Saving MP4", "info");
      this.downloadBlob(await toShareableMp4(blob, { fps: this.fps }), `${fileBase}.mp4`);
    } catch (error) {
      console.warn("MP4 encoding unavailable, keeping the recorded file:", error);
      this.downloadBlob(blob, `${fileBase}.webm`);
    }

    this.exporting = false;
    this.exportProgress = 100;
    this.currentTime = 0;
    this.redraw();
    this.showStatus("Video exported", "ok");
    this.flashAction("export-done", 2200);
    this.pulseCard("export", 1600);
  }

  resetProject(): void {
  this.stopPreview(false);
  this.cleanupObjectUrls();
  this.scenes = [];
  this.audioTracks = [];
  this.selectedSceneId = "";
  this.currentTime = 0;
  this.exportProgress = 0;
  this.currentDemoTemplateKey = "";
  this.lastAddedEndingTemplateKey = "";
  this.addStarterScenes();
  this.redraw();

  this.showStatus("Project reset", "ok");
  this.flashAction("project-reset");
  this.pulseCard("starters");
  this.pulseCard("upload");
  this.pulseCard("timeline");
  this.pulseCard("audio");
  this.pulseCard("preview");
}

  formatTime(seconds: number): string {
    const total = Math.max(0, Math.floor(seconds || 0));
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${mins}:${String(secs).padStart(2, "0")}`;
  }

  getSceneStart(index: number): string {
    let t = 0;
    for (let i = 0; i < index; i++) {
      t += this.scenes[i].duration;
    }
    return this.formatTime(t);
  }

  private makeColorScene(input: {
    title: string;
    duration: number;
    caption: string;
    subcaption: string;
    bgColor: string;
    overlay: number;
    motion: MotionPreset;
    zoom: number;
    textPos: TextPos;
    transition: TransitionStyle;
    templateTag?: string;
  }): SceneModel {
    return {
      id: this.uid(),
      type: "color",
      title: input.title,
      fileName: "",
      url: "",
      duration: input.duration,
      caption: input.caption,
      subcaption: input.subcaption,
      bgColor: input.bgColor,
      overlay: input.overlay,
      fit: "cover",
      motion: input.motion,
      zoom: input.zoom,
      textPos: input.textPos,
      transition: input.transition,
      offsetX: 0,
      offsetY: 0,
      textAnim: "fade",
      particleOverlay: "none",
      envEffect: "none",
      microMotion: "none",
      category: "auto",
      templateTag: input.templateTag,
    };
  }

  private buildEndingTemplateScenes(key: string): SceneModel[] {
    const project = this.projectName || "your videos";

    switch (key) {
      case "like-share-subscribe":
        return [
          this.makeColorScene({
            title: "CTA Scene 1",
            duration: 2.4,
            caption: "👍 Like • 💬 Comment • 📤 Share",
            subcaption: "Enjoyed this video? Support the channel",
            bgColor: "#0f172a",
            overlay: 0.28,
            motion: "float",
            zoom: 0.06,
            textPos: "center",
            transition: "fade",
            templateTag: "CTA TEMPLATE",
          }),
          this.makeColorScene({
            title: "CTA Scene 2",
            duration: 2.8,
            caption: "🔔 Subscribe for more videos",
            subcaption: `More content like ${project} is coming`,
            bgColor: "#111827",
            overlay: 0.26,
            motion: "zoom-in",
            zoom: 0.08,
            textPos: "center",
            transition: "fade",
            templateTag: "CTA TEMPLATE",
          }),
        ];

      case "follow-for-more":
        return [
          this.makeColorScene({
            title: "Follow CTA",
            duration: 3,
            caption: "✨ Follow for more",
            subcaption: "Daily tips • reels • stories • creator content",
            bgColor: "#1d1b4b",
            overlay: 0.24,
            motion: "float",
            zoom: 0.07,
            textPos: "center",
            transition: "fade",
            templateTag: "REELS CTA",
          }),
        ];

      case "thanks-watch":
        return [
          this.makeColorScene({
            title: "Thanks Outro",
            duration: 3,
            caption: "🙏 Thanks for watching",
            subcaption: "See you in the next video",
            bgColor: "#132238",
            overlay: 0.22,
            motion: "zoom-out",
            zoom: 0.07,
            textPos: "center",
            transition: "fade",
            templateTag: "OUTRO",
          }),
        ];

      case "comment-save":
        return [
          this.makeColorScene({
            title: "Engagement CTA",
            duration: 3,
            caption: "💬 Comment • 💾 Save • 📤 Share",
            subcaption: "Send this video to someone who needs it",
            bgColor: "#102a43",
            overlay: 0.26,
            motion: "float",
            zoom: 0.06,
            textPos: "center",
            transition: "fade",
            templateTag: "ENGAGEMENT",
          }),
        ];

      default:
        return [];
    }
  }

  private async loadImage(url: string): Promise<HTMLImageElement> {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  }

  private async loadVideo(url: string): Promise<HTMLVideoElement> {
    return await new Promise((resolve, reject) => {
      const video = document.createElement("video");
      video.preload = "auto";
      video.src = url;
      video.muted = true;
      video.playsInline = true;

      const onLoaded = () => {
        cleanup();
        resolve(video);
      };

      const onError = () => {
        cleanup();
        reject(new Error("Unable to load video"));
      };

      const cleanup = () => {
        video.removeEventListener("loadedmetadata", onLoaded);
        video.removeEventListener("error", onError);
      };

      video.addEventListener("loadedmetadata", onLoaded);
      video.addEventListener("error", onError);
    });
  }

  private wrapText(
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number
  ): string[] {
    const words = text.split(/\s+/).filter(Boolean);
    if (!words.length) return [];

    const lines: string[] = [];
    let line = words[0];

    for (let i = 1; i < words.length; i++) {
      const test = `${line} ${words[i]}`;
      if (ctx.measureText(test).width <= maxWidth) {
        line = test;
      } else {
        lines.push(line);
        line = words[i];
      }
    }

    lines.push(line);
    return lines;
  }

  private pickSupportedMimeType(): string {
    const candidates = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
    ];
    return candidates.find((item) => MediaRecorder.isTypeSupported(item)) || "";
  }

  private downloadBlob(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  private cleanupObjectUrls(): void {
    for (const scene of this.scenes) {
      if (scene.url?.startsWith("blob:")) {
        URL.revokeObjectURL(scene.url);
      }
    }

    this.audioTracks.forEach((track) => {
      if (track.url.startsWith("blob:")) {
        URL.revokeObjectURL(track.url);
      }
    });
  }

  private uid(): string {
    return Math.random().toString(36).slice(2, 10);
  }

  private slugify(value: string): string {
    return value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  private cleanTitle(value: string): string {
    return value.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
  }

  private mixHex(base: string, target: string, ratio: number): string {
    const b = this.hexToRgb(base);
    const t = this.hexToRgb(target);
    if (!b || !t) return base;
    const r = Math.round(b.r + (t.r - b.r) * ratio);
    const g = Math.round(b.g + (t.g - b.g) * ratio);
    const bl = Math.round(b.b + (t.b - b.b) * ratio);
    return `rgb(${r}, ${g}, ${bl})`;
  }

  private hexToRgb(
    hex: string
  ): { r: number; g: number; b: number } | null {
    const clean = hex.replace("#", "");
    const full =
      clean.length === 3
        ? clean
            .split("")
            .map((c) => c + c)
            .join("")
        : clean;

    if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;

    const value = parseInt(full, 16);
    return {
      r: (value >> 16) & 255,
      g: (value >> 8) & 255,
      b: value & 255,
    };
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius);
    ctx.arcTo(x, y, x + width, y, radius);
    ctx.closePath();
  }

  async detectSceneCategory(scene: SceneModel): Promise<void> {
    if (scene.type !== "image" || !scene.imageEl) return;
    this.detecting = true;
    this.detectingSceneId = scene.id;
    await new Promise(r => setTimeout(r, 0));
    const img = scene.imageEl as HTMLImageElement;
    const cat = this.analyzeImageCategory(img);
    this.applySmartPreset(scene, cat);
    this.detecting = false;
    this.detectingSceneId = "";
  }

  applySmartPreset(scene: SceneModel, category: SceneCategory): void {
    scene.category = category;
    const preset = this.categoryPresetsMap[category];
    if (!preset) return;
    scene.motion = preset.motion;
    scene.envEffect = preset.envEffect;
    scene.microMotion = preset.microMotion;
    scene.particleOverlay = preset.particleOverlay;
    scene.zoom = preset.zoom;
    if (preset.overlay) scene.overlay = preset.overlay;
    if (preset.bgColor) scene.bgColor = preset.bgColor;
  }

  applyActionPreset(scene: SceneModel, action: { motion: MotionPreset; envEffect: EnvEffect; particle: ParticleStyle; zoom: number; microMotion?: MicroMotion }): void {
    scene.motion = action.motion;
    scene.envEffect = action.envEffect;
    scene.particleOverlay = action.particle;
    scene.zoom = action.zoom;
    if (action.microMotion) scene.microMotion = action.microMotion;
  }

  getCategoryLabel(cat: string): string {
    const labels: Record<string, string> = {
      auto: "Auto", portrait: "Portrait", animal: "Animal", devotional: "Devotional",
      landscape: "Landscape", nature: "Nature", kids: "Kids", wedding: "Wedding",
      couple: "Couple", product: "Product", cartoon: "Cartoon", business: "Business"
    };
    return labels[cat] ?? cat;
  }

  getCategoryIcon(cat: string): string {
    const icons: Record<string, string> = {
      auto: "🤖", portrait: "🧑", animal: "🐾", devotional: "🙏",
      landscape: "🌄", nature: "🌿", kids: "🧒", wedding: "💍",
      couple: "💑", product: "📦", cartoon: "🎨", business: "💼"
    };
    return icons[cat] ?? "✨";
  }

  trackByActionGroup(_: number, g: { group: string }): string { return g.group; }
  trackByActionKey(_: number, a: { key: string }): string { return a.key; }

  private analyzeImageCategory(img: HTMLImageElement): SceneCategory {
    const canvas = document.createElement("canvas");
    const size = 80;
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "auto";
    ctx.drawImage(img, 0, 0, size, size);
    const data = ctx.getImageData(0, 0, size, size).data;
    let skinCount = 0, greenCount = 0, warmCount = 0, whiteCount = 0, total = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      total++;
      if (r > 180 && g > 120 && b > 80 && r > g && g > b) skinCount++;
      if (g > r && g > b && g > 80) greenCount++;
      if (r > 200 && g > 150 && b < 120) warmCount++;
      if (r > 220 && g > 220 && b > 220) whiteCount++;
    }
    const skinR = skinCount / total, greenR = greenCount / total;
    const warmR = warmCount / total, whiteR = whiteCount / total;
    if (skinR > 0.28) return "portrait";
    if (greenR > 0.35) return "nature";
    if (warmR > 0.3) return "devotional";
    if (whiteR > 0.4) return "product";
    return "landscape";
  }

  private drawEnvEffect(ctx: CanvasRenderingContext2D, scene: SceneModel, progress: number): void {
    const effect = scene.envEffect || "none";
    if (effect === "none") return;
    const W = this.editorWidth, H = this.editorHeight;
    const t = progress * scene.duration;

    if (effect === "rain") {
      ctx.save();
      ctx.strokeStyle = "rgba(174,214,241,0.55)";
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 60; i++) {
        const seed = i * 137.508;
        const x = ((seed * 7.3 + t * 180) % W);
        const y = ((seed * 3.1 + t * 420) % (H + 60)) - 30;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 4, y + 18);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (effect === "snow") {
      ctx.save();
      for (let i = 0; i < 55; i++) {
        const seed = i * 97.3;
        const x = (seed * 11.1 + t * 30) % W;
        const y = (seed * 5.7 + t * 80) % H;
        const r = 2 + (seed % 3);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,0.75)";
        ctx.fill();
      }
      ctx.restore();
    }

    if (effect === "fog") {
      ctx.save();
      const grad = ctx.createLinearGradient(0, H * 0.6, 0, H);
      grad.addColorStop(0, "rgba(255,255,255,0)");
      grad.addColorStop(1, `rgba(255,255,255,${0.35 + Math.sin(t * 0.8) * 0.08})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    if (effect === "dust") {
      ctx.save();
      for (let i = 0; i < 40; i++) {
        const seed = i * 53.7;
        const x = (seed * 9.1 + t * 60) % W;
        const y = (seed * 4.3 + t * 25) % H;
        const r = 1 + (seed % 2.5);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(210,180,140,${0.3 + (seed % 0.3)})`;
        ctx.fill();
      }
      ctx.restore();
    }

    if (effect === "sun-rays") {
      ctx.save();
      const cx = W * 0.15, cy = H * 0.12;
      const alpha = 0.12 + Math.sin(t * 1.2) * 0.04;
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 0.7 + 0.1;
        const grad = ctx.createLinearGradient(cx, cy, cx + Math.cos(angle) * W, cy + Math.sin(angle) * H);
        grad.addColorStop(0, `rgba(255,245,180,${alpha})`);
        grad.addColorStop(1, "rgba(255,245,180,0)");
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(angle - 0.06) * W * 1.5, cy + Math.sin(angle - 0.06) * H * 1.5);
        ctx.lineTo(cx + Math.cos(angle + 0.06) * W * 1.5, cy + Math.sin(angle + 0.06) * H * 1.5);
        ctx.fillStyle = grad;
        ctx.fill();
      }
      ctx.restore();
    }

    if (effect === "divine-particles") {
      ctx.save();
      for (let i = 0; i < 50; i++) {
        const seed = i * 71.3;
        const x = (seed * 13 + Math.sin(t * 0.7 + seed) * 30) % W;
        const y = H - ((seed * 8.1 + t * 55) % H);
        const r = 1.5 + (seed % 2);
        const alpha = 0.4 + Math.sin(t * 2 + seed) * 0.3;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,230,100,${alpha})`;
        ctx.shadowBlur = 6;
        ctx.shadowColor = "rgba(255,200,50,0.8)";
        ctx.fill();
      }
      ctx.restore();
    }

    if (effect === "fire-glow") {
      ctx.save();
      const grad = ctx.createRadialGradient(W / 2, H, 0, W / 2, H, H * 0.6);
      const flicker = 0.18 + Math.sin(t * 8) * 0.04;
      grad.addColorStop(0, `rgba(255,120,0,${flicker})`);
      grad.addColorStop(0.5, `rgba(255,60,0,${flicker * 0.5})`);
      grad.addColorStop(1, "rgba(255,0,0,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    if (effect === "aura-pulse") {
      ctx.save();
      const cx = W / 2, cy = H * 0.38;
      for (let ring = 0; ring < 3; ring++) {
        const phase = (t * 1.4 + ring * 0.4) % 1;
        const r = 60 + phase * 220;
        const alpha = (1 - phase) * 0.22;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(160,100,255,${alpha})`;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.restore();
    }

    if (effect === "floating-flowers" || effect === "rain-petals") {
      ctx.save();
      const color = effect === "floating-flowers" ? "255,182,193" : "255,105,180";
      for (let i = 0; i < 35; i++) {
        const seed = i * 61.8;
        const x = (seed * 11.3 + Math.sin(t * 0.5 + seed) * 40) % W;
        const y = (seed * 7.1 + t * (effect === "rain-petals" ? 120 : 55)) % H;
        const size = 5 + (seed % 7);
        const rot = t * 1.5 + seed;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.beginPath();
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          ctx.ellipse(Math.cos(a) * size * 0.6, Math.sin(a) * size * 0.6, size * 0.4, size * 0.2, a, 0, Math.PI * 2);
        }
        ctx.fillStyle = `rgba(${color},0.6)`;
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  }
}