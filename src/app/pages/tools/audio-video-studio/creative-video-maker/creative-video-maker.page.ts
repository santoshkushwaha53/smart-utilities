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
import {
  Output,
  BufferTarget,
  WebMOutputFormat,
  CanvasSource,
  AudioBufferSource as MediabunnyAudioBufferSource,
  getFirstEncodableVideoCodec,
  getFirstEncodableAudioCodec,
} from "mediabunny";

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
type ExportModalState = "hidden" | "warning" | "rendering" | "ready" | "error";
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
type ExportSpeedPreset = "fast" | "balanced" | "quality";
type LiveEffectStyle = "natural" | "cinematic" | "dreamy";
type ShareIconId =
  | "whatsapp"
  | "instagram"
  | "youtube"
  | "facebook"
  | "telegram"
  | "x";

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

interface ExportPlan {
  width: number;
  height: number;
  fps: number;
  bitrate: number;
  modeLabel: string;
  helper: string;
}

interface ExportPreflightAssessment {
  recommendedPreset: ExportSpeedPreset;
  requiresConfirmation: boolean;
  memoryGB: number | null;
  cpuCores: number | null;
  freeBytes: number | null;
  estimatedOutputBytes: number;
  messages: string[];
}

interface ShareIconOption {
  id: ShareIconId;
  label: string;
  emoji: string;
  color: string;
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

  protected watermarkText = "";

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
  protected readonly browserVideoLimitMinutes = 21;
  protected readonly browserVideoLimitSeconds = this.browserVideoLimitMinutes * 60;

  protected previewCurrentTime = 0;
  protected previewPlaying = false;

  protected cameraReady = false;
  protected recording = false;
  protected recordedClips: RecordedClip[] = [];

  protected statusText =
    "Add photos, choose a template, include music, preview, and export locally. Browser mode supports one video at a time up to 21 minutes.";

  protected exportModalState: ExportModalState = "hidden";
  protected settingsModalOpen = false;
  protected exportProgress = 0;
  protected exportStatusText = "";
  protected exportSpeedPreset: ExportSpeedPreset = "balanced";
  protected exportPreflight: ExportPreflightAssessment | null = null;
  protected exportPreflightAccepted = false;
  protected pendingExportBlob: Blob | null = null;
  protected pendingExportFileName = "";

  protected selectedTemplateId = "story";

  protected captionsEnabled = false;
  protected brandingEnabled = false;
  protected livePhotoEffectsEnabled = true;
  protected liveEffectStyle: LiveEffectStyle = "natural";
  protected liveEffectStrength = 0.72;
  protected outroShareIconsEnabled = true;
  protected outroShareIconIds: ShareIconId[] = ["whatsapp", "instagram", "youtube"];

  protected musicTitleText = "";
  protected showMusicTitle = false;

  protected outroEnabled = true;
  protected outroTitle = "";
  protected outroMessage = "";
  protected outroPrimaryAction = "";
  protected outroSecondaryActions = "";
  protected outroDuration = 2.8;
  protected previewChromeEnabled = false;

  // hidden by default to save space
  protected templatesCollapsed = true;
  protected audioPresetsCollapsed = true;

  protected readonly liveEffectOptions: Array<{ value: LiveEffectStyle; label: string; helper: string }> = [
    {
      value: "natural",
      label: "Natural live",
      helper: "Clean realistic depth, soft light movement, and subtle polish.",
    },
    {
      value: "cinematic",
      label: "Cinematic",
      helper: "Premium contrast, richer atmosphere, and stronger cinematic motion.",
    },
    {
      value: "dreamy",
      label: "Dreamy glow",
      helper: "Soft bloom, gentle glow, and romantic floating light.",
    },
  ];

  protected readonly shareIconOptions: ShareIconOption[] = [
    { id: "whatsapp", label: "WhatsApp", emoji: "💬", color: "#25D366" },
    { id: "instagram", label: "Instagram", emoji: "📸", color: "#E1306C" },
    { id: "youtube", label: "YouTube", emoji: "▶️", color: "#FF0033" },
    { id: "facebook", label: "Facebook", emoji: "👍", color: "#1877F2" },
    { id: "telegram", label: "Telegram", emoji: "✈️", color: "#229ED9" },
    { id: "x", label: "X", emoji: "✕", color: "#0F172A" },
  ];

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
    void this.refreshExportPreflight();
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
    return this.totalSlides > 0 && this.exportModalState !== "rendering" && !this.isOverBrowserVideoLimit;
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

  protected get activePublishTarget(): PublishTargetPreset {
    return (
      this.publishTargets.find((item) => item.id === this.selectedPublishTargetId) ??
      this.publishTargets[0]
    );
  }

  protected get filteredAudioPresets(): AudioPreset[] {
    const exact = this.audioPresets.filter((item) =>
      item.templates.includes(this.selectedTemplateId)
    );
    return exact.length ? exact : this.audioPresets;
  }

  protected get manualTargetDurationSeconds(): number {
    const minutes = Number(this.targetVideoMinutes) || 0;
    const seconds = Number(this.targetVideoSeconds) || 0;

    return this.clamp(Math.round(minutes * 60 + seconds), 5, this.browserVideoLimitSeconds);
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

  protected get smartTargetDisplay(): string {
    const target = this.timingMode === "best-auto"
      ? this.recommendedTargetDurationSeconds
      : this.manualTargetDurationSeconds;

    return this.formatSeconds(target);
  }

  protected get smartModeLabel(): string {
    return this.timingMode === "best-auto" ? "Best auto" : "My target";
  }

  protected get browserVideoLimitLabel(): string {
    return this.formatSeconds(this.browserVideoLimitSeconds);
  }

  protected get isOverBrowserVideoLimit(): boolean {
    return this.totalDuration > this.browserVideoLimitSeconds + 0.001;
  }

  protected get browserVideoSingleRunNotice(): string {
    return `Browser mode: create one local video at a time, up to ${this.browserVideoLimitLabel} per export. Long exports may still take close to playback time.`;
  }

  protected get browserLimitStatusMessage(): string {
    return this.isOverBrowserVideoLimit
      ? `Current video is ${this.formatSeconds(this.totalDuration)}. Browser export is limited to ${this.browserVideoLimitLabel} at a time. Reduce frame lengths or use Best auto.`
      : this.browserVideoSingleRunNotice;
  }

  protected get captionsStatusLabel(): string {
    return this.captionsEnabled ? "On when text is added" : "Off by default";
  }

  protected get brandingStatusLabel(): string {
    return this.brandingEnabled && this.watermarkText.trim() ? this.watermarkText.trim() : "Off by default";
  }

  protected get liveEffectsStatusLabel(): string {
    if (!this.livePhotoEffectsEnabled) return "Off";
    return this.liveEffectOptions.find((item) => item.value === this.liveEffectStyle)?.label ?? "Natural live";
  }

  protected get liveEffectHelper(): string {
    return this.liveEffectOptions.find((item) => item.value === this.liveEffectStyle)?.helper ?? "Clean realistic depth, soft light movement, and subtle polish.";
  }

  protected get endingShareIconsSummary(): string {
    if (!this.outroEnabled) return "Ending off";
    if (this.outroShareIconsEnabled && this.selectedShareIconOptions.length) {
      return this.selectedShareIconOptions.map((item) => item.label).join(" • ");
    }

    if (
      this.outroTitle.trim() ||
      this.outroMessage.trim() ||
      this.outroPrimaryAction.trim() ||
      this.outroSecondaryActions.trim()
    ) {
      return "Text ending";
    }

    return "Clean ending";
  }

  protected get selectedShareIconOptions(): ShareIconOption[] {
    return this.shareIconOptions.filter((item) => this.outroShareIconIds.includes(item.id));
  }

  protected get exportSpeedLabel(): string {
    switch (this.exportSpeedPreset) {
      case "fast":
        return "Fast export";
      case "quality":
        return "High quality";
      default:
        return "Balanced";
    }
  }

  protected get exportSpeedHelper(): string {
    switch (this.exportSpeedPreset) {
      case "fast":
        return "Fast export lowers resolution and FPS for the most reliable browser-only export.";
      case "quality":
        return "High quality keeps more detail, but it can raise browser memory load and export time for long videos.";
      default:
        return "Balanced keeps decent quality while lowering browser load for steadier export.";
    }
  }

  protected get exportResolutionLabel(): string {
    const plan = this.getExportPlan();
    return `${plan.width} × ${plan.height}`;
  }

  protected get exportFpsLabel(): string {
    return `${this.getExportPlan().fps} FPS`;
  }

  protected get exportEtaLabel(): string {
    const durationMinutes = this.totalDuration / 60;
    const baseMultiplier =
      this.exportSpeedPreset === "quality"
        ? 1.06
        : this.exportSpeedPreset === "balanced"
        ? 0.98
        : 0.88;

    let estimatedSeconds = Math.ceil(Math.max(20, this.totalDuration * baseMultiplier));

    if (durationMinutes >= 10) {
      estimatedSeconds = Math.ceil(estimatedSeconds * 1.08);
    }

    if (this.exportPreflight?.memoryGB && this.exportPreflight.memoryGB <= 4) {
      estimatedSeconds = Math.ceil(estimatedSeconds * 1.15);
    }

    if (this.exportPreflight?.cpuCores && this.exportPreflight.cpuCores <= 4) {
      estimatedSeconds = Math.ceil(estimatedSeconds * 1.08);
    }

    return this.formatSeconds(estimatedSeconds);
  }

  protected get deviceCheckSummary(): string {
    if (!this.exportPreflight) {
      return "Device check runs before export to warn about weak memory, limited browser storage, or slower long renders.";
    }

    const parts: string[] = [];

    if (this.exportPreflight.memoryGB) {
      parts.push(`${this.exportPreflight.memoryGB} GB memory`);
    }

    if (this.exportPreflight.cpuCores) {
      parts.push(`${this.exportPreflight.cpuCores} CPU threads`);
    }

    if (this.exportPreflight.freeBytes !== null) {
      parts.push(`${this.formatBytes(this.exportPreflight.freeBytes)} browser storage free`);
    }

    parts.push(`est. output ${this.formatBytes(this.exportPreflight.estimatedOutputBytes)}`);

    return parts.join(" • ");
  }

  protected get exportWarningMessages(): string[] {
    return this.exportPreflight?.messages ?? [];
  }

  protected get estimatedPerSlideDuration(): string {
    if (!this.slides.length) {
      return `${this.safeDuration(this.defaultSlideDuration).toFixed(1)}s / frame`;
    }

    const target = this.timingMode === "best-auto"
      ? this.recommendedTargetDurationSeconds
      : this.manualTargetDurationSeconds;
    const outro = this.outroEnabled ? this.safeDuration(this.outroDuration) : 0;
    const perSlide = Math.max(1.1, (target - outro) / this.slides.length);

    return `${perSlide.toFixed(1)}s / frame`;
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

  protected toggleOutroShareIcon(id: ShareIconId): void {
    const exists = this.outroShareIconIds.includes(id);

    if (exists) {
      this.outroShareIconIds = this.outroShareIconIds.filter((item) => item !== id);
    } else {
      this.outroShareIconIds = [...this.outroShareIconIds, id];
    }

    if (!this.outroShareIconIds.length) {
      this.outroShareIconsEnabled = false;
    }

    this.repaintPreview();
  }

  protected isOutroShareIconActive(id: ShareIconId): boolean {
    return this.outroShareIconIds.includes(id);
  }

  protected applyTimingMode(mode: TimingMode): void {
    this.timingMode = mode;
    this.normalizeTimingInputs();

    if (mode === "target-total" && this.manualTargetDurationSeconds < 6) {
      const recommended = this.recommendedTargetDurationSeconds;
      this.targetVideoMinutes = Math.floor(recommended / 60);
      this.targetVideoSeconds = recommended % 60;
    }

    if (mode === "best-auto" && this.slides.length) {
      this.applySmartTiming();
    }
  }

  protected applyDurationPreset(seconds: number): void {
    const safeSeconds = this.clamp(Math.round(seconds), 5, this.browserVideoLimitSeconds);
    this.timingMode = "target-total";
    this.targetVideoMinutes = Math.floor(safeSeconds / 60);
    this.targetVideoSeconds = safeSeconds % 60;
    this.applySmartTiming();
  }

  protected setExportSpeed(preset: ExportSpeedPreset): void {
    this.exportSpeedPreset = preset;
  }

  protected applySmartTiming(): void {
    if (!this.slides.length) {
      this.statusText = "Add photo scenes first, then smart timing can fit the whole video for you.";
      return;
    }

    this.normalizeTimingInputs();

    const targetTotal = this.timingMode === "best-auto"
      ? this.recommendedTargetDurationSeconds
      : this.manualTargetDurationSeconds;

    const outro = this.outroEnabled ? this.safeDuration(this.outroDuration) : 0;
    const minimumPerSlide = 1.1;
    const minimumSlidesTotal = this.slides.length * minimumPerSlide;
    const availableForSlides = Math.max(minimumSlidesTotal, targetTotal - outro);

    let computedPerSlide = availableForSlides / this.slides.length;
    let cappedForComfort = false;

    if (computedPerSlide < minimumPerSlide) {
      computedPerSlide = minimumPerSlide;
    }

    if (this.timingMode === "best-auto" && computedPerSlide > 8) {
      computedPerSlide = 8;
      cappedForComfort = true;
    }

    const safePerSlide = Number(computedPerSlide.toFixed(2));

    this.slides = this.slides.map((slide) => ({
      ...slide,
      duration: safePerSlide,
    }));

    const actualTotal = this.slides.length * safePerSlide + outro;

    if (cappedForComfort) {
      this.statusText =
        `Best auto kept the timing comfortable. Each image now uses ${safePerSlide.toFixed(1)}s and the video becomes ${this.formatSeconds(actualTotal)}. Switch to My target if you want longer frame holds.`;
    } else {
      this.statusText =
        this.timingMode === "best-auto"
          ? `Best timing applied. Each image now uses about ${safePerSlide.toFixed(1)}s for a ${this.formatSeconds(actualTotal)} video.`
          : `Custom target timing applied. Each image now uses about ${safePerSlide.toFixed(1)}s so your video reaches about ${this.formatSeconds(actualTotal)} total.`;
    }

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
    if (this.brandingEnabled) {
      this.watermarkText = template.watermark;
    }

    // Keep optional soundtrack label and ending text empty by default.
    // Users can add them manually or from the sample chips in settings.

    const motionSequence = this.getMotionSequenceForPack(this.selectedMotionPackId, template);

    if (updateSlides && this.slides.length) {
      this.slides = this.slides.map((slide, index) => ({
        ...slide,
        duration: template.slideDuration,
        overlay: template.overlay,
        motion: motionSequence[index % motionSequence.length],
        caption:
          this.captionsEnabled && (slide.caption?.trim() || template.captionExample)
            ? slide.caption?.trim() || template.captionExample
            : "",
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
    this.liveEffectStrength = this.clamp(this.liveEffectStrength, 0, 1);

    if (!this.brandingEnabled) {
      this.watermarkText = "";
    }

    if (!this.captionsEnabled) {
      this.slides = this.slides.map((slide) => ({ ...slide, caption: slide.caption?.trim() || "" }));
    }

    this.musicTitleText = this.musicTitleText.trim();
    this.outroTitle = this.outroTitle.trim();
    this.outroMessage = this.outroMessage.trim();
    this.outroPrimaryAction = this.outroPrimaryAction.trim();
    this.outroSecondaryActions = this.outroSecondaryActions
      .split("•")
      .map((item) => item.trim())
      .filter(Boolean)
      .join(" • ");

    if (!this.outroShareIconsEnabled) {
      this.outroShareIconIds = [];
    } else if (!this.outroShareIconIds.length) {
      this.outroShareIconIds = ["whatsapp", "instagram", "youtube"];
    }

    this.normalizeTimingInputs();
    this.repaintPreview();
  }

  protected openSettingsModal(): void {
    this.normalizeTimingInputs();
    this.settingsModalOpen = true;
    void this.refreshExportPreflight();
  }

  protected closeSettingsModal(): void {
    this.settingsModalOpen = false;
  }

  protected applyBestDefaults(): void {
    this.selectedPublishTargetId = "custom";
    this.selectedMotionPackId = "template";
    this.timingMode = "best-auto";
    this.exportSpeedPreset = "balanced";
    this.audioLoopEnabled = true;
    this.seamlessAudioBlendEnabled = true;
    this.audioLoopCrossfade = 0.18;
    this.captionsEnabled = false;
    this.brandingEnabled = false;
    this.livePhotoEffectsEnabled = true;
    this.liveEffectStyle = "natural";
    this.liveEffectStrength = 0.72;
    this.showMusicTitle = false;
    this.outroEnabled = true;
    this.outroShareIconsEnabled = true;
    this.outroShareIconIds = ["whatsapp", "instagram", "youtube"];
    this.watermarkText = "";
    this.outroTitle = "";
    this.outroMessage = "";
    this.outroPrimaryAction = "";
    this.outroSecondaryActions = "";

    this.applyTemplate(this.selectedTemplateId, false);

    if (this.slides.length) {
      this.applyMotionPack("template");
      this.applySmartTiming();
    } else {
      this.onPreviewSettingsChange();
      this.statusText = "Best default video settings are ready. Add photos and start preview.";
    }
  }

  protected applySettingsAndClose(): void {
    this.onPreviewSettingsChange();

    if (this.slides.length) {
      this.applySmartTiming();
    }

    this.settingsModalOpen = false;
    this.statusText = this.slides.length
      ? this.browserLimitStatusMessage
      : "Video settings saved. Add photos to generate the full video flow.";
  }

  private normalizeTimingInputs(): void {
    let minutes = Math.max(0, Math.floor(Number(this.targetVideoMinutes) || 0));
    let seconds = Math.max(0, Math.floor(Number(this.targetVideoSeconds) || 0));

    if (seconds >= 60) {
      minutes += Math.floor(seconds / 60);
      seconds = seconds % 60;
    }

    if (minutes > this.browserVideoLimitMinutes) {
      minutes = this.browserVideoLimitMinutes;
      seconds = 0;
    }

    if (minutes === this.browserVideoLimitMinutes && seconds > 0) {
      seconds = 0;
    }

    this.targetVideoMinutes = minutes;
    this.targetVideoSeconds = seconds;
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
    this.outroShareIconsEnabled = true;
    if (!this.outroShareIconIds.length) {
      this.outroShareIconIds = ["whatsapp", "instagram", "youtube"];
    }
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
        slide.caption = this.captionsEnabled ? template.captionExample : "";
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
      if (!this.captionsEnabled) {
        slide.caption = slide.caption?.trim() || "";
      }
    }

    this.liveEffectStrength = this.clamp(this.liveEffectStrength, 0, 1);

    this.statusText = this.isOverBrowserVideoLimit
      ? this.browserLimitStatusMessage
      : "Scene updated. You can still fine-tune every frame here.";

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
    this.exportPreflightAccepted = false;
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

  private getExportPlan(): ExportPlan {
    const sourceLongSide = Math.max(this.canvasWidth, this.canvasHeight);
    const maxLongSide =
      this.exportSpeedPreset === "fast"
        ? 720
        : this.exportSpeedPreset === "balanced"
        ? 960
        : Math.min(sourceLongSide, 1280);

    const scale = Math.min(1, maxLongSide / Math.max(sourceLongSide, 1));

    return {
      width: this.toEven(this.canvasWidth * scale),
      height: this.toEven(this.canvasHeight * scale),
      fps:
        this.exportSpeedPreset === "fast"
          ? 12
          : this.exportSpeedPreset === "balanced"
          ? 18
          : Math.max(24, Math.min(this.fps, 30)),
      bitrate:
        this.exportSpeedPreset === "fast"
          ? 2_200_000
          : this.exportSpeedPreset === "balanced"
          ? 4_000_000
          : 7_000_000,
      modeLabel:
        this.exportSpeedPreset === "fast"
          ? "Fast export"
          : this.exportSpeedPreset === "balanced"
          ? "Balanced export"
          : "High quality export",
      helper:
        this.exportSpeedPreset === "fast"
          ? "Most reliable browser-only mode for long videos and weaker laptops or phones."
          : this.exportSpeedPreset === "balanced"
          ? "Decent quality with lower browser load for steadier export."
          : "Highest detail, but it uses more memory and can be slower for long videos."
    };
  }

  private toEven(value: number): number {
    const rounded = Math.max(2, Math.round(value));
    return rounded % 2 === 0 ? rounded : rounded - 1;
  }

  protected async exportVideo(): Promise<void> {
    if (this.exportModalState === "rendering") return;

    if (this.isOverBrowserVideoLimit) {
      this.exportModalState = "error";
      this.exportProgress = 0;
      this.exportStatusText = `Browser-based export supports one video at a time up to ${this.browserVideoLimitLabel}. Current video is ${this.formatSeconds(this.totalDuration)}. Reduce scene durations or apply Best auto.`;
      this.statusText = `Shorten the video to ${this.browserVideoLimitLabel} or less before exporting.`;
      return;
    }

    if (!this.canExport) return;

    const exportPlan = this.getExportPlan();
    const preflight = await this.assessExportPreflight(exportPlan);
    this.exportPreflight = preflight;

    if (preflight.requiresConfirmation && !this.exportPreflightAccepted) {
      this.exportModalState = "warning";
      this.exportProgress = 0;
      this.exportStatusText = `This ${this.formatSeconds(this.totalDuration)} browser export may take longer or feel heavier on this device.`;
      this.statusText = "Device and storage warning ready. Review it before exporting.";
      return;
    }

    await this.runExport(exportPlan);
  }

  protected proceedExportAnyway(): void {
    this.exportPreflightAccepted = true;
    void this.exportVideo();
  }

  protected useFastExportAndContinue(): void {
    this.exportSpeedPreset = "fast";
    this.exportPreflightAccepted = true;
    void this.exportVideo();
  }

  private async runExport(exportPlan: ExportPlan): Promise<void> {
    this.stopPreview(false);

    this.exportModalState = "rendering";
    this.exportProgress = 0;
    this.exportStatusText = `Preparing ${exportPlan.modeLabel.toLowerCase()}…`;
    this.pendingExportBlob = null;
    this.pendingExportFileName = "";

    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = exportPlan.width;
    exportCanvas.height = exportPlan.height;

    const ctx = exportCanvas.getContext("2d");
    if (!ctx) {
      this.exportModalState = "error";
      this.exportStatusText = "Could not initialize export canvas.";
      return;
    }

 const format = new WebMOutputFormat();
const target = new BufferTarget();
let output: Output<WebMOutputFormat, BufferTarget> | undefined;

try {
  output = new Output({
    format,
    target,
  });

  const videoCodec =
    (await getFirstEncodableVideoCodec(format.getSupportedVideoCodecs(), {
      width: exportPlan.width,
      height: exportPlan.height,
    })) ?? "vp8";

  const videoSource = new CanvasSource(exportCanvas, {
    codec: videoCodec,
    bitrate: exportPlan.bitrate,
  });

  output.addVideoTrack(videoSource);

      const mixedAudio = await this.buildExportAudioBuffer();
      if (mixedAudio) {
        const audioCodec =
          (await getFirstEncodableAudioCodec(format.getSupportedAudioCodecs())) ?? "opus";

        const audioBitrate = this.exportSpeedPreset === "quality"
          ? 160_000
          : this.exportSpeedPreset === "balanced"
          ? 128_000
          : 96_000;

        const audioSource = new MediabunnyAudioBufferSource({
          codec: audioCodec,
          bitrate: audioBitrate,
        });
        output.addAudioTrack(audioSource);

        await output.start();

        const frameDuration = 1 / Math.max(1, exportPlan.fps);
        const totalFrames = Math.max(1, Math.ceil(this.totalDuration * exportPlan.fps));
        const wallClockStart = performance.now();

        for (let frameIndex = 0; frameIndex < totalFrames; frameIndex += 1) {
          const timestamp = Math.min(this.totalDuration, frameIndex * frameDuration);
          const remaining = Math.max(0, this.totalDuration - timestamp);
          const duration = Math.max(
            1 / Math.max(1, exportPlan.fps),
            Math.min(frameDuration, remaining || frameDuration)
          );

          this.renderTimelineFrame(ctx, exportCanvas, timestamp, false);
          await videoSource.add(
            timestamp,
            duration,
            frameIndex % Math.max(1, exportPlan.fps * 2) === 0 ? { keyFrame: true } : undefined
          );

          const progress = Math.round(((frameIndex + 1) / totalFrames) * 100);
          this.exportProgress = progress;

          const elapsedSeconds = Math.max(0.1, (performance.now() - wallClockStart) / 1000);
          const framesPerSecond = (frameIndex + 1) / elapsedSeconds;
          const remainingFrames = Math.max(0, totalFrames - frameIndex - 1);
          const remainingSeconds = framesPerSecond > 0 ? Math.ceil(remainingFrames / framesPerSecond) : 0;

          this.exportStatusText = `Encoding video… ${progress}% • ${frameIndex + 1}/${totalFrames} frames • about ${this.formatSeconds(remainingSeconds)} left`;

          if (frameIndex % Math.max(12, exportPlan.fps) === 0) {
            await this.sleep(0);
          }
        }

        await audioSource.add(mixedAudio);
      } else {
        await output.start();

        const frameDuration = 1 / Math.max(1, exportPlan.fps);
        const totalFrames = Math.max(1, Math.ceil(this.totalDuration * exportPlan.fps));
        const wallClockStart = performance.now();

        for (let frameIndex = 0; frameIndex < totalFrames; frameIndex += 1) {
          const timestamp = Math.min(this.totalDuration, frameIndex * frameDuration);
          const remaining = Math.max(0, this.totalDuration - timestamp);
          const duration = Math.max(
            1 / Math.max(1, exportPlan.fps),
            Math.min(frameDuration, remaining || frameDuration)
          );

          this.renderTimelineFrame(ctx, exportCanvas, timestamp, false);
          await videoSource.add(
            timestamp,
            duration,
            frameIndex % Math.max(1, exportPlan.fps * 2) === 0 ? { keyFrame: true } : undefined
          );

          const progress = Math.round(((frameIndex + 1) / totalFrames) * 100);
          this.exportProgress = progress;

          const elapsedSeconds = Math.max(0.1, (performance.now() - wallClockStart) / 1000);
          const framesPerSecond = (frameIndex + 1) / elapsedSeconds;
          const remainingFrames = Math.max(0, totalFrames - frameIndex - 1);
          const remainingSeconds = framesPerSecond > 0 ? Math.ceil(remainingFrames / framesPerSecond) : 0;

          this.exportStatusText = `Encoding video… ${progress}% • ${frameIndex + 1}/${totalFrames} frames • about ${this.formatSeconds(remainingSeconds)} left`;

          if (frameIndex % Math.max(12, exportPlan.fps) === 0) {
            await this.sleep(0);
          }
        }
      }

     await output.finalize();

const mimeType = await output.getMimeType().catch(() => "video/webm");
const buffer = target.buffer;
if (!buffer) {
  throw new Error("Export buffer is empty.");
}

      const blob = new Blob([buffer], {
        type: mimeType || "video/webm",
      });

      this.pendingExportBlob = blob;
      this.pendingExportFileName = `smartutilitiesai-creative-video-${Date.now()}.webm`;
      this.exportModalState = "ready";
      this.exportProgress = 100;
      this.exportStatusText = `Your video is ready. ${exportPlan.width} × ${exportPlan.height} • ${exportPlan.fps} FPS • ${exportPlan.modeLabel}.`;
      this.statusText = "Export completed successfully.";
    } catch (error) {
      console.error(error);
      this.exportModalState = "error";
      this.exportStatusText = `Export failed in this browser. Switch to Fast export, keep the video within ${this.browserVideoLimitLabel}, and try again.`;
      this.statusText = "Export failed.";

      if (output) {
        await output.cancel().catch(() => undefined);
      }
    } finally {
      this.repaintPreview();
    }
  }

  private async buildExportAudioBuffer(): Promise<AudioBuffer | null> {
    const decoded = this.decodedAudioBuffer ?? (this.audioUrl ? await this.decodeAudioTrack(this.audioUrl) : null);
    if (!decoded) {
      return null;
    }

    this.decodedAudioBuffer = decoded;

    const totalPlayForSeconds = Math.max(
      0.05,
      Math.min(
        this.totalDuration,
        this.audioLoopEnabled ? this.totalDuration : decoded.duration
      )
    );

    const sampleRate = Math.max(22050, Math.min(48000, decoded.sampleRate || 48000));
    const channelCount = Math.max(1, Math.min(2, decoded.numberOfChannels || 2));

    const offlineContext = new OfflineAudioContext({
      numberOfChannels: channelCount,
      length: Math.max(1, Math.ceil(totalPlayForSeconds * sampleRate)),
      sampleRate,
    });

    this.scheduleBufferedAudioTimeline({
      ctx: offlineContext,
      destination: offlineContext.destination,
      buffer: decoded,
      offsetSeconds: 0,
      totalPlayForSeconds,
      loopEnabled: this.audioLoopEnabled,
      crossfadeSeconds: this.seamlessAudioBlendEnabled ? this.audioLoopCrossfade : 0,
      volume: this.audioVolume,
    });

    return await offlineContext.startRendering();
  }

  private async refreshExportPreflight(): Promise<void> {
    this.exportPreflight = await this.assessExportPreflight(this.getExportPlan());
  }

  private async assessExportPreflight(
    exportPlan: ExportPlan
  ): Promise<ExportPreflightAssessment> {
    const nav = navigator as Navigator & { deviceMemory?: number };
    const memoryGB = typeof nav.deviceMemory === "number" ? nav.deviceMemory : null;
    const cpuCores =
      typeof navigator.hardwareConcurrency === "number"
        ? navigator.hardwareConcurrency
        : null;

    let freeBytes: number | null = null;

    try {
      if (navigator.storage?.estimate) {
        const estimate = await navigator.storage.estimate();
        if (typeof estimate.quota === "number" && typeof estimate.usage === "number") {
          freeBytes = Math.max(0, estimate.quota - estimate.usage);
        }
      }
    } catch {
      freeBytes = null;
    }

    const estimatedOutputBytes = Math.ceil(
      ((exportPlan.bitrate / 8) * Math.max(this.totalDuration, 1)) * 1.18
    );

    const messages: string[] = [];
    let recommendedPreset: ExportSpeedPreset = this.exportSpeedPreset;

    if (this.totalDuration > 12 * 60 && this.exportSpeedPreset !== "fast") {
      recommendedPreset = "fast";
      messages.push(
        `Long browser exports above 12 minutes are steadier in Fast mode. ${this.exportSpeedLabel} can take longer on this device.`
      );
    }

    if (memoryGB !== null && memoryGB <= 4) {
      recommendedPreset = "fast";
      messages.push(
        `This device reports about ${memoryGB} GB memory, so long export jobs can slow down or crash if other heavy tabs stay open.`
      );
    }

    if (cpuCores !== null && cpuCores <= 4) {
      messages.push(
        `CPU resources look limited (${cpuCores} threads), so animation-heavy scenes may export more slowly.`
      );
    }

    if (freeBytes !== null && freeBytes < Math.max(estimatedOutputBytes * 2, 900 * 1024 * 1024)) {
      recommendedPreset = "fast";
      messages.push(
        `Available browser storage looks tight (${this.formatBytes(freeBytes)} free). Export may need more temporary space and can fail if storage fills up.`
      );
    }

    if (!messages.length && this.totalDuration >= 18 * 60 && this.exportSpeedPreset === "quality") {
      recommendedPreset = "fast";
      messages.push(
        `A ${this.formatSeconds(this.totalDuration)} Quality export is heavy for browser mode. Fast export will be more reliable.`
      );
    }

    return {
      recommendedPreset,
      requiresConfirmation: messages.length > 0,
      memoryGB,
      cpuCores,
      freeBytes,
      estimatedOutputBytes,
      messages,
    };
  }

  private formatBytes(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";

    const units = ["B", "KB", "MB", "GB", "TB"];
    let value = bytes;
    let unitIndex = 0;

    while (value >= 1024 && unitIndex < units.length - 1) {
      value /= 1024;
      unitIndex += 1;
    }

    const precision = unitIndex <= 1 ? 0 : value >= 10 ? 1 : 2;
    return `${value.toFixed(precision)} ${units[unitIndex]}`;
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

    this.renderTimelineFrame(ctx, canvas, this.previewCurrentTime, this.previewChromeEnabled);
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
    timeSeconds: number,
    includeHud = false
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

      this.drawOutroScene(ctx, cw, ch, outroProgress, includeHud ? timeSeconds : null);
      return;
    }

    if (!this.slides.length) {
      this.drawOutroScene(ctx, cw, ch, 0, includeHud ? timeSeconds : null);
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

    if (includeHud) {
      this.drawHud(ctx, cw, ch, timeSeconds);
    }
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
    progress: number,
    hudTimeSeconds: number | null = null
  ): void {
    const bg = ctx.createLinearGradient(0, 0, cw, ch);
    bg.addColorStop(0, "#060d1b");
    bg.addColorStop(0.52, "#0b1630");
    bg.addColorStop(1, "#16102a");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);

    const ambientA = ctx.createRadialGradient(cw * 0.22, ch * 0.18, 18, cw * 0.22, ch * 0.18, cw * 0.42);
    ambientA.addColorStop(0, "rgba(99,102,241,0.32)");
    ambientA.addColorStop(1, "rgba(99,102,241,0)");
    ctx.fillStyle = ambientA;
    ctx.fillRect(0, 0, cw, ch);

    const ambientB = ctx.createRadialGradient(cw * 0.78, ch * 0.22, 18, cw * 0.78, ch * 0.22, cw * 0.34);
    ambientB.addColorStop(0, "rgba(236,72,153,0.24)");
    ambientB.addColorStop(1, "rgba(236,72,153,0)");
    ctx.fillStyle = ambientB;
    ctx.fillRect(0, 0, cw, ch);

    const iconItems = this.outroShareIconsEnabled ? this.selectedShareIconOptions : [];
    const title = this.outroTitle.trim();
    const message = this.outroMessage.trim();
    const primary = this.outroPrimaryAction.trim();
    const chips = this.outroSecondaryActions
      .split("•")
      .map((value) => value.trim())
      .filter(Boolean);

    const hasTitle = !!title;
    const hasMessage = !!message;
    const hasPrimary = !!primary;
    const hasChips = chips.length > 0;
    const hasIcons = iconItems.length > 0;
    const textMode = hasTitle || hasMessage || hasPrimary || hasChips;

    const floatY = (1 - progress) * 20;
    const panelW = Math.min(cw * 0.82, 760);
    const panelX = (cw - panelW) / 2;
    const panelTop = ch * (textMode ? 0.23 : 0.43) + floatY;
    const panelH = textMode ? Math.min(ch * 0.50, 480) : Math.min(ch * 0.2, 170);

    ctx.save();
    ctx.globalAlpha = 0.7 + progress * 0.3;

    if (textMode) {
      this.fillRoundRect(ctx, panelX, panelTop, panelW, panelH, 36, "rgba(8, 13, 29, 0.72)");
      this.strokeRoundRect(ctx, panelX, panelTop, panelW, panelH, 36, "rgba(255,255,255,0.12)");

      const sheen = ctx.createLinearGradient(panelX, panelTop, panelX + panelW, panelTop + panelH);
      sheen.addColorStop(0, "rgba(255,255,255,0.07)");
      sheen.addColorStop(0.5, "rgba(255,255,255,0.02)");
      sheen.addColorStop(1, "rgba(255,255,255,0.06)");
      this.fillRoundRect(ctx, panelX + 1, panelTop + 1, panelW - 2, panelH - 2, 34, sheen);
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    let cursorY = textMode ? panelTop + 78 : panelTop + panelH / 2;

    if (hasTitle) {
      ctx.fillStyle = "rgba(255,255,255,0.97)";
      ctx.font = `800 ${Math.max(30, Math.floor(cw * 0.038))}px Inter, Arial, sans-serif`;
      ctx.fillText(title, cw / 2, cursorY);
      cursorY += 54;
    }

    if (hasMessage) {
      ctx.fillStyle = "rgba(226,232,240,0.9)";
      ctx.font = `600 ${Math.max(18, Math.floor(cw * 0.02))}px Inter, Arial, sans-serif`;
      const lines = this.wrapText(ctx, message, Math.min(panelW - 76, cw * 0.72), 3, Math.max(18, Math.floor(cw * 0.02)));
      lines.forEach((line, index) => {
        ctx.fillText(line, cw / 2, cursorY + index * 32);
      });
      cursorY += lines.length * 32 + 26;
    }

    if (hasPrimary) {
      const buttonW = Math.min(280, panelW - 80);
      const buttonH = 54;
      const buttonX = cw / 2 - buttonW / 2;
      const buttonY = cursorY;
      const buttonFill = ctx.createLinearGradient(buttonX, buttonY, buttonX + buttonW, buttonY + buttonH);
      buttonFill.addColorStop(0, "rgba(139,92,246,0.96)");
      buttonFill.addColorStop(1, "rgba(236,72,153,0.96)");
      this.fillRoundRect(ctx, buttonX, buttonY, buttonW, buttonH, 999, buttonFill);
      this.strokeRoundRect(ctx, buttonX, buttonY, buttonW, buttonH, 999, "rgba(255,255,255,0.22)");
      ctx.fillStyle = "rgba(255,255,255,0.98)";
      ctx.font = `800 ${Math.max(18, Math.floor(cw * 0.019))}px Inter, Arial, sans-serif`;
      ctx.fillText(primary, cw / 2, buttonY + buttonH / 2 + 1);
      cursorY += buttonH + 20;
    }

    if (hasChips) {
      const chipGap = 12;
      const chipHeight = 40;
      const chipPadding = 20;
      ctx.font = `700 ${Math.max(15, Math.floor(cw * 0.015))}px Inter, Arial, sans-serif`;
      const metrics = chips.map((chip) => Math.max(94, ctx.measureText(chip).width + chipPadding * 2));
      const totalWidth = metrics.reduce((sum, width) => sum + width, 0) + Math.max(0, metrics.length - 1) * chipGap;
      let chipX = cw / 2 - totalWidth / 2;
      for (let index = 0; index < chips.length; index += 1) {
        const chipWidth = metrics[index];
        this.fillRoundRect(ctx, chipX, cursorY, chipWidth, chipHeight, 999, "rgba(255,255,255,0.08)");
        this.strokeRoundRect(ctx, chipX, cursorY, chipWidth, chipHeight, 999, "rgba(255,255,255,0.12)");
        ctx.fillStyle = "rgba(255,255,255,0.94)";
        ctx.fillText(chips[index], chipX + chipWidth / 2, cursorY + chipHeight / 2 + 1);
        chipX += chipWidth + chipGap;
      }
      cursorY += chipHeight + 26;
    }

    if (hasIcons) {
      const iconSize = Math.max(52, Math.min(68, Math.floor(cw * 0.11)));
      const iconGap = Math.max(12, Math.floor(iconSize * 0.26));
      const totalWidth = iconItems.length * iconSize + Math.max(0, iconItems.length - 1) * iconGap;
      let iconX = cw / 2 - totalWidth / 2;
      const iconY = textMode ? Math.min(cursorY, panelTop + panelH - iconSize - 26) : panelTop + (panelH - iconSize) / 2;

      for (const icon of iconItems) {
        const glow = ctx.createRadialGradient(iconX + iconSize / 2, iconY + iconSize / 2, 8, iconX + iconSize / 2, iconY + iconSize / 2, iconSize * 0.95);
        glow.addColorStop(0, this.withAlpha(icon.color, 0.36));
        glow.addColorStop(1, this.withAlpha(icon.color, 0));
        ctx.fillStyle = glow;
        ctx.fillRect(iconX - 18, iconY - 18, iconSize + 36, iconSize + 36);

        this.fillRoundRect(ctx, iconX, iconY, iconSize, iconSize, 20, "rgba(255,255,255,0.10)");
        this.strokeRoundRect(ctx, iconX, iconY, iconSize, iconSize, 20, this.withAlpha(icon.color, 0.72), 1.4);

        ctx.fillStyle = "rgba(255,255,255,0.98)";
        ctx.font = `800 ${Math.max(22, Math.floor(iconSize * 0.42))}px Inter, Arial, sans-serif`;
        ctx.fillText(icon.emoji, iconX + iconSize / 2, iconY + iconSize / 2 + 1);
        iconX += iconSize + iconGap;
      }
    }

    const bottomText = !textMode && !hasIcons ? "" : "";
    if (bottomText) {
      ctx.fillStyle = "rgba(226,232,240,0.68)";
      ctx.font = `600 ${Math.max(16, Math.floor(cw * 0.016))}px Inter, Arial, sans-serif`;
      ctx.fillText(bottomText, cw / 2, panelTop + panelH + 46);
    }

    if (hudTimeSeconds !== null) {
      this.drawHud(ctx, cw, ch, hudTimeSeconds);
    }

    if (this.showMusicTitle && this.musicTitleText.trim()) {
      this.drawMusicTitle(ctx, cw, ch);
    }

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
    ctx.filter = this.getPhotoFilter(progress);
    ctx.drawImage(image, x, y, drawWidth, drawHeight);
    ctx.filter = "none";

    if (this.livePhotoEffectsEnabled) {
      this.drawLivePhotoAtmosphere(ctx, cw, ch, progress);
    }

    const overlay = this.clamp(slide.overlay, 0, 0.85);
    const gradient = ctx.createLinearGradient(0, ch * 0.22, 0, ch);
    gradient.addColorStop(0, `rgba(5, 9, 22, ${0.04 + overlay * 0.18})`);
    gradient.addColorStop(1, `rgba(5, 9, 22, ${0.40 + overlay * 0.65})`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, cw, ch);

    if (this.captionsEnabled && slide.caption.trim()) {
      this.drawCaption(ctx, cw, ch, slide.caption.trim(), progress);
    }


    this.drawMusicTitle(ctx, cw, ch);
    ctx.restore();
  }

  private getPhotoFilter(progress: number): string {
    if (!this.livePhotoEffectsEnabled) {
      return "none";
    }

    const intensity = this.clamp(this.liveEffectStrength, 0, 1);

    switch (this.liveEffectStyle) {
      case "cinematic": {
        const contrast = (1.04 + intensity * 0.08).toFixed(2);
        const saturate = (1.02 + intensity * 0.1).toFixed(2);
        const brightness = (0.96 + intensity * 0.04 + Math.sin(progress * Math.PI) * 0.015).toFixed(2);
        return `contrast(${contrast}) saturate(${saturate}) brightness(${brightness})`;
      }
      case "dreamy": {
        const saturate = (1.04 + intensity * 0.06).toFixed(2);
        const brightness = (1 + intensity * 0.06).toFixed(2);
        return `saturate(${saturate}) brightness(${brightness})`;
      }
      default: {
        const contrast = (1.02 + intensity * 0.04).toFixed(2);
        const brightness = (0.98 + intensity * 0.03 + Math.sin(progress * Math.PI) * 0.01).toFixed(2);
        return `contrast(${contrast}) brightness(${brightness})`;
      }
    }
  }

  private drawLivePhotoAtmosphere(
    ctx: CanvasRenderingContext2D,
    cw: number,
    ch: number,
    progress: number
  ): void {
    const intensity = this.clamp(this.liveEffectStrength, 0, 1);
    const sweepX = cw * (0.18 + progress * 0.64);
    const sweepY = ch * (0.24 + Math.sin(progress * Math.PI * 2) * 0.05);
    const sweep = ctx.createRadialGradient(sweepX, sweepY, 10, sweepX, sweepY, cw * 0.36);

    if (this.liveEffectStyle === "dreamy") {
      sweep.addColorStop(0, `rgba(255, 216, 238, ${0.13 + intensity * 0.09})`);
      sweep.addColorStop(1, "rgba(255, 216, 238, 0)");
    } else if (this.liveEffectStyle === "cinematic") {
      sweep.addColorStop(0, `rgba(255, 212, 158, ${0.10 + intensity * 0.07})`);
      sweep.addColorStop(1, "rgba(255, 212, 158, 0)");
    } else {
      sweep.addColorStop(0, `rgba(255,255,255, ${0.08 + intensity * 0.05})`);
      sweep.addColorStop(1, "rgba(255,255,255, 0)");
    }

    ctx.fillStyle = sweep;
    ctx.fillRect(0, 0, cw, ch);

    const particleCount = this.liveEffectStyle === "cinematic" ? 5 : 7;
    ctx.fillStyle = this.liveEffectStyle === "dreamy" ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.11)";

    for (let i = 0; i < particleCount; i += 1) {
      const drift = progress * (i % 2 === 0 ? 1 : -1);
      const px = ((cw * 0.16) + i * (cw * 0.12) + drift * cw * 0.08) % (cw + 80);
      const py = ch * (0.18 + (i * 0.11) % 0.55) + Math.sin(progress * Math.PI * 2 + i) * 18;
      const radius = 2 + (i % 3) * 1.8;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawCaption(
    ctx: CanvasRenderingContext2D,
    cw: number,
    ch: number,
    text: string,
    progress: number
  ): void {
    const boxWidth = cw * 0.8;
    const x = (cw - boxWidth) / 2;
    const lift = (1 - this.clamp(progress * 1.8, 0, 1)) * 22;
    const y = ch * 0.72 + lift;

    const fontSize = Math.max(24, Math.floor(cw * 0.03));
    const lines = this.wrapText(ctx, text, boxWidth - 64, 2, fontSize);
    const lineHeight = Math.max(38, cw * 0.028);
    const boxHeight = lines.length * lineHeight + 42;
    const reveal = 0.68 + this.clamp(progress * 1.8, 0, 1) * 0.32;

    ctx.save();
    ctx.globalAlpha *= reveal;

    this.fillRoundRect(ctx, x, y, boxWidth, boxHeight, 28, "rgba(7, 12, 28, 0.68)");
    this.strokeRoundRect(ctx, x, y, boxWidth, boxHeight, 28, "rgba(255,255,255,0.14)");

    const accent = ctx.createLinearGradient(x, y, x + boxWidth, y);
    accent.addColorStop(0, "rgba(255,255,255,0.08)");
    accent.addColorStop(0.5, "rgba(255,255,255,0.24)");
    accent.addColorStop(1, "rgba(255,255,255,0.08)");
    ctx.fillStyle = accent;
    ctx.beginPath();
    this.roundRectPath(ctx, x + 20, y + 14, boxWidth - 40, 6, 999);
    ctx.fill();

    ctx.fillStyle = "rgba(255,255,255,0.97)";
    ctx.font = `800 ${fontSize}px Inter, Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    lines.forEach((line, index) => {
      ctx.fillText(line, cw / 2, y + 28 + lineHeight / 2 + index * lineHeight);
    });

    ctx.restore();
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

    if (this.brandingEnabled && this.watermarkText.trim()) {
      ctx.fillStyle = "rgba(255,255,255,0.86)";
      ctx.textAlign = "right";
      ctx.font = `700 ${Math.max(16, Math.floor(cw * 0.014))}px Inter, Arial, sans-serif`;
      ctx.fillText(this.watermarkText.trim(), cw - 32, ch - 66);
    }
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
    ctx: AudioContext | OfflineAudioContext;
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

  private withAlpha(color: string, alpha: number): string {
    if (color.startsWith("#")) {
      const hex = color.slice(1);
      const normalized = hex.length === 3
        ? hex.split("").map((part) => part + part).join("")
        : hex.padEnd(6, "0").slice(0, 6);
      const value = Number.parseInt(normalized, 16);
      const r = (value >> 16) & 255;
      const g = (value >> 8) & 255;
      const b = value & 255;
      return `rgba(${r}, ${g}, ${b}, ${this.clamp(alpha, 0, 1)})`;
    }

    return color;
  }

  private fillRoundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
    fillStyle: string | CanvasGradient
  ): void {
    ctx.save();
    ctx.fillStyle = fillStyle;
    this.roundRectPath(ctx, x, y, width, height, radius);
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
    strokeStyle: string | CanvasGradient,
    lineWidth = 1
  ): void {
    ctx.save();
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    this.roundRectPath(ctx, x, y, width, height, radius);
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
