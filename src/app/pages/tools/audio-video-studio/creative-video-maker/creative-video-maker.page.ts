import { CommonModule } from "@angular/common";
import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";

type MotionPreset =
  | "zoom-in"
  | "zoom-out"
  | "pan-left"
  | "pan-right"
  | "pan-up"
  | "pan-down"
  | "drift-left"
  | "drift-right"
  | "float"
  | "pulse"
  | "ken-burns"
  | "none";
type AspectPreset = "9:16" | "16:9" | "1:1";
type TransitionPreset = "fade" | "cross-zoom";
type ExportModalState = "hidden" | "rendering" | "ready" | "error";
type PublishTargetId =
  | "custom"
  | "youtube-video"
  | "youtube-short"
  | "instagram-reel"
  | "instagram-story"
  | "facebook-reel"
  | "facebook-story";
type MotionPackId = "template" | "smooth" | "live" | "cinematic" | "calm";
type TimingMode = "best-auto" | "target-total";


interface SlideAsset {
  id: string;
  name: string;
  file: File;
  url: string;
  image: HTMLImageElement;
  duration: number;
  caption: string;
  motion: MotionPreset;
  overlay: number;
}

interface RecordedClip {
  id: string;
  name: string;
  url: string;
  blob: Blob;
  duration: number;
}

interface TemplatePreset {
  id: string;
  label: string;
  emoji: string;
  description: string;
  aspect: AspectPreset;
  transition: TransitionPreset;
  slideDuration: number;
  overlay: number;
  watermark: string;
  captionExample: string;
  motions: MotionPreset[];
  musicTitleSample: string;
  outroTitle: string;
  outroMessage: string;
  outroPrimaryAction: string;
  outroSecondaryActions: string;
}

interface AudioPreset {
  id: string;
  label: string;
  emoji: string;
  description: string;
  src: string;
  templates: string[];
  musicTitle: string;
}

interface PublishTargetPreset {
  id: PublishTargetId;
  label: string;
  emoji: string;
  description: string;
  aspect?: AspectPreset;
  fps?: number;
  transition?: TransitionPreset;
  transitionDuration?: number;
  defaultSlideDuration?: number;
  outroDuration?: number;
}

interface MotionPackPreset {
  id: MotionPackId;
  label: string;
  emoji: string;
  description: string;
  motions: MotionPreset[];
}

interface ScheduledAudioNode {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

@Component({
  standalone: true,
  selector: "app-creative-video-maker-page",
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./creative-video-maker.page.html",
  styleUrls: ["./creative-video-maker.page.scss"],
})
export class CreativeVideoMakerPage implements AfterViewInit, OnDestroy {
  @ViewChild("previewCanvas")
  previewCanvasRef?: ElementRef<HTMLCanvasElement>;

  @ViewChild("liveVideo")
  liveVideoRef?: ElementRef<HTMLVideoElement>;

  @ViewChild("templateScroller")
  templateScrollerRef?: ElementRef<HTMLDivElement>;

  @ViewChild("audioPresetScroller")
  audioPresetScrollerRef?: ElementRef<HTMLDivElement>;

  protected aspectPreset: AspectPreset = "9:16";
  protected transition: TransitionPreset = "fade";

  protected canvasWidth = 1080;
  protected canvasHeight = 1920;
  protected fps = 30;

  protected defaultSlideDuration = 3;
  protected transitionDuration = 0.55;

  protected watermarkText = "smartutilitiesai.com";

  protected slides: SlideAsset[] = [];

  protected audioUrl = "";
  protected audioFileName = "";
  protected audioDuration = 0;
  protected audioVolume = 0.95;
  protected audioLoopEnabled = true;
  protected seamlessAudioBlendEnabled = true;
  protected audioLoopCrossfade = 0.18;
  protected selectedAudioPresetId = "";
  protected selectedPublishTargetId: PublishTargetId = "custom";
  protected selectedMotionPackId: MotionPackId = "template";
  protected timingMode: TimingMode = "best-auto";
  protected targetVideoMinutes = 1;
  protected targetVideoSeconds = 0;

  protected previewCurrentTime = 0;
  protected previewPlaying = false;

  protected cameraReady = false;
  protected recording = false;
  protected recordedClips: RecordedClip[] = [];

  protected statusText =
    "Add photos, choose a template, include music, preview, and export locally.";

  protected exportModalState: ExportModalState = "hidden";
  protected exportProgress = 0;
  protected exportStatusText = "";
  protected pendingExportBlob: Blob | null = null;
  protected pendingExportFileName = "";

  protected selectedTemplateId = "story";

  protected musicTitleText = "";
  protected showMusicTitle = true;

  protected outroEnabled = true;
  protected outroTitle = "Subscribe for more";
  protected outroMessage = "Like, share, and stay connected for more videos.";
  protected outroPrimaryAction = "Subscribe";
  protected outroSecondaryActions = "Like • Share";
  protected outroDuration = 2.8;

  // hidden by default to save space
  protected templatesCollapsed = true;
  protected audioPresetsCollapsed = true;

  protected readonly motionOptions: Array<{ value: MotionPreset; label: string }> = [
    { value: "zoom-in", label: "Zoom in" },
    { value: "zoom-out", label: "Zoom out" },
    { value: "pan-left", label: "Pan left" },
    { value: "pan-right", label: "Pan right" },
    { value: "pan-up", label: "Pan up" },
    { value: "pan-down", label: "Pan down" },
    { value: "drift-left", label: "Drift left" },
    { value: "drift-right", label: "Drift right" },
    { value: "float", label: "Float" },
    { value: "pulse", label: "Pulse zoom" },
    { value: "ken-burns", label: "Ken Burns" },
    { value: "none", label: "Still" },
  ];

  protected readonly publishTargets: PublishTargetPreset[] = [
    {
      id: "custom",
      label: "Template default",
      emoji: "🎛️",
      description: "Keep the template layout and timing you already chose.",
    },
    {
      id: "youtube-video",
      label: "YouTube video",
      emoji: "▶️",
      description: "Landscape 16:9 with steady pacing for normal uploads.",
      aspect: "16:9",
      fps: 30,
      transition: "cross-zoom",
      transitionDuration: 0.55,
      defaultSlideDuration: 3.2,
      outroDuration: 2.8,
    },
    {
      id: "youtube-short",
      label: "YouTube Short",
      emoji: "📱",
      description: "Vertical 9:16 with quicker timing for short-form video.",
      aspect: "9:16",
      fps: 30,
      transition: "fade",
      transitionDuration: 0.4,
      defaultSlideDuration: 2.5,
      outroDuration: 1.8,
    },
    {
      id: "instagram-reel",
      label: "Instagram Reel",
      emoji: "✨",
      description: "Vertical reel pacing with faster scene movement.",
      aspect: "9:16",
      fps: 30,
      transition: "cross-zoom",
      transitionDuration: 0.38,
      defaultSlideDuration: 2.3,
      outroDuration: 1.6,
    },
    {
      id: "instagram-story",
      label: "Instagram Story",
      emoji: "📸",
      description: "Quick vertical story format with short CTA ending.",
      aspect: "9:16",
      fps: 30,
      transition: "fade",
      transitionDuration: 0.32,
      defaultSlideDuration: 2.1,
      outroDuration: 1.4,
    },
    {
      id: "facebook-reel",
      label: "Facebook Reel",
      emoji: "🎬",
      description: "Vertical reel-friendly export with balanced speed.",
      aspect: "9:16",
      fps: 30,
      transition: "cross-zoom",
      transitionDuration: 0.42,
      defaultSlideDuration: 2.6,
      outroDuration: 1.8,
    },
    {
      id: "facebook-story",
      label: "Facebook Story",
      emoji: "🟦",
      description: "Vertical story layout with shorter scenes and lighter outro.",
      aspect: "9:16",
      fps: 30,
      transition: "fade",
      transitionDuration: 0.3,
      defaultSlideDuration: 2.1,
      outroDuration: 1.4,
    },
  ];

  protected readonly motionPacks: MotionPackPreset[] = [
    {
      id: "template",
      label: "Template mix",
      emoji: "🎞️",
      description: "Use the motion style that belongs to the selected template.",
      motions: [],
    },
    {
      id: "smooth",
      label: "Smooth",
      emoji: "🌊",
      description: "Gentle moves for family, devotional, and memory videos.",
      motions: ["zoom-in", "float", "zoom-out", "pan-right", "pan-left"],
    },
    {
      id: "live",
      label: "Live feel",
      emoji: "⚡",
      description: "More energetic movement for reels, promos, and shorts.",
      motions: ["ken-burns", "drift-left", "drift-right", "pulse", "pan-up", "pan-down"],
    },
    {
      id: "cinematic",
      label: "Cinematic",
      emoji: "🎥",
      description: "Classic dramatic camera motion for premium storytelling.",
      motions: ["zoom-in", "ken-burns", "pan-left", "zoom-out", "pan-right"],
    },
    {
      id: "calm",
      label: "Calm",
      emoji: "🫧",
      description: "Slow subtle movement for meditation and peaceful slideshows.",
      motions: ["float", "zoom-in", "none", "pan-up", "zoom-out"],
    },
  ];

  protected readonly musicTitleSamples: string[] = [
    "Story Background Theme",
    "Epic Journey Theme",
    "Kids Story Melody",
    "Knowledge Capsule Tune",
    "History Documentary Score",
    "Bhajan Devotional Mix",
    "Om Mantra Flow",
    "Meditation Ambient Soundscape",
  ];

  protected readonly outroSamples = [
    {
      title: "Subscribe for more",
      message: "Like, share, and subscribe for more creative videos.",
      primaryAction: "Subscribe",
      secondaryActions: "Like • Share",
    },
    {
      title: "Thanks for watching",
      message: "Share this video with your friends and family.",
      primaryAction: "Share now",
      secondaryActions: "Like • Follow",
    },
    {
      title: "Stay connected",
      message: "Follow for more stories, reels, and useful content.",
      primaryAction: "Follow",
      secondaryActions: "Like • Save",
    },
    {
      title: "Support the channel",
      message: "Subscribe and share to help us create more content.",
      primaryAction: "Subscribe",
      secondaryActions: "Like • Share",
    },
  ];

  protected readonly durationQuickPresets = [
    { label: "15s", seconds: 15 },
    { label: "30s", seconds: 30 },
    { label: "45s", seconds: 45 },
    { label: "60s", seconds: 60 },
    { label: "90s", seconds: 90 },
  ];

  protected readonly templatePresets: TemplatePreset[] = [
    {
      id: "story",
      label: "Story",
      emoji: "📖",
      description:
        "Balanced storytelling template for personal, family, and life-moment videos.",
      aspect: "9:16",
      transition: "fade",
      slideDuration: 3.2,
      overlay: 0.3,
      watermark: "smartutilitiesai.com",
      captionExample: "Every picture tells a story",
      motions: ["zoom-in", "pan-right", "zoom-out", "pan-left"],
      musicTitleSample: "Story Background Theme",
      outroTitle: "Thanks for watching",
      outroMessage: "Like, share, and subscribe for more beautiful stories.",
      outroPrimaryAction: "Subscribe",
      outroSecondaryActions: "Like • Share",
    },
    {
      id: "epic-story",
      label: "Epic Story",
      emoji: "🔥",
      description: "Bold cinematic storytelling with dramatic pacing and impact.",
      aspect: "16:9",
      transition: "cross-zoom",
      slideDuration: 2.8,
      overlay: 0.24,
      watermark: "smartutilitiesai.com",
      captionExample: "A journey bigger than words",
      motions: ["zoom-in", "pan-left", "pan-right", "zoom-out"],
      musicTitleSample: "Epic Journey Theme",
      outroTitle: "Continue the journey",
      outroMessage: "Subscribe and share for more epic visual stories.",
      outroPrimaryAction: "Subscribe",
      outroSecondaryActions: "Like • Share",
    },
    {
      id: "kids-story",
      label: "Kids Story",
      emoji: "🧸",
      description:
        "Warm, colorful, playful template for children’s stories and learning reels.",
      aspect: "9:16",
      transition: "fade",
      slideDuration: 3.4,
      overlay: 0.22,
      watermark: "smartutilitiesai.com",
      captionExample: "A magical little story begins",
      motions: ["pan-right", "zoom-in", "pan-left", "none"],
      musicTitleSample: "Kids Story Melody",
      outroTitle: "See you in the next story",
      outroMessage: "Like, share, and follow for more fun kids stories.",
      outroPrimaryAction: "Follow",
      outroSecondaryActions: "Like • Share",
    },
    {
      id: "knowledge",
      label: "Knowledge",
      emoji: "🧠",
      description:
        "Clean informative style for educational explainers and short knowledge videos.",
      aspect: "9:16",
      transition: "fade",
      slideDuration: 3,
      overlay: 0.34,
      watermark: "smartutilitiesai.com",
      captionExample: "Learn something valuable today",
      motions: ["none", "zoom-in", "pan-left", "zoom-out"],
      musicTitleSample: "Knowledge Capsule Tune",
      outroTitle: "Learn more with us",
      outroMessage: "Like, share, and subscribe for more knowledge content.",
      outroPrimaryAction: "Subscribe",
      outroSecondaryActions: "Like • Share",
    },
    {
      id: "history",
      label: "History",
      emoji: "🏛️",
      description:
        "Documentary-style pacing for historical stories, culture, and heritage.",
      aspect: "16:9",
      transition: "cross-zoom",
      slideDuration: 3.6,
      overlay: 0.4,
      watermark: "smartutilitiesai.com",
      captionExample: "A story from the past still shapes today",
      motions: ["zoom-out", "pan-left", "none", "zoom-in"],
      musicTitleSample: "History Documentary Score",
      outroTitle: "Preserve the story",
      outroMessage: "Share this history story and subscribe for more.",
      outroPrimaryAction: "Subscribe",
      outroSecondaryActions: "Like • Share",
    },
    {
      id: "bhajan",
      label: "Bhajan",
      emoji: "🙏",
      description:
        "Devotional visual flow for bhajans, temple moments, and spiritual slideshows.",
      aspect: "9:16",
      transition: "fade",
      slideDuration: 4,
      overlay: 0.26,
      watermark: "smartutilitiesai.com",
      captionExample: "Bhakti, peace, and devotion",
      motions: ["zoom-in", "none", "zoom-out", "pan-right"],
      musicTitleSample: "Bhajan Devotional Mix",
      outroTitle: "Jai Shri Ram",
      outroMessage: "Share devotion and subscribe for more bhajan videos.",
      outroPrimaryAction: "Subscribe",
      outroSecondaryActions: "Like • Share",
    },
    {
      id: "mantras",
      label: "Mantras",
      emoji: "🕉️",
      description:
        "Sacred calm layout for mantra visuals, chanting clips, and spiritual reels.",
      aspect: "9:16",
      transition: "fade",
      slideDuration: 4.2,
      overlay: 0.28,
      watermark: "smartutilitiesai.com",
      captionExample: "Om peace and divine energy",
      motions: ["none", "zoom-in", "none", "zoom-out"],
      musicTitleSample: "Om Mantra Flow",
      outroTitle: "Om Shanti",
      outroMessage: "Like, share, and follow for more mantra videos.",
      outroPrimaryAction: "Follow",
      outroSecondaryActions: "Like • Share",
    },
    {
      id: "meditation",
      label: "Meditation",
      emoji: "🧘",
      description:
        "Soft, peaceful visuals for meditation, calming messages, and ambient content.",
      aspect: "9:16",
      transition: "fade",
      slideDuration: 4.5,
      overlay: 0.2,
      watermark: "smartutilitiesai.com",
      captionExample: "Breathe in calm, breathe out stress",
      motions: ["none", "zoom-in", "zoom-out", "none"],
      musicTitleSample: "Meditation Ambient Soundscape",
      outroTitle: "Stay peaceful",
      outroMessage: "Share calm and subscribe for more meditation visuals.",
      outroPrimaryAction: "Subscribe",
      outroSecondaryActions: "Like • Share",
    },
    {
      id: "festival-glow",
      label: "Festival Glow",
      emoji: "✨",
      description:
        "Bright, emotional, festive styling for wishes and celebrations.",
      aspect: "9:16",
      transition: "cross-zoom",
      slideDuration: 3,
      overlay: 0.28,
      watermark: "smartutilitiesai.com",
      captionExample: "Celebrate the moment with joy and color",
      motions: ["zoom-in", "pan-right", "zoom-out", "pan-left"],
      musicTitleSample: "Festival Celebration Mix",
      outroTitle: "Share the celebration",
      outroMessage: "Like, share, and subscribe for more festive videos.",
      outroPrimaryAction: "Subscribe",
      outroSecondaryActions: "Like • Share",
    },
    {
      id: "memory-reel",
      label: "Memory Reel",
      emoji: "📸",
      description:
        "Smooth storytelling for memories, family moments, and travel reels.",
      aspect: "9:16",
      transition: "fade",
      slideDuration: 3.6,
      overlay: 0.36,
      watermark: "smartutilitiesai.com",
      captionExample: "Moments that stay with us forever",
      motions: ["zoom-in", "zoom-out", "none", "pan-left"],
      musicTitleSample: "Memory Reel Track",
      outroTitle: "Keep the memories alive",
      outroMessage: "Share this reel and subscribe for more memories.",
      outroPrimaryAction: "Subscribe",
      outroSecondaryActions: "Like • Share",
    },
    {
      id: "promo-bold",
      label: "Promo Bold",
      emoji: "🚀",
      description:
        "Fast promo pacing for social ads, launches, and showcase videos.",
      aspect: "16:9",
      transition: "cross-zoom",
      slideDuration: 2.1,
      overlay: 0.22,
      watermark: "smartutilitiesai.com",
      captionExample: "Create, promote, and impress in minutes",
      motions: ["pan-left", "pan-right", "zoom-in", "none"],
      musicTitleSample: "Promo Ad Beat",
      outroTitle: "Follow for more updates",
      outroMessage: "Like, share, and subscribe for more launches and promos.",
      outroPrimaryAction: "Follow",
      outroSecondaryActions: "Like • Share",
    },
    {
      id: "minimal-clean",
      label: "Minimal Clean",
      emoji: "🤍",
      description:
        "Elegant clean look for portfolios, product stories, and calm visuals.",
      aspect: "1:1",
      transition: "fade",
      slideDuration: 3.2,
      overlay: 0.18,
      watermark: "smartutilitiesai.com",
      captionExample: "Simple visuals with a premium finish",
      motions: ["none", "zoom-in", "zoom-out", "none"],
      musicTitleSample: "Clean Minimal Theme",
      outroTitle: "Thanks for watching",
      outroMessage: "Like, share, and follow for more premium videos.",
      outroPrimaryAction: "Follow",
      outroSecondaryActions: "Like • Share",
    },
  ];

  protected readonly audioPresets: AudioPreset[] = [
    {
      id: "story-soft-piano",
      label: "Soft Story Piano",
      emoji: "🎹",
      description: "Gentle storytelling background",
      src: "assets/audio-templates/story/story-soft-piano.mp3",
      templates: ["story", "memory-reel", "minimal-clean"],
      musicTitle: "Soft Story Piano",
    },
    {
      id: "story-emotional",
      label: "Emotional Story",
      emoji: "🎼",
      description: "Warm emotional cinematic music",
      src: "assets/audio-templates/story/story-emotional.mp3",
      templates: ["story", "memory-reel"],
      musicTitle: "Emotional Story Theme",
    },
    {
      id: "epic-rise",
      label: "Epic Rise",
      emoji: "🔥",
      description: "Big cinematic rise and power",
      src: "assets/audio-templates/epic/epic-rise.mp3",
      templates: ["epic-story", "history", "promo-bold"],
      musicTitle: "Epic Rise",
    },
    {
      id: "epic-trailer",
      label: "Trailer Impact",
      emoji: "🎬",
      description: "Trailer style dramatic sound",
      src: "assets/audio-templates/epic/trailer-impact.mp3",
      templates: ["epic-story", "history"],
      musicTitle: "Trailer Impact",
    },
    {
      id: "kids-happy",
      label: "Happy Kids Tune",
      emoji: "🧸",
      description: "Cute playful children’s melody",
      src: "assets/audio-templates/kids/kids-happy.mp3",
      templates: ["kids-story"],
      musicTitle: "Happy Kids Tune",
    },
    {
      id: "kids-fun",
      label: "Fun Learning Beat",
      emoji: "🎈",
      description: "Bright fun audio for kids reels",
      src: "assets/audio-templates/kids/kids-fun-learning.mp3",
      templates: ["kids-story", "knowledge"],
      musicTitle: "Fun Learning Beat",
    },
    {
      id: "knowledge-clean",
      label: "Clean Knowledge",
      emoji: "🧠",
      description: "Clear modern explainer soundtrack",
      src: "assets/audio-templates/knowledge/knowledge-clean.mp3",
      templates: ["knowledge", "minimal-clean"],
      musicTitle: "Clean Knowledge",
    },
    {
      id: "history-documentary",
      label: "Documentary Score",
      emoji: "🏛️",
      description: "Historical and documentary mood",
      src: "assets/audio-templates/history/history-documentary.mp3",
      templates: ["history"],
      musicTitle: "Documentary Score",
    },
    {
      id: "bhajan-devotional",
      label: "Bhajan Devotional",
      emoji: "🙏",
      description: "Soft devotional bhajan backing",
      src: "assets/audio-templates/devotional/bhajan-devotional.mp3",
      templates: ["bhajan"],
      musicTitle: "Bhajan Devotional",
    },
    {
      id: "mantra-om",
      label: "Om Chant Flow",
      emoji: "🕉️",
      description: "Sacred mantra ambience",
      src: "assets/audio-templates/devotional/om-chant-flow.mp3",
      templates: ["mantras"],
      musicTitle: "Om Chant Flow",
    },
    {
      id: "meditation-calm",
      label: "Calm Meditation",
      emoji: "🧘",
      description: "Peaceful ambient meditation music",
      src: "assets/audio-templates/meditation/calm-meditation.mp3",
      templates: ["meditation"],
      musicTitle: "Calm Meditation",
    },
    {
      id: "festival-celebration",
      label: "Festival Celebration",
      emoji: "✨",
      description: "Bright celebration background score",
      src: "assets/audio-templates/festival/festival-celebration.mp3",
      templates: ["festival-glow"],
      musicTitle: "Festival Celebration",
    },
    {
      id: "promo-fast",
      label: "Fast Promo Beat",
      emoji: "🚀",
      description: "Quick high-energy promo music",
      src: "assets/audio-templates/promo/promo-fast-beat.mp3",
      templates: ["promo-bold"],
      musicTitle: "Fast Promo Beat",
    },
  ];

  private previewRaf = 0;
  private previewStartedAt = 0;
  private previewAudio: HTMLAudioElement | null = null;
  private previewAudioContext: AudioContext | null = null;
  private previewScheduledAudio: ScheduledAudioNode[] = [];
  private decodedAudioBuffer: AudioBuffer | null = null;

  private liveStream: MediaStream | null = null;
  private cameraRecorder: MediaRecorder | null = null;
  private cameraChunks: Blob[] = [];

  ngAfterViewInit(): void {
    this.applyTemplate(this.selectedTemplateId, false);
    this.repaintPreview();
  }

  ngOnDestroy(): void {
    this.stopPreview(true);
    this.stopCamera();

    for (const slide of this.slides) {
      URL.revokeObjectURL(slide.url);
    }

    for (const clip of this.recordedClips) {
      URL.revokeObjectURL(clip.url);
    }

    this.releaseAudioUrlIfNeeded();
  }

  protected get totalSlides(): number {
    return this.slides.length;
  }

  private get slidesDuration(): number {
    return this.slides.reduce(
      (sum, slide) => sum + this.safeDuration(slide.duration),
      0
    );
  }

  protected get totalDuration(): number {
    return this.slidesDuration + (this.outroEnabled ? this.safeDuration(this.outroDuration) : 0);
  }

  protected get previewSliderMax(): number {
    return this.totalDuration > 0 ? this.totalDuration : 0.01;
  }

  protected get canPreview(): boolean {
    return this.totalSlides > 0;
  }

  protected get canExport(): boolean {
    return this.totalSlides > 0 && this.exportModalState !== "rendering";
  }

  protected get aspectLabel(): string {
    return `${this.canvasWidth} × ${this.canvasHeight}`;
  }

  protected get activeTemplate(): TemplatePreset {
    return (
      this.templatePresets.find((item) => item.id === this.selectedTemplateId) ??
      this.templatePresets[0]
    );
  }

  protected get filteredAudioPresets(): AudioPreset[] {
    const exact = this.audioPresets.filter((item) =>
      item.templates.includes(this.selectedTemplateId)
    );
    return exact.length ? exact : this.audioPresets;
  }

  protected get manualTargetDurationSeconds(): number {
    const minutes = Number.isFinite(this.targetVideoMinutes) ? this.targetVideoMinutes : 0;
    const seconds = Number.isFinite(this.targetVideoSeconds) ? this.targetVideoSeconds : 0;

    return this.clamp(Math.round(minutes * 60 + seconds), 5, 1800);
  }

  protected get recommendedTargetDurationSeconds(): number {
    const slideCount = Math.max(1, this.slides.length || 1);
    const base = slideCount * this.safeDuration(this.defaultSlideDuration) + (this.outroEnabled ? this.safeDuration(this.outroDuration) : 0);

    switch (this.selectedPublishTargetId) {
      case "youtube-short":
      case "instagram-reel":
      case "facebook-reel":
        return Math.round(this.clamp(base, 15, 60));
      case "instagram-story":
      case "facebook-story":
        return Math.round(this.clamp(base, 8, 45));
      case "youtube-video":
        return Math.round(this.clamp(base, 20, 180));
      default:
        return Math.round(this.clamp(base, 12, 120));
    }
  }

  protected get smartTimingSummary(): string {
    const target = this.timingMode === "best-auto"
      ? this.recommendedTargetDurationSeconds
      : this.manualTargetDurationSeconds;

    return `Best auto can size each frame for you. Current smart target: ${this.formatSeconds(target)} total. You can still adjust every image below.`;
  }

  protected trackSlide(_: number, slide: SlideAsset): string {
    return slide.id;
  }

  protected trackClip(_: number, clip: RecordedClip): string {
    return clip.id;
  }

  protected isTemplateActive(id: string): boolean {
    return this.selectedTemplateId === id;
  }

  protected isAudioPresetActive(id: string): boolean {
    return this.selectedAudioPresetId === id;
  }

  protected isPublishTargetActive(id: PublishTargetId): boolean {
    return this.selectedPublishTargetId === id;
  }

  protected isMotionPackActive(id: MotionPackId): boolean {
    return this.selectedMotionPackId === id;
  }

  protected applyTimingMode(mode: TimingMode): void {
    this.timingMode = mode;

    if (mode === "best-auto") {
      this.applySmartTiming();
    }
  }

  protected applyDurationPreset(seconds: number): void {
    const safeSeconds = this.clamp(Math.round(seconds), 5, 1800);
    this.timingMode = "target-total";
    this.targetVideoMinutes = Math.floor(safeSeconds / 60);
    this.targetVideoSeconds = safeSeconds % 60;
    this.applySmartTiming();
  }

  protected applySmartTiming(): void {
    if (!this.slides.length) {
      this.statusText = "Add photo scenes first, then smart timing can fit the whole video for you.";
      return;
    }

    const targetTotal = this.timingMode === "best-auto"
      ? this.recommendedTargetDurationSeconds
      : this.manualTargetDurationSeconds;

    const outro = this.outroEnabled ? this.safeDuration(this.outroDuration) : 0;
    const minimumPerSlide = 1.1;
    const maximumPerSlide = 8;
    const minimumSlidesTotal = this.slides.length * minimumPerSlide;
    const availableForSlides = Math.max(minimumSlidesTotal, targetTotal - outro);
    const computedPerSlide = this.clamp(availableForSlides / this.slides.length, minimumPerSlide, maximumPerSlide);

    this.slides = this.slides.map((slide) => ({
      ...slide,
      duration: Number(computedPerSlide.toFixed(2)),
    }));

    const actualTotal = this.slides.length * computedPerSlide + outro;
    this.statusText =
      this.timingMode === "best-auto"
        ? `Best timing applied. Each image now uses about ${computedPerSlide.toFixed(1)}s for a ${this.formatSeconds(actualTotal)} video.`
        : `Custom target timing applied. Each image now uses about ${computedPerSlide.toFixed(1)}s for a ${this.formatSeconds(actualTotal)} video.`;

    this.onPreviewSettingsChange();
  }

  protected applyPublishTarget(targetId: PublishTargetId): void {
    const target = this.publishTargets.find((item) => item.id === targetId);
    if (!target) return;

    this.selectedPublishTargetId = target.id;

    if (target.aspect) {
      this.applyAspect(target.aspect);
    }

    if (typeof target.fps === "number") {
      this.fps = target.fps;
    }

    if (target.transition) {
      this.transition = target.transition;
    }

    if (typeof target.transitionDuration === "number") {
      this.transitionDuration = this.clamp(target.transitionDuration, 0.2, 1.5);
    }

    if (typeof target.defaultSlideDuration === "number") {
      this.defaultSlideDuration = this.safeDuration(target.defaultSlideDuration);
    }

    if (typeof target.outroDuration === "number") {
      this.outroDuration = this.safeDuration(target.outroDuration);
    }

    this.statusText =
      target.id === "custom"
        ? "Template-driven export settings restored."
        : `${target.label} export preset applied.`;

    if (this.slides.length) {
      this.applySmartTiming();
      return;
    }

    this.onPreviewSettingsChange();
  }

  protected applyMotionPack(packId: MotionPackId, refreshSlides = true): void {
    const pack = this.motionPacks.find((item) => item.id === packId);
    if (!pack) return;

    this.selectedMotionPackId = pack.id;

    if (refreshSlides && this.slides.length) {
      const motions = this.getMotionSequenceForPack(pack.id);
      this.slides = this.slides.map((slide, index) => ({
        ...slide,
        motion: motions[index % motions.length],
      }));

      this.statusText = `${pack.label} animation pack applied.`;
      this.repaintPreview();
    }
  }

  protected onAudioSettingsChange(): void {
    if (this.previewPlaying) {
      void this.playPreviewAudio();
    }

    this.repaintPreview();
  }

  protected toggleTemplateChooser(): void {
    this.templatesCollapsed = !this.templatesCollapsed;
  }

  protected toggleAudioPresetChooser(): void {
    this.audioPresetsCollapsed = !this.audioPresetsCollapsed;
  }

  protected scrollTemplateRow(direction: -1 | 1): void {
    const el = this.templateScrollerRef?.nativeElement;
    if (!el) return;

    const amount = Math.max(280, el.clientWidth * 0.78);
    el.scrollBy({
      left: direction * amount,
      behavior: "smooth",
    });
  }

  protected scrollAudioPresetRow(direction: -1 | 1): void {
    const el = this.audioPresetScrollerRef?.nativeElement;
    if (!el) return;

    const amount = Math.max(260, el.clientWidth * 0.76);
    el.scrollBy({
      left: direction * amount,
      behavior: "smooth",
    });
  }

  private getMotionSequenceForPack(
    packId: MotionPackId,
    template: TemplatePreset = this.activeTemplate
  ): MotionPreset[] {
    if (packId === "template") {
      return template.motions.length ? template.motions : ["zoom-in", "pan-right", "zoom-out", "pan-left"];
    }

    const pack = this.motionPacks.find((item) => item.id === packId);
    if (!pack?.motions.length) {
      return template.motions.length ? template.motions : ["zoom-in", "pan-right", "zoom-out", "pan-left"];
    }

    return pack.motions;
  }

  protected applyAspect(preset: AspectPreset): void {
    this.aspectPreset = preset;

    switch (preset) {
      case "9:16":
        this.canvasWidth = 1080;
        this.canvasHeight = 1920;
        break;
      case "16:9":
        this.canvasWidth = 1920;
        this.canvasHeight = 1080;
        break;
      case "1:1":
        this.canvasWidth = 1080;
        this.canvasHeight = 1080;
        break;
    }

    this.repaintPreview();
  }

  protected applyTemplate(templateId: string, updateSlides = true): void {
    const template = this.templatePresets.find((item) => item.id === templateId);
    if (!template) return;

    this.selectedTemplateId = template.id;

    if (this.selectedPublishTargetId === "custom") {
      this.applyAspect(template.aspect);
      this.transition = template.transition;
    }

    this.defaultSlideDuration = template.slideDuration;
    this.watermarkText = template.watermark;

    this.musicTitleText = template.musicTitleSample;
    this.outroTitle = template.outroTitle;
    this.outroMessage = template.outroMessage;
    this.outroPrimaryAction = template.outroPrimaryAction;
    this.outroSecondaryActions = template.outroSecondaryActions;

    const motionSequence = this.getMotionSequenceForPack(this.selectedMotionPackId, template);

    if (updateSlides && this.slides.length) {
      this.slides = this.slides.map((slide, index) => ({
        ...slide,
        duration: template.slideDuration,
        overlay: template.overlay,
        motion: motionSequence[index % motionSequence.length],
        caption: slide.caption?.trim() || template.captionExample,
      }));

      this.statusText = `${template.label} template applied to your scenes.`;
      this.applySmartTiming();
      return;
    } else {
      this.statusText = `${template.label} template is ready. Add photos to start.`;
    }

    this.repaintPreview();
  }

  protected onPreviewSettingsChange(): void {
    this.defaultSlideDuration = this.safeDuration(this.defaultSlideDuration);
    this.outroDuration = this.safeDuration(this.outroDuration);
    this.targetVideoMinutes = Math.max(0, Math.floor(Number(this.targetVideoMinutes) || 0));
    this.targetVideoSeconds = this.clamp(Math.floor(Number(this.targetVideoSeconds) || 0), 0, 59);
    this.repaintPreview();
  }

  protected applyMusicTitleSample(sample: string): void {
    this.musicTitleText = sample;
    this.showMusicTitle = true;
    this.repaintPreview();
  }

  protected applyOutroSample(sample: {
    title: string;
    message: string;
    primaryAction: string;
    secondaryActions: string;
  }): void {
    this.outroTitle = sample.title;
    this.outroMessage = sample.message;
    this.outroPrimaryAction = sample.primaryAction;
    this.outroSecondaryActions = sample.secondaryActions;
    this.outroEnabled = true;
    this.repaintPreview();
  }

  protected async applyAudioPreset(preset: AudioPreset): Promise<void> {
    this.selectedAudioPresetId = preset.id;
    await this.loadAudioSource(preset.src, preset.label, preset.musicTitle);
    this.repaintPreview();
  }

  protected async onPhotosPicked(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);

    if (!files.length) return;

    const created: SlideAsset[] = [];
    const template = this.activeTemplate;
    const motionSequence = this.getMotionSequenceForPack(this.selectedMotionPackId, template);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const slide = await this.createSlide(file);
        slide.duration = template.slideDuration;
        slide.overlay = template.overlay;
        slide.motion = motionSequence[(this.slides.length + i) % motionSequence.length];
        slide.caption = template.captionExample;
        created.push(slide);
      } catch {
        // ignore invalid image
      }
    }

    this.slides = [...this.slides, ...created];
    this.statusText = `${this.slides.length} scene${this.slides.length > 1 ? "s" : ""} ready with ${template.label}.`;

    input.value = "";
    this.repaintPreview();
  }

  protected async onAudioPicked(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.selectedAudioPresetId = "";
    const url = URL.createObjectURL(file);
    await this.loadAudioSource(url, file.name);

    input.value = "";
    this.onAudioSettingsChange();
  }

  protected removeAudio(): void {
    this.stopPreviewAudioGraph();
    this.releaseAudioUrlIfNeeded();
    this.audioUrl = "";
    this.audioFileName = "";
    this.audioDuration = 0;
    this.decodedAudioBuffer = null;
    this.selectedAudioPresetId = "";
    this.statusText = "Background music removed.";
  }

  protected removeSlide(slide: SlideAsset): void {
    this.slides = this.slides.filter((item) => item.id !== slide.id);
    URL.revokeObjectURL(slide.url);

    if (this.previewCurrentTime > this.totalDuration) {
      this.previewCurrentTime = this.totalDuration;
    }

    this.statusText = "Scene removed.";
    this.repaintPreview();
  }

  protected clearAllSlides(): void {
    for (const slide of this.slides) {
      URL.revokeObjectURL(slide.url);
    }

    this.slides = [];
    this.previewCurrentTime = 0;
    this.stopPreview(true);
    this.statusText = "All photo scenes cleared.";
    this.repaintPreview();
  }

  protected moveSlide(index: number, direction: -1 | 1): void {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= this.slides.length) return;

    const clone = [...this.slides];
    [clone[index], clone[nextIndex]] = [clone[nextIndex], clone[index]];
    this.slides = clone;

    this.statusText = "Scene order updated.";
    this.repaintPreview();
  }

  protected onSlideChanged(): void {
    for (const slide of this.slides) {
      slide.duration = this.safeDuration(slide.duration);
      slide.overlay = this.clamp(slide.overlay, 0, 0.85);
    }

    this.repaintPreview();
  }

  protected togglePreview(): void {
    if (this.previewPlaying) {
      this.stopPreview(false);
    } else {
      this.startPreview();
    }
  }

  protected startPreview(): void {
    if (!this.canPreview || this.previewPlaying) return;

    if (this.previewCurrentTime >= this.totalDuration) {
      this.previewCurrentTime = 0;
    }

    this.previewPlaying = true;
    this.previewStartedAt = performance.now() - this.previewCurrentTime * 1000;

    if (this.audioUrl) {
      void this.playPreviewAudio();
    }

    this.previewRaf = requestAnimationFrame(this.tickPreview);
  }

  protected stopPreview(reset = false): void {
    this.previewPlaying = false;

    if (this.previewRaf) {
      cancelAnimationFrame(this.previewRaf);
      this.previewRaf = 0;
    }

    this.stopPreviewAudioGraph();

    if (reset) {
      this.previewCurrentTime = 0;
    }

    this.repaintPreview();
  }

  protected onPreviewScrub(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.previewCurrentTime = Number(input.value || 0);

    if (this.previewPlaying) {
      this.previewStartedAt = performance.now() - this.previewCurrentTime * 1000;
      void this.playPreviewAudio();
    }

    this.repaintPreview();
  }

  protected async startCamera(): Promise<void> {
    if (this.liveStream) return;

    try {
      this.liveStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: true,
      });

      this.cameraReady = true;
      this.statusText = "Camera and microphone are ready.";

      if (this.liveVideoRef?.nativeElement) {
        const video = this.liveVideoRef.nativeElement;
        video.srcObject = this.liveStream;
        video.muted = true;
        video.playsInline = true;
        await video.play().catch(() => undefined);
      }
    } catch {
      this.statusText =
        "Camera or microphone permission was blocked. Please allow access and try again.";
    }
  }

  protected stopCamera(): void {
    if (this.recording) {
      this.stopRecording();
    }

    if (this.liveStream) {
      this.liveStream.getTracks().forEach((track) => track.stop());
      this.liveStream = null;
    }

    if (this.liveVideoRef?.nativeElement) {
      this.liveVideoRef.nativeElement.srcObject = null;
    }

    this.cameraReady = false;
  }

  protected async startRecording(): Promise<void> {
    if (!this.liveStream) {
      await this.startCamera();
    }

    if (!this.liveStream || this.recording) return;

    this.cameraChunks = [];

    const mimeType = this.pickSupportedMime([
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
    ]);

    this.cameraRecorder = mimeType
      ? new MediaRecorder(this.liveStream, { mimeType })
      : new MediaRecorder(this.liveStream);

    this.cameraRecorder.ondataavailable = (event: BlobEvent) => {
      if (event.data.size > 0) {
        this.cameraChunks.push(event.data);
      }
    };

    this.cameraRecorder.onstop = async () => {
      const blob = new Blob(this.cameraChunks, {
        type: mimeType || "video/webm",
      });

      const url = URL.createObjectURL(blob);
      const duration = await this.getVideoDuration(url);

      this.recordedClips = [
        {
          id: this.uid(),
          name: `self-record-${this.recordedClips.length + 1}.webm`,
          url,
          blob,
          duration,
        },
        ...this.recordedClips,
      ];

      this.statusText = "Self recording saved locally.";
      this.recording = false;
    };

    this.cameraRecorder.start(250);
    this.recording = true;
    this.statusText = "Recording in progress…";
  }

  protected stopRecording(): void {
    if (!this.cameraRecorder || this.cameraRecorder.state === "inactive") return;
    this.cameraRecorder.stop();
  }

  protected deleteClip(clip: RecordedClip): void {
    this.recordedClips = this.recordedClips.filter((item) => item.id !== clip.id);
    URL.revokeObjectURL(clip.url);
    this.statusText = "Recorded clip removed.";
  }

  protected downloadClip(clip: RecordedClip): void {
    this.downloadBlob(clip.blob, clip.name);
  }

  protected closeExportModal(): void {
    if (this.exportModalState === "rendering") return;

    this.exportModalState = "hidden";
    this.exportProgress = 0;
    this.exportStatusText = "";
    this.pendingExportBlob = null;
    this.pendingExportFileName = "";
  }

  protected downloadExport(): void {
    if (!this.pendingExportBlob || !this.pendingExportFileName) return;

    this.downloadBlob(this.pendingExportBlob, this.pendingExportFileName);
    this.exportStatusText = "Download started. Closing window…";

    window.setTimeout(() => {
      this.closeExportModal();
    }, 650);
  }

  protected async exportVideo(): Promise<void> {
    if (!this.canExport) return;

    this.stopPreview(false);

    this.exportModalState = "rendering";
    this.exportProgress = 0;
    this.exportStatusText = "Preparing studio export…";
    this.pendingExportBlob = null;
    this.pendingExportFileName = "";

    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = this.canvasWidth;
    exportCanvas.height = this.canvasHeight;

    const ctx = exportCanvas.getContext("2d");
    if (!ctx) {
      this.exportModalState = "error";
      this.exportStatusText = "Could not initialize export canvas.";
      return;
    }

    const stream = exportCanvas.captureStream(this.fps);
    let exportAudioCleanup: (() => Promise<void>) | null = null;
    let startExportAudio: (() => Promise<void>) | null = null;

    try {
      if (this.audioUrl) {
        const preparedAudio = await this.prepareExportAudio(stream);
        startExportAudio = preparedAudio.start;
        exportAudioCleanup = preparedAudio.cleanup;
      }

      const mimeType = this.pickSupportedMime([
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
        "video/webm",
      ]);

      const chunks: Blob[] = [];
      const recorder = mimeType
        ? new MediaRecorder(stream, {
            mimeType,
            videoBitsPerSecond: 10_000_000,
          })
        : new MediaRecorder(stream, {
            videoBitsPerSecond: 10_000_000,
          });

      const stopped = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) {
          chunks.push(event.data);
        }
      };

      recorder.start(200);

      if (startExportAudio) {
        await startExportAudio();
      }

      const frameDelay = 1000 / this.fps;
      const totalMs = Math.max(300, Math.ceil(this.totalDuration * 1000));
      const wallClockStart = performance.now();

      for (let elapsed = 0; elapsed <= totalMs; elapsed += frameDelay) {
        const currentSeconds = Math.min(this.totalDuration, elapsed / 1000);
        this.renderTimelineFrame(ctx, exportCanvas, currentSeconds);

        this.exportProgress = Math.round(
          (currentSeconds / Math.max(this.totalDuration, 0.001)) * 100
        );

        this.exportStatusText = `Rendering video… ${this.exportProgress}%`;

        const targetTime = wallClockStart + elapsed;
        const wait = targetTime - performance.now();
        await this.sleep(wait > 0 ? wait : 0);
      }

      await this.sleep(220);
      recorder.stop();
      await stopped;

      const blob = new Blob(chunks, {
        type: mimeType || "video/webm",
      });

      this.pendingExportBlob = blob;
      this.pendingExportFileName = `smartutilitiesai-creative-video-${Date.now()}.webm`;
      this.exportModalState = "ready";
      this.exportProgress = 100;
      this.exportStatusText = "Your video is ready to download.";
      this.statusText = "Export completed successfully.";
    } catch {
      this.exportModalState = "error";
      this.exportStatusText =
        "Export failed in this browser. Try Chrome/Edge or reduce the scene count.";
      this.statusText = "Export failed.";
    } finally {
      if (exportAudioCleanup) {
        await exportAudioCleanup().catch(() => undefined);
      }

      stream.getTracks().forEach((track) => track.stop());
      this.repaintPreview();
    }
  }

  protected formatSeconds(value: number): string {
    const safe = Math.max(0, Math.floor(value || 0));
    const minutes = Math.floor(safe / 60);
    const seconds = safe % 60;
    return `${minutes}:${String(seconds).padStart(2, "0")}`;
  }

  protected repaintPreview(): void {
    const canvas = this.previewCanvasRef?.nativeElement;
    if (!canvas) return;

    canvas.width = this.canvasWidth;
    canvas.height = this.canvasHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    this.renderTimelineFrame(ctx, canvas, this.previewCurrentTime);
  }

  private tickPreview = (timestamp: number): void => {
    if (!this.previewPlaying) return;

    this.previewCurrentTime = (timestamp - this.previewStartedAt) / 1000;

    if (this.previewCurrentTime >= this.totalDuration) {
      this.previewCurrentTime = this.totalDuration;
      this.stopPreview(false);
      return;
    }

    this.repaintPreview();
    this.previewRaf = requestAnimationFrame(this.tickPreview);
  };

  private async createSlide(file: File): Promise<SlideAsset> {
    const url = URL.createObjectURL(file);
    const image = await this.loadImage(url);

    return {
      id: this.uid(),
      name: file.name,
      file,
      url,
      image,
      duration: this.defaultSlideDuration,
      caption: "",
      motion: "zoom-in",
      overlay: 0.35,
    };
  }

  private loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.decoding = "async";
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Could not load image."));
      image.src = url;
    });
  }

  private renderTimelineFrame(
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    timeSeconds: number
  ): void {
    const cw = canvas.width;
    const ch = canvas.height;

    this.paintBackdrop(ctx, cw, ch);

    if (!this.slides.length && !this.outroEnabled) {
      this.drawEmptyState(ctx, cw, ch);
      return;
    }

    const slidesDuration = this.slidesDuration;

    if (this.outroEnabled && timeSeconds >= slidesDuration) {
      const outroTime = Math.max(0, timeSeconds - slidesDuration);
      const outroProgress = this.clamp(
        outroTime / Math.max(this.safeDuration(this.outroDuration), 0.001),
        0,
        1
      );

      this.drawOutroScene(ctx, cw, ch, outroProgress);
      this.drawHud(ctx, cw, ch, timeSeconds);
      return;
    }

    if (!this.slides.length) {
      this.drawOutroScene(ctx, cw, ch, 0);
      this.drawHud(ctx, cw, ch, timeSeconds);
      return;
    }

    const located = this.locateSlide(timeSeconds);
    if (!located) {
      this.drawEmptyState(ctx, cw, ch);
      return;
    }

    const { index, start, end, slide } = located;
    const localProgress = this.clamp(
      (timeSeconds - start) / Math.max(this.safeDuration(slide.duration), 0.001),
      0,
      1
    );

    const hasNext = index < this.slides.length - 1;
    const timeLeft = end - timeSeconds;
    const blend =
      hasNext && timeLeft < this.transitionDuration
        ? this.clamp(1 - timeLeft / this.transitionDuration, 0, 1)
        : 0;

    if (blend > 0 && hasNext) {
      const nextSlide = this.slides[index + 1];
      const nextProgress = blend;

      if (this.transition === "cross-zoom") {
        this.drawSlide(ctx, cw, ch, slide, localProgress, 1, 0);
        this.drawSlide(ctx, cw, ch, nextSlide, nextProgress, blend, 0.08);
      } else {
        this.drawSlide(ctx, cw, ch, slide, localProgress, 1 - blend, 0);
        this.drawSlide(ctx, cw, ch, nextSlide, nextProgress, blend, 0);
      }
    } else {
      this.drawSlide(ctx, cw, ch, slide, localProgress, 1, 0);
    }

    this.drawHud(ctx, cw, ch, timeSeconds);
  }

  private drawMusicTitle(
    ctx: CanvasRenderingContext2D,
    cw: number,
    _ch: number
  ): void {
    if (!this.showMusicTitle || !this.musicTitleText.trim()) return;

    const text = `🎵 ${this.musicTitleText.trim()}`;
    const boxWidth = Math.min(cw * 0.62, 520);
    const x = 28;
    const y = 86;
    const h = 42;

    this.fillRoundRect(ctx, x, y, boxWidth, h, 999, "rgba(8, 13, 29, 0.58)");
    this.strokeRoundRect(ctx, x, y, boxWidth, h, 999, "rgba(255,255,255,0.10)");

    ctx.fillStyle = "rgba(255,255,255,0.94)";
    ctx.font = `700 ${Math.max(16, Math.floor(cw * 0.015))}px Inter, Arial, sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x + 16, y + h / 2);
  }

  private drawOutroScene(
    ctx: CanvasRenderingContext2D,
    cw: number,
    ch: number,
    progress: number
  ): void {
    const bg = ctx.createLinearGradient(0, 0, cw, ch);
    bg.addColorStop(0, "#0b1020");
    bg.addColorStop(0.55, "#101933");
    bg.addColorStop(1, "#17102a");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);

    const glow1 = ctx.createRadialGradient(cw * 0.25, ch * 0.2, 20, cw * 0.25, ch * 0.2, cw * 0.4);
    glow1.addColorStop(0, "rgba(139,92,246,0.35)");
    glow1.addColorStop(1, "rgba(139,92,246,0)");
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, cw, ch);

    const glow2 = ctx.createRadialGradient(cw * 0.8, ch * 0.22, 20, cw * 0.8, ch * 0.22, cw * 0.32);
    glow2.addColorStop(0, "rgba(236,72,153,0.28)");
    glow2.addColorStop(1, "rgba(236,72,153,0)");
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, cw, ch);

    const shift = 20 * (1 - progress);
    const alpha = 0.65 + progress * 0.35;

    ctx.save();
    ctx.globalAlpha = alpha;

    const cardW = cw * 0.78;
    const cardX = (cw - cardW) / 2;
    const cardY = ch * 0.23 + shift;
    const cardH = ch * 0.46;

    this.fillRoundRect(ctx, cardX, cardY, cardW, cardH, 34, "rgba(8, 13, 29, 0.64)");
    this.strokeRoundRect(ctx, cardX, cardY, cardW, cardH, 34, "rgba(255,255,255,0.12)");

    ctx.fillStyle = "rgba(255,255,255,0.97)";
    ctx.font = `800 ${Math.max(30, Math.floor(cw * 0.04))}px Inter, Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(this.outroTitle || "Subscribe for more", cw / 2, cardY + 78);

    const message = this.outroMessage || "Like, share, and stay connected for more videos.";
    const lines = this.wrapText(
      ctx,
      message,
      cardW - 80,
      3,
      Math.max(18, Math.floor(cw * 0.022))
    );

    ctx.fillStyle = "rgba(226,232,240,0.88)";
    ctx.font = `600 ${Math.max(18, Math.floor(cw * 0.022))}px Inter, Arial, sans-serif`;

    lines.forEach((line, i) => {
      ctx.fillText(line, cw / 2, cardY + 148 + i * 34);
    });

    const primaryY = cardY + cardH - 120;
    this.fillRoundRect(
      ctx,
      cw / 2 - 120,
      primaryY,
      240,
      52,
      999,
      "rgba(255,255,255,0.94)"
    );

    ctx.fillStyle = "rgba(15,23,42,0.95)";
    ctx.font = `800 ${Math.max(18, Math.floor(cw * 0.02))}px Inter, Arial, sans-serif`;
    ctx.fillText(this.outroPrimaryAction || "Subscribe", cw / 2, primaryY + 26);

    const chips = (this.outroSecondaryActions || "Like • Share")
      .split("•")
      .map((v) => v.trim())
      .filter(Boolean);

    const chipY = primaryY + 72;
    const chipWidth = 118;
    const gap = 14;
    const totalWidth = chips.length * chipWidth + Math.max(0, chips.length - 1) * gap;
    let startX = cw / 2 - totalWidth / 2;

    ctx.font = `700 ${Math.max(16, Math.floor(cw * 0.016))}px Inter, Arial, sans-serif`;

    for (const chip of chips) {
      this.fillRoundRect(ctx, startX, chipY, chipWidth, 42, 999, "rgba(255,255,255,0.08)");
      this.strokeRoundRect(ctx, startX, chipY, chipWidth, 42, 999, "rgba(255,255,255,0.10)");
      ctx.fillStyle = "rgba(255,255,255,0.94)";
      ctx.fillText(chip, startX + chipWidth / 2, chipY + 21);
      startX += chipWidth + gap;
    }

    this.drawMusicTitle(ctx, cw, ch);
    ctx.restore();
  }

  private drawSlide(
    ctx: CanvasRenderingContext2D,
    cw: number,
    ch: number,
    slide: SlideAsset,
    progress: number,
    alpha: number,
    extraZoom: number
  ): void {
    const image = slide.image;
    const fit = Math.max(cw / image.width, ch / image.height);

    let scale = 1.06 + extraZoom;
    switch (slide.motion) {
      case "zoom-in":
        scale = 1.02 + progress * 0.16 + extraZoom;
        break;
      case "zoom-out":
        scale = 1.18 - progress * 0.14 + extraZoom;
        break;
      case "pan-left":
      case "pan-right":
      case "pan-up":
      case "pan-down":
        scale = 1.12 + extraZoom;
        break;
      case "drift-left":
      case "drift-right":
        scale = 1.08 + progress * 0.05 + extraZoom;
        break;
      case "float":
        scale = 1.06 + Math.sin(progress * Math.PI) * 0.03 + extraZoom;
        break;
      case "pulse":
        scale = 1.05 + Math.sin(progress * Math.PI * 2.4) * 0.035 + extraZoom;
        break;
      case "ken-burns":
        scale = 1.08 + progress * 0.12 + extraZoom;
        break;
      case "none":
        scale = 1.02 + extraZoom;
        break;
    }

    const drawWidth = image.width * fit * scale;
    const drawHeight = image.height * fit * scale;

    let x = (cw - drawWidth) / 2;
    let y = (ch - drawHeight) / 2;

    const overflowX = Math.max(0, drawWidth - cw);
    const overflowY = Math.max(0, drawHeight - ch);

    switch (slide.motion) {
      case "pan-left":
        x = -overflowX * progress;
        break;
      case "pan-right":
        x = -overflowX * (1 - progress);
        break;
      case "pan-up":
        y = -overflowY * progress;
        break;
      case "pan-down":
        y = -overflowY * (1 - progress);
        break;
      case "drift-left":
        x = (cw - drawWidth) / 2 - overflowX * 0.22 - overflowX * progress * 0.32;
        y = (ch - drawHeight) / 2 - overflowY * 0.06 * Math.sin(progress * Math.PI);
        break;
      case "drift-right":
        x = (cw - drawWidth) / 2 - overflowX * 0.46 + overflowX * progress * 0.32;
        y = (ch - drawHeight) / 2 - overflowY * 0.06 * Math.sin(progress * Math.PI);
        break;
      case "float":
        x += Math.sin(progress * Math.PI * 2) * Math.max(10, overflowX * 0.06);
        y += Math.cos(progress * Math.PI * 2) * Math.max(10, overflowY * 0.06 + 10);
        break;
      case "pulse":
        y += Math.sin(progress * Math.PI * 2.4) * Math.max(8, overflowY * 0.04 + 8);
        break;
      case "ken-burns":
        x = (cw - drawWidth) / 2 - overflowX * 0.16 + overflowX * progress * 0.24;
        y = (ch - drawHeight) / 2 - overflowY * 0.1 + overflowY * progress * 0.14;
        break;
      default:
        y -= overflowY * 0.08 * Math.sin(progress * Math.PI);
        break;
    }

    ctx.save();
    ctx.globalAlpha = this.clamp(alpha, 0, 1);
    ctx.drawImage(image, x, y, drawWidth, drawHeight);

    const overlay = this.clamp(slide.overlay, 0, 0.85);
    const gradient = ctx.createLinearGradient(0, ch * 0.22, 0, ch);
    gradient.addColorStop(0, `rgba(5, 9, 22, ${0.04 + overlay * 0.18})`);
    gradient.addColorStop(1, `rgba(5, 9, 22, ${0.40 + overlay * 0.65})`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, cw, ch);

    if (slide.caption.trim()) {
      this.drawCaption(ctx, cw, ch, slide.caption.trim());
    }

    this.drawMusicTitle(ctx, cw, ch);
    ctx.restore();
  }

  private drawCaption(
    ctx: CanvasRenderingContext2D,
    cw: number,
    ch: number,
    text: string
  ): void {
    const boxWidth = cw * 0.78;
    const x = (cw - boxWidth) / 2;
    const y = ch * 0.72;

    const fontSize = Math.max(24, Math.floor(cw * 0.03));
    const lines = this.wrapText(ctx, text, boxWidth - 56, 2, fontSize);
    const lineHeight = Math.max(38, cw * 0.028);
    const boxHeight = lines.length * lineHeight + 36;

    this.fillRoundRect(ctx, x, y, boxWidth, boxHeight, 28, "rgba(8, 13, 29, 0.62)");
    this.strokeRoundRect(ctx, x, y, boxWidth, boxHeight, 28, "rgba(255,255,255,0.12)");

    ctx.fillStyle = "rgba(255,255,255,0.96)";
    ctx.font = `700 ${fontSize}px Inter, Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    lines.forEach((line, index) => {
      ctx.fillText(line, cw / 2, y + 22 + lineHeight / 2 + index * lineHeight);
    });
  }

  private drawHud(
    ctx: CanvasRenderingContext2D,
    cw: number,
    ch: number,
    timeSeconds: number
  ): void {
    const progress = this.clamp(
      timeSeconds / Math.max(this.totalDuration, 0.001),
      0,
      1
    );

    this.fillRoundRect(
      ctx,
      28,
      26,
      Math.min(340, cw * 0.42),
      44,
      999,
      "rgba(8, 13, 29, 0.52)"
    );

    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.font = `600 ${Math.max(16, Math.floor(cw * 0.015))}px Inter, Arial, sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(
      `Creative Video • ${this.formatSeconds(timeSeconds)} / ${this.formatSeconds(this.totalDuration)}`,
      46,
      48
    );

    const barX = 28;
    const barY = ch - 42;
    const barW = cw - 56;
    const barH = 10;

    this.fillRoundRect(ctx, barX, barY, barW, barH, 999, "rgba(255,255,255,0.18)");
    this.fillRoundRect(
      ctx,
      barX,
      barY,
      Math.max(18, barW * progress),
      barH,
      999,
      "rgba(255,255,255,0.96)"
    );

    ctx.fillStyle = "rgba(255,255,255,0.86)";
    ctx.textAlign = "right";
    ctx.font = `700 ${Math.max(16, Math.floor(cw * 0.014))}px Inter, Arial, sans-serif`;
    ctx.fillText(this.watermarkText, cw - 32, ch - 66);
  }

  private drawEmptyState(
    ctx: CanvasRenderingContext2D,
    cw: number,
    ch: number
  ): void {
    ctx.save();

    this.fillRoundRect(
      ctx,
      cw * 0.12,
      ch * 0.24,
      cw * 0.76,
      ch * 0.48,
      36,
      "rgba(9, 14, 30, 0.58)"
    );
    this.strokeRoundRect(
      ctx,
      cw * 0.12,
      ch * 0.24,
      cw * 0.76,
      ch * 0.48,
      36,
      "rgba(255,255,255,0.10)"
    );

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.font = `700 ${Math.max(28, Math.floor(cw * 0.04))}px Inter, Arial, sans-serif`;
    ctx.fillText("🎥 Create your studio video", cw / 2, ch * 0.42);

    ctx.fillStyle = "rgba(215,225,255,0.82)";
    ctx.font = `500 ${Math.max(18, Math.floor(cw * 0.022))}px Inter, Arial, sans-serif`;
    ctx.fillText("Add photos, soundtrack, captions, and export locally", cw / 2, ch * 0.48);

    ctx.restore();
  }

  private paintBackdrop(
    ctx: CanvasRenderingContext2D,
    cw: number,
    ch: number
  ): void {
    const bg = ctx.createLinearGradient(0, 0, cw, ch);
    bg.addColorStop(0, "#060c18");
    bg.addColorStop(0.45, "#0d1224");
    bg.addColorStop(1, "#101938");

    ctx.clearRect(0, 0, cw, ch);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);

    const glow1 = ctx.createRadialGradient(cw * 0.18, ch * 0.12, 20, cw * 0.18, ch * 0.12, cw * 0.45);
    glow1.addColorStop(0, "rgba(99, 102, 241, 0.28)");
    glow1.addColorStop(1, "rgba(99, 102, 241, 0)");
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, cw, ch);

    const glow2 = ctx.createRadialGradient(cw * 0.84, ch * 0.2, 20, cw * 0.84, ch * 0.2, cw * 0.36);
    glow2.addColorStop(0, "rgba(236, 72, 153, 0.24)");
    glow2.addColorStop(1, "rgba(236, 72, 153, 0)");
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, cw, ch);
  }

  private locateSlide(timeSeconds: number): {
    index: number;
    start: number;
    end: number;
    slide: SlideAsset;
  } | null {
    if (!this.slides.length) return null;

    const clampedTime = this.clamp(
      timeSeconds,
      0,
      Math.max(this.slidesDuration - 0.001, 0)
    );

    let cursor = 0;

    for (let index = 0; index < this.slides.length; index++) {
      const slide = this.slides[index];
      const duration = this.safeDuration(slide.duration);
      const end = cursor + duration;

      if (clampedTime < end || index === this.slides.length - 1) {
        return { index, start: cursor, end, slide };
      }

      cursor = end;
    }

    return null;
  }

  private async getAudioDuration(url: string): Promise<number> {
    const audio = new Audio(url);
    await this.waitForMediaReady(audio);
    return Number.isFinite(audio.duration) ? audio.duration : 0;
  }

  private async getVideoDuration(url: string): Promise<number> {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.src = url;
    await this.waitForMediaReady(video);
    return Number.isFinite(video.duration) ? video.duration : 0;
  }

  private async waitForMediaReady(media: HTMLMediaElement): Promise<void> {
    if (media.readyState >= 1) return;

    await new Promise<void>((resolve) => {
      const done = () => {
        media.removeEventListener("loadedmetadata", done);
        media.removeEventListener("loadeddata", done);
        resolve();
      };

      media.addEventListener("loadedmetadata", done, { once: true });
      media.addEventListener("loadeddata", done, { once: true });
    });
  }


  private async playPreviewAudio(): Promise<void> {
    if (!this.audioUrl) return;

    this.stopPreviewAudioGraph();

    if (this.decodedAudioBuffer) {
      const ctx = this.createAudioContext();
      if (ctx) {
        this.previewAudioContext = ctx;
        await ctx.resume().catch(() => undefined);

        const masterGain = ctx.createGain();
        masterGain.gain.value = 1;
        masterGain.connect(ctx.destination);

        this.previewScheduledAudio = this.scheduleBufferedAudioTimeline({
          ctx,
          destination: masterGain,
          buffer: this.decodedAudioBuffer,
          offsetSeconds: this.previewCurrentTime,
          totalPlayForSeconds: Math.max(0.05, this.totalDuration - this.previewCurrentTime),
          loopEnabled: this.audioLoopEnabled,
          crossfadeSeconds: this.seamlessAudioBlendEnabled ? this.audioLoopCrossfade : 0,
          volume: this.audioVolume,
        });
        return;
      }
    }

    const audio = new Audio(this.audioUrl);
    audio.preload = "auto";
    audio.volume = this.audioVolume;
    audio.loop = this.audioLoopEnabled;

    const beginPlayback = () => {
      const seekTo = this.audioLoopEnabled
        ? this.mod(this.previewCurrentTime, Math.max(this.audioDuration, 0.001))
        : Math.min(this.previewCurrentTime, Math.max(0, this.audioDuration - 0.05));

      try {
        audio.currentTime = seekTo;
      } catch {
        // ignore
      }

      audio.play().catch(() => undefined);
    };

    if (audio.readyState >= 1) {
      beginPlayback();
    } else {
      audio.addEventListener("loadedmetadata", beginPlayback, { once: true });
    }

    this.previewAudio = audio;
  }

  private createAudioContext(): AudioContext | null {
    const globalWindow = window as Window &
      typeof globalThis & {
        webkitAudioContext?: typeof AudioContext;
      };

    const AudioContextCtor =
      globalWindow.AudioContext ?? globalWindow.webkitAudioContext;

    return AudioContextCtor ? new AudioContextCtor() : null;
  }

  private stopPreviewAudioGraph(): void {
    if (this.previewAudio) {
      this.previewAudio.pause();
      this.previewAudio.src = "";
      this.previewAudio = null;
    }

    this.releaseScheduledAudioNodes(this.previewScheduledAudio);
    this.previewScheduledAudio = [];

    if (this.previewAudioContext && this.previewAudioContext.state !== "closed") {
      void this.previewAudioContext.close().catch(() => undefined);
    }

    this.previewAudioContext = null;
  }

  private releaseScheduledAudioNodes(nodes: ScheduledAudioNode[]): void {
    for (const node of nodes) {
      try {
        node.source.stop();
      } catch {
        // ignore
      }

      node.source.disconnect();
      node.gain.disconnect();
    }
  }

  private scheduleBufferedAudioTimeline(options: {
    ctx: AudioContext;
    destination: AudioNode;
    buffer: AudioBuffer;
    offsetSeconds: number;
    totalPlayForSeconds: number;
    loopEnabled: boolean;
    crossfadeSeconds: number;
    volume: number;
  }): ScheduledAudioNode[] {
    const {
      ctx,
      destination,
      buffer,
      totalPlayForSeconds,
      loopEnabled,
      volume,
    } = options;

    const nodes: ScheduledAudioNode[] = [];
    const duration = buffer.duration;

    if (!Number.isFinite(duration) || duration <= 0.02 || totalPlayForSeconds <= 0.02) {
      return nodes;
    }

    let chunkOffset = loopEnabled
      ? this.mod(options.offsetSeconds, duration)
      : this.clamp(options.offsetSeconds, 0, duration);

    if (!loopEnabled && chunkOffset >= duration - 0.02) {
      return nodes;
    }

    let cursor = 0;
    const requestedFade = loopEnabled ? options.crossfadeSeconds : 0;

    while (cursor < totalPlayForSeconds - 0.01) {
      const remainingFromOffset = Math.max(0.02, duration - chunkOffset);
      const remainingTimeline = totalPlayForSeconds - cursor;
      const chunkDuration = Math.min(remainingFromOffset, remainingTimeline);

      if (chunkDuration <= 0.02) {
        break;
      }

      const fade = this.clamp(
        requestedFade,
        0,
        Math.min(0.45, duration * 0.32, chunkDuration * 0.45)
      );

      const startAt = ctx.currentTime + cursor;
      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const gain = ctx.createGain();
      source.connect(gain);
      gain.connect(destination);

      const targetVolume = this.clamp(volume, 0, 1);
      const shouldFadeIn = fade > 0 && cursor > 0;
      const shouldFadeOut =
        fade > 0 &&
        loopEnabled &&
        cursor + chunkDuration < totalPlayForSeconds + 0.001;

      gain.gain.setValueAtTime(shouldFadeIn ? 0 : targetVolume, startAt);

      if (shouldFadeIn) {
        gain.gain.linearRampToValueAtTime(targetVolume, startAt + fade);
      }

      if (shouldFadeOut) {
        const fadeOutStart = Math.max(startAt, startAt + chunkDuration - fade);
        gain.gain.setValueAtTime(targetVolume, fadeOutStart);
        gain.gain.linearRampToValueAtTime(0, startAt + chunkDuration);
      }

      source.start(startAt, chunkOffset, chunkDuration);
      source.stop(startAt + chunkDuration + 0.02);

      nodes.push({ source, gain });

      if (!loopEnabled) {
        break;
      }

      cursor += Math.max(0.02, chunkDuration - fade);
      chunkOffset = 0;
    }

    return nodes;
  }

  private async prepareExportAudio(
    stream: MediaStream
  ): Promise<{
    start: () => Promise<void>;
    cleanup: () => Promise<void>;
  }> {
    if (!this.audioUrl) {
      return {
        start: async () => undefined,
        cleanup: async () => undefined,
      };
    }

    if (this.decodedAudioBuffer) {
      const ctx = this.createAudioContext();
      if (ctx) {
        await ctx.resume().catch(() => undefined);

        const destination = ctx.createMediaStreamDestination();
        const masterGain = ctx.createGain();
        masterGain.gain.value = 1;
        masterGain.connect(destination);

        destination.stream.getAudioTracks().forEach((track) => {
          stream.addTrack(track);
        });

        let scheduledNodes: ScheduledAudioNode[] = [];

        return {
          start: async () => {
            scheduledNodes = this.scheduleBufferedAudioTimeline({
              ctx,
              destination: masterGain,
              buffer: this.decodedAudioBuffer as AudioBuffer,
              offsetSeconds: 0,
              totalPlayForSeconds: Math.max(
                0.05,
                Math.min(
                  this.totalDuration,
                  this.audioLoopEnabled ? this.totalDuration : this.audioDuration
                )
              ),
              loopEnabled: this.audioLoopEnabled,
              crossfadeSeconds: this.seamlessAudioBlendEnabled ? this.audioLoopCrossfade : 0,
              volume: this.audioVolume,
            });
          },
          cleanup: async () => {
            this.releaseScheduledAudioNodes(scheduledNodes);

            if (ctx.state !== "closed") {
              await ctx.close().catch(() => undefined);
            }
          },
        };
      }
    }

    const audioElement = new Audio(this.audioUrl);
    audioElement.preload = "auto";
    audioElement.crossOrigin = "anonymous";
    audioElement.loop = this.audioLoopEnabled;

    await this.waitForMediaReady(audioElement);

    const audioContext = this.createAudioContext();
    if (!audioContext) {
      return {
        start: async () => undefined,
        cleanup: async () => {
          audioElement.pause();
          audioElement.src = "";
        },
      };
    }

    await audioContext.resume().catch(() => undefined);

    const source = audioContext.createMediaElementSource(audioElement);
    const gain = audioContext.createGain();
    const destination = audioContext.createMediaStreamDestination();

    gain.gain.value = this.audioVolume;
    source.connect(gain);
    gain.connect(destination);

    destination.stream.getAudioTracks().forEach((track) => {
      stream.addTrack(track);
    });

    return {
      start: async () => {
        audioElement.currentTime = 0;
        await audioElement.play().catch(() => undefined);
      },
      cleanup: async () => {
        audioElement.pause();
        audioElement.src = "";

        if (audioContext.state !== "closed") {
          await audioContext.close().catch(() => undefined);
        }
      },
    };
  }

  private mod(value: number, divisor: number): number {
    if (!Number.isFinite(divisor) || divisor === 0) return 0;
    return ((value % divisor) + divisor) % divisor;
  }

  private wrapText(
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number,
    maxLines: number,
    fontSize: number
  ): string[] {
    ctx.font = `700 ${fontSize}px Inter, Arial, sans-serif`;

    const words = text.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = "";

    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      const width = ctx.measureText(test).width;

      if (width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = word;

        if (lines.length === maxLines - 1) {
          break;
        }
      }
    }

    if (current && lines.length < maxLines) {
      lines.push(current);
    }

    if (lines.length === maxLines && words.length > 0) {
      const last = lines[maxLines - 1];
      if (last.length < text.length) {
        lines[maxLines - 1] =
          last.length > 1 ? `${last.slice(0, Math.max(0, last.length - 1))}…` : "…";
      }
    }

    return lines.length ? lines : [text];
  }

  private fillRoundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
    fill: string
  ): void {
    ctx.save();
    ctx.beginPath();
    this.roundRectPath(ctx, x, y, width, height, radius);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();
  }

  private strokeRoundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
    stroke: string
  ): void {
    ctx.save();
    ctx.beginPath();
    this.roundRectPath(ctx, x, y, width, height, radius);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }

  private roundRectPath(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number
  ): void {
    const r = Math.min(radius, width / 2, height / 2);

    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  }

  private safeDuration(value: number): number {
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      return Math.max(1, this.defaultSlideDuration);
    }
    return Math.max(0.8, numeric);
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
  }

  private fileNameToPrettyTitle(fileName: string): string {
    return fileName
      .replace(/\.[^/.]+$/, "")
      .replace(/[-_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/\b\w/g, (m) => m.toUpperCase());
  }

  private releaseAudioUrlIfNeeded(): void {
    if (this.audioUrl && this.audioUrl.startsWith("blob:")) {
      URL.revokeObjectURL(this.audioUrl);
    }
  }

  private async loadAudioSource(
    url: string,
    displayName: string,
    musicTitle?: string
  ): Promise<void> {
    this.stopPreviewAudioGraph();
    this.releaseAudioUrlIfNeeded();

    this.audioUrl = url;
    this.audioFileName = displayName;
    this.decodedAudioBuffer = await this.decodeAudioTrack(url);
    this.audioDuration =
      this.decodedAudioBuffer?.duration ?? (await this.getAudioDuration(url));

    if (musicTitle?.trim()) {
      this.musicTitleText = musicTitle.trim();
    } else if (!this.musicTitleText.trim()) {
      this.musicTitleText = this.fileNameToPrettyTitle(displayName);
    }

    this.statusText = `Soundtrack loaded: ${displayName}`;

    if (this.previewPlaying) {
      void this.playPreviewAudio();
    }
  }

  private async decodeAudioTrack(url: string): Promise<AudioBuffer | null> {
    try {
      const ctx = this.createAudioContext();
      if (!ctx) return null;

      const response = await fetch(url);
      const buffer = await response.arrayBuffer();
      const decoded = await ctx.decodeAudioData(buffer.slice(0));

      if (ctx.state !== "closed") {
        await ctx.close().catch(() => undefined);
      }

      return decoded;
    } catch {
      return null;
    }
  }

  private downloadBlob(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  private pickSupportedMime(candidates: string[]): string {
    return candidates.find((item) => MediaRecorder.isTypeSupported(item)) ?? "";
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private uid(): string {
    try {
      return crypto.randomUUID();
    } catch {
      return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    }
  }
}