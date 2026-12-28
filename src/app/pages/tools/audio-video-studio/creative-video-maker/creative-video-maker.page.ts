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
  Mp4OutputFormat,
  canEncodeVideo,
  CanvasSource,
  AudioBufferSource as MediabunnyAudioBufferSource,
  getFirstEncodableVideoCodec,
  getFirstEncodableAudioCodec,
} from "mediabunny";
import { ensureAacEncoder } from "../../../../services/media/media-encode";

type MotionPreset =
  | "zoom-in"
  | "zoom-out"
  | "pan-left"
  | "pan-right"
  | "pan-up"
  | "pan-down"
  | "push-in-focus"
  | "dolly-out"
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
type AliveMotionPresetId =
  | "cinematic-alive"
  | "divine-glow"
  | "dreamy-motion"
  | "viral-fast-cut"
  | "emotional-story"
  | "luxury-gold"
  | "temple-aura"
  | "nature-flow"
  | "kids-fun-pop"
  | "epic-trailer";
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

type OutroActionIconId = "subscribe" | "follow" | "like" | "share" | "comment";
type VoiceoverStatus = "idle" | "preparing" | "playing" | "done" | "error";

interface VoiceoverSegment {
  text: string;
  slideIndex: number;
  startTime: number;
  duration: number;
}

interface BeatMarker {
  time: number;
  strength: number;
}

interface OutroActionIconOption {
  id: OutroActionIconId;
  label: string;
  sublabel: string;
  emoji: string;
  color: string;
}

type EndScreenTemplateId = "youtube-classic" | "minimal-dark" | "split-bold" | "creator-spotlight";

interface EndScreenTemplate {
  id: EndScreenTemplateId;
  label: string;
  emoji: string;
  description: string;
}

interface SlideAsset {
  id: string;
  name: string;
  file: File;
  url: string;
  // Image-specific (undefined for video items)
  image?: HTMLImageElement;
  // Video-specific (undefined for image items)
  mediaType?: "image" | "video";
  video?: HTMLVideoElement;
  videoDuration?: number;    // original clip length in seconds
  trimStart?: number;        // seconds from start to begin playback
  trimEnd?: number;          // seconds from start to end playback (undefined = full)
  itemMuted?: boolean;       // mute audio track for this clip in export
  fitMode?: "cover" | "contain"; // how the media fills the canvas frame
  // Common fields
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

interface AliveMotionPreset {
  id: AliveMotionPresetId;
  label: string;
  emoji: string;
  description: string;
  mood: string;
  motionPackId: MotionPackId;
  parallaxEnabled: boolean;
  liveEffectStyle: LiveEffectStyle;
  liveEffectStrength: number;
  videoEffectStyle: VideoEffectStyle;
  videoEffectStrength: number;
  atmosphereEffectsEnabled: boolean;
  atmosphereEffectStyle: AtmosphereEffectStyle;
  atmosphereEffectStrength: number;
  transition: TransitionPreset;
  transitionDuration: number;
  sceneChangeSpeed: number;
  defaultSlideDuration: number;
  captionsEnabled: boolean;
  captionLayout: CaptionLayout;
  beatReactive: boolean;
  microShake: number;
  focusShift: number;
  lightLeak: number;
  lensFlare: number;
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

interface AudioLoopProfile {
  regionStartSeconds: number;
  regionEndSeconds: number;
  playableDurationSeconds: number;
  leadingTrimSeconds: number;
  trailingTrimSeconds: number;
  suggestedCrossfadeSeconds: number;
}

type VideoEffectStyle =
  | "none"
  | "vivid"
  | "cinematic-grade"
  | "warm"
  | "cool"
  | "mono"
  | "vintage";

type LogoPosition =
  | "top-left"
  | "top-center"
  | "top-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

interface VideoEffectOption {
  value: VideoEffectStyle;
  label: string;
  helper: string;
}

interface LogoPositionOption {
  value: LogoPosition;
  label: string;
}

type ExportFileFormat = "mp4" | "webm";
type AtmosphereEffectStyle =
  | "none"
  | "divine-glow"
  | "diya-glow"
  | "glowing-dust"
  | "light-particles"
  | "gold-rain"
  | "cinematic-sparkles"
  | "soft-embers"
  | "light-streaks"
  | "rain"
  | "heavy-rain"
  | "fog"
  | "wind"
  | "snow"
  | "petals"
  | "fireflies";

type CaptionLayout = "bottom-center" | "top-center" | "center" | "lyric" | "kinetic" | "ticker";

interface ExportFormatOption {
  value: ExportFileFormat;
  label: string;
  helper: string;
}

interface AtmosphereEffectOption {
  value: AtmosphereEffectStyle;
  label: string;
  helper: string;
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

  @ViewChild("alivePresetScroller")
  alivePresetScrollerRef?: ElementRef<HTMLDivElement>;

  protected aspectPreset: AspectPreset = "9:16";
  protected transition: TransitionPreset = "fade";

  protected canvasWidth = 1080;
  protected canvasHeight = 1920;
  protected fps = 30;

  protected defaultSlideDuration = 2.8;
  protected transitionDuration = 0.42;

  protected watermarkText = "";

  protected slides: SlideAsset[] = [];

  protected audioUrl = "";
  protected audioFileName = "";
  protected audioDuration = 0;
  protected audioVolume = 0.95;
  protected audioLoopEnabled = true;
  protected seamlessAudioBlendEnabled = true;
  protected audioLoopCrossfade = 0.36;
  protected selectedAudioPresetId = "";
  protected selectedPublishTargetId: PublishTargetId = "instagram-reel";
  protected selectedMotionPackId: MotionPackId = "smooth";
  protected selectedAliveMotionPresetId: AliveMotionPresetId = "cinematic-alive";
  protected timingMode: TimingMode = "best-auto";

  // ── AI Shorts Studio ──────────────────────────────────────────
  protected voiceoverEnabled = false;
  protected voiceoverScript = "";
  protected voiceoverRate = 0.9;
  protected voiceoverPitch = 1.0;
  protected voiceoverVolumeCtrl = 0.85;
  protected voiceoverStatus: VoiceoverStatus = "idle";
  protected voiceoverSegments: VoiceoverSegment[] = [];
  protected availableVoices: SpeechSynthesisVoice[] = [];
  protected selectedVoiceName = "";
  protected voiceoverAutoCaptions = true;
  private currentUtterance: SpeechSynthesisUtterance | null = null;

  protected beatSyncEnabled = false;
  protected beatMarkers: BeatMarker[] = [];
  protected beatSyncAnalyzing = false;
  protected beatSyncApplied = false;

  protected parallaxEnabled = false;
  protected captionLayout: CaptionLayout = "bottom-center";
  protected captionSpeed = 1.0;        // 0.3 – 3.0 multiplier for kinetic/ticker
  protected captionStartOffset = 0;    // seconds to delay caption appearance on each slide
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
  protected exportFileFormat: ExportFileFormat = "mp4";
  protected lastResolvedExportFormat: ExportFileFormat = "webm";
  protected lastExportFallbackNote = "";
  protected exportPreflight: ExportPreflightAssessment | null = null;
  protected exportPreflightAccepted = false;
  protected pendingExportBlob: Blob | null = null;
  protected pendingExportFileName = "";

  protected selectedTemplateId = "story";

  protected captionsEnabled = false;
  protected brandingEnabled = false;
  protected livePhotoEffectsEnabled = true;
  protected liveEffectStyle: LiveEffectStyle = "natural";
  protected liveEffectStrength = 0.64;
  protected outroShareIconsEnabled = true;
  protected outroShareIconIds: ShareIconId[] = ["whatsapp", "instagram", "youtube"];

  // Big end-screen action icons (Subscribe, Follow, Like…)
  protected outroActionIconsEnabled = true;
  protected outroActionIconIds: OutroActionIconId[] = ["subscribe", "follow"];

  protected readonly outroActionIconOptions: OutroActionIconOption[] = [
    { id: "subscribe", label: "Subscribe", sublabel: "Hit the bell 🔔", emoji: "🔔", color: "#ef4444" },
    { id: "follow",    label: "Follow",    sublabel: "Stay updated",    emoji: "❤️",  color: "#ec4899" },
    { id: "like",      label: "Like",      sublabel: "Show love",       emoji: "👍",  color: "#3b82f6" },
    { id: "share",     label: "Share",     sublabel: "Spread the word", emoji: "🔁",  color: "#22c55e" },
    { id: "comment",   label: "Comment",   sublabel: "Let me know!",    emoji: "💬",  color: "#8b5cf6" },
  ];

  // ── Professional End Screen ──
  protected endScreenEnabled = true;
  protected endScreenTemplateId: EndScreenTemplateId = "youtube-classic";
  protected endScreenChannelName = "";
  protected endScreenSubtitle = "New videos every week";
  protected endScreenSubscribeText = "Subscribe";
  protected endScreenUpNextTitle = "Watch Next";
  protected endScreenAvatarObjectUrl = "";
  protected endScreenAvatarImage: HTMLImageElement | null = null;
  protected endScreenAvatarFileName = "";
  protected endScreenAvatarNone = false;  // user explicitly chose no avatar

  protected readonly endScreenTemplates: EndScreenTemplate[] = [
    { id: "youtube-classic",   emoji: "▶️", label: "YouTube Classic",    description: "Avatar left, big thanks center, Up Next card right." },
    { id: "minimal-dark",      emoji: "🌙", label: "Minimal Dark",        description: "Clean centered channel name with subscribe CTA." },
    { id: "split-bold",        emoji: "⚡", label: "Split Bold",          description: "Two-panel bold layout — brand left, CTA right." },
    { id: "creator-spotlight", emoji: "✨", label: "Creator Spotlight",   description: "Large avatar center with dual action buttons below." },
  ];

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

  protected videoEffectStyle: VideoEffectStyle = "cinematic-grade";
  protected videoEffectStrength = 0.18;

  protected logoObjectUrl = "";
  protected logoImage: HTMLImageElement | null = null;
  protected logoFileName = "";
  protected logoEnabled = false;
  protected logoPosition: LogoPosition = "bottom-right";
  protected logoScale = 0.12;
  protected logoOpacity = 0.92;

  protected sceneChangeSpeed = 1;
  protected loopImagesToFillDuration = true;
  protected atmosphereEffectsEnabled = true;
  protected atmosphereEffectStyle: AtmosphereEffectStyle = "divine-glow";
  protected atmosphereEffectStrength = 0.52;

  // Drag-and-drop state
  protected photoDragActive = false;
  protected audioDragActive = false;

  // Audio fade controls
  protected audioFadeInEnabled = false;
  protected audioFadeOutEnabled = false;
  protected audioFadeInDuration = 2.0;
  protected audioFadeOutDuration = 2.0;

  // Creator growth overlay (mid-video social prompt)
  protected creatorOverlayEnabled = false;
  protected creatorOverlayStyle: "subscribe" | "like-subscribe" | "follow" | "like-share" | "comment" = "subscribe";
  protected creatorOverlayPosition: "bottom" | "bottom-right" | "bottom-left" | "top" = "bottom";
  protected creatorOverlayStartTime = 3;
  protected creatorOverlayDuration = 5;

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

  protected readonly videoEffectOptions: VideoEffectOption[] = [
    {
      value: "none",
      label: "Clean",
      helper: "No extra color filter. Keeps the export natural and clean.",
    },
    {
      value: "vivid",
      label: "Vivid",
      helper: "Brighter color, slightly richer contrast, more punch for reels.",
    },
    {
      value: "cinematic-grade",
      label: "Cinematic grade",
      helper: "Deeper contrast with a premium film-like mood.",
    },
    {
      value: "warm",
      label: "Warm glow",
      helper: "Adds a warm golden feel that suits family and festive videos.",
    },
    {
      value: "cool",
      label: "Cool tone",
      helper: "Adds a cooler modern color mood.",
    },
    {
      value: "mono",
      label: "Black & white",
      helper: "Stylized monochrome look for dramatic storytelling.",
    },
    {
      value: "vintage",
      label: "Vintage",
      helper: "Soft retro tone with gentle faded warmth.",
    },
  ];


  protected readonly exportFormatOptions: ExportFormatOption[] = [
    {
      value: "mp4",
      label: "MP4",
      helper: "Best for Instagram, YouTube and WhatsApp. Falls back to WebM only if this browser cannot make MP4.",
    },
    {
      value: "webm",
      label: "WebM",
      helper: "Fastest and most reliable browser-only download format for the current export engine.",
    },
  ];

  protected readonly logoPositionOptions: LogoPositionOption[] = [
    { value: "top-left", label: "Top left" },
    { value: "top-center", label: "Top center" },
    { value: "top-right", label: "Top right" },
    { value: "bottom-left", label: "Bottom left" },
    { value: "bottom-center", label: "Bottom center" },
    { value: "bottom-right", label: "Bottom right" },
  ];


  protected readonly atmosphereEffectOptions: AtmosphereEffectOption[] = [
    {
      value: "divine-glow",
      label: "Divine glow",
      helper: "Soft sacred glow with elegant floating light for premium spiritual and emotional videos.",
    },
    {
      value: "diya-glow",
      label: "Diya flicker",
      helper: "Warm lamp glow, temple flicker, and sacred ember shimmer for bhakti and festival scenes.",
    },
    {
      value: "glowing-dust",
      label: "Glowing dust",
      helper: "Tiny drifting dust particles that make still photos feel more alive without looking noisy.",
    },
    {
      value: "light-particles",
      label: "Floating lights",
      helper: "Balanced cinematic bokeh particles that stay subtle in both preview and export.",
    },
    {
      value: "gold-rain",
      label: "Gold rain",
      helper: "Elegant falling golden particles for devotional, festive, and celebratory scenes.",
    },
    {
      value: "cinematic-sparkles",
      label: "Cinematic sparkles",
      helper: "Premium sparkle accents that lift dramatic storytelling without stealing attention.",
    },
    {
      value: "soft-embers",
      label: "Soft embers",
      helper: "Warm ember particles with gentle lift for epic, emotional, and memory-style videos.",
    },
    {
      value: "light-streaks",
      label: "Light streaks",
      helper: "Slow elegant streaks that add motion energy to creative reels and promos.",
    },
    {
      value: "rain",
      label: "Rain",
      helper: "Realistic falling raindrops with depth — great for emotional and monsoon scenes.",
    },
    {
      value: "heavy-rain",
      label: "Heavy Rain",
      helper: "Dense storm rain with strong motion blur and atmospheric intensity.",
    },
    {
      value: "fog",
      label: "Fog / Mist",
      helper: "Rolling layered fog planes that drift across the frame for a mysterious mood.",
    },
    {
      value: "wind",
      label: "Wind",
      helper: "Horizontal wind streaks and dust that make the air feel alive and cinematic.",
    },
    {
      value: "snow",
      label: "Snow",
      helper: "Gently falling snowflakes with size variation — peaceful winter and devotional scenes.",
    },
    {
      value: "petals",
      label: "Falling Petals",
      helper: "Pink and white flower petals drifting down — perfect for bhajan, temple, and wedding videos.",
    },
    {
      value: "fireflies",
      label: "Fireflies",
      helper: "Softly pulsing glowing orbs that drift in the dark — magical and spiritual atmosphere.",
    },
    {
      value: "none",
      label: "Clean frame",
      helper: "No overlay particles. Keeps the frame fully clean.",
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
    { value: "push-in-focus", label: "Push-in focus" },
    { value: "dolly-out", label: "Dolly out" },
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
      motions: ["zoom-in", "float", "zoom-out", "pan-right", "push-in-focus"],
    },
    {
      id: "live",
      label: "Live feel",
      emoji: "⚡",
      description: "More energetic movement for reels, promos, and shorts.",
      motions: ["ken-burns", "drift-left", "drift-right", "pulse", "pan-up", "push-in-focus"],
    },
    {
      id: "cinematic",
      label: "Cinematic",
      emoji: "🎥",
      description: "Classic dramatic camera motion for premium storytelling.",
      motions: ["zoom-in", "push-in-focus", "pan-left", "dolly-out", "pan-right"],
    },
    {
      id: "calm",
      label: "Calm",
      emoji: "🫧",
      description: "Slow subtle movement for meditation and peaceful slideshows.",
      motions: ["float", "zoom-in", "none", "pan-up", "dolly-out"],
    },
  ];

  protected readonly aliveMotionPresets: AliveMotionPreset[] = [
    {
      id: "cinematic-alive",
      label: "Cinematic Alive",
      emoji: "🎞️",
      description: "Premium slow zoom, push-in focus, light leaks, and refined cinematic motion for emotional scenes.",
      mood: "Elegant camera motion with film glow",
      motionPackId: "cinematic",
      parallaxEnabled: true,
      liveEffectStyle: "cinematic",
      liveEffectStrength: 0.74,
      videoEffectStyle: "cinematic-grade",
      videoEffectStrength: 0.22,
      atmosphereEffectsEnabled: true,
      atmosphereEffectStyle: "glowing-dust",
      atmosphereEffectStrength: 0.48,
      transition: "cross-zoom",
      transitionDuration: 0.46,
      sceneChangeSpeed: 0.94,
      defaultSlideDuration: 3.3,
      captionsEnabled: true,
      captionLayout: "bottom-center",
      beatReactive: false,
      microShake: 0.12,
      focusShift: 0.6,
      lightLeak: 0.85,
      lensFlare: 0.35,
    },
    {
      id: "divine-glow",
      label: "Divine Glow",
      emoji: "✨",
      description: "Aura pulse, golden particles, lens warmth, and gentle parallax for sacred or uplifting moments.",
      mood: "Spiritual shine with floating light",
      motionPackId: "smooth",
      parallaxEnabled: true,
      liveEffectStyle: "dreamy",
      liveEffectStrength: 0.82,
      videoEffectStyle: "warm",
      videoEffectStrength: 0.2,
      atmosphereEffectsEnabled: true,
      atmosphereEffectStyle: "divine-glow",
      atmosphereEffectStrength: 0.66,
      transition: "fade",
      transitionDuration: 0.42,
      sceneChangeSpeed: 0.9,
      defaultSlideDuration: 3.5,
      captionsEnabled: true,
      captionLayout: "center",
      beatReactive: false,
      microShake: 0.06,
      focusShift: 0.4,
      lightLeak: 0.62,
      lensFlare: 0.6,
    },
    {
      id: "dreamy-motion",
      label: "Dreamy Motion",
      emoji: "🌸",
      description: "Soft blur shift, warm glow, floating petals, and gentle reveals for love and memory videos.",
      mood: "Romantic softness with alive depth",
      motionPackId: "smooth",
      parallaxEnabled: true,
      liveEffectStyle: "dreamy",
      liveEffectStrength: 0.88,
      videoEffectStyle: "warm",
      videoEffectStrength: 0.22,
      atmosphereEffectsEnabled: true,
      atmosphereEffectStyle: "petals",
      atmosphereEffectStrength: 0.64,
      transition: "fade",
      transitionDuration: 0.4,
      sceneChangeSpeed: 0.9,
      defaultSlideDuration: 3.4,
      captionsEnabled: true,
      captionLayout: "lyric",
      beatReactive: false,
      microShake: 0.08,
      focusShift: 0.72,
      lightLeak: 0.78,
      lensFlare: 0.28,
    },
    {
      id: "viral-fast-cut",
      label: "Viral Fast Cut",
      emoji: "🥁",
      description: "Beat sync zoom hits, motion blur transitions, and energetic kinetic text for reels and promos.",
      mood: "Fast punchy creator energy",
      motionPackId: "live",
      parallaxEnabled: true,
      liveEffectStyle: "cinematic",
      liveEffectStrength: 0.8,
      videoEffectStyle: "vivid",
      videoEffectStrength: 0.26,
      atmosphereEffectsEnabled: true,
      atmosphereEffectStyle: "cinematic-sparkles",
      atmosphereEffectStrength: 0.44,
      transition: "cross-zoom",
      transitionDuration: 0.28,
      sceneChangeSpeed: 1.32,
      defaultSlideDuration: 2.15,
      captionsEnabled: true,
      captionLayout: "kinetic",
      beatReactive: true,
      microShake: 0.24,
      focusShift: 0.36,
      lightLeak: 0.56,
      lensFlare: 0.22,
    },
    {
      id: "emotional-story",
      label: "Emotional Story",
      emoji: "💛",
      description: "Slow zoom, dolly-out reveal, soft particles, and warm ending energy for story-driven edits.",
      mood: "Gentle emotion with cinematic breathing",
      motionPackId: "cinematic",
      parallaxEnabled: true,
      liveEffectStyle: "dreamy",
      liveEffectStrength: 0.76,
      videoEffectStyle: "warm",
      videoEffectStrength: 0.18,
      atmosphereEffectsEnabled: true,
      atmosphereEffectStyle: "light-particles",
      atmosphereEffectStrength: 0.46,
      transition: "cross-zoom",
      transitionDuration: 0.44,
      sceneChangeSpeed: 0.92,
      defaultSlideDuration: 3.5,
      captionsEnabled: true,
      captionLayout: "bottom-center",
      beatReactive: false,
      microShake: 0.1,
      focusShift: 0.68,
      lightLeak: 0.74,
      lensFlare: 0.2,
    },
    {
      id: "luxury-gold",
      label: "Luxury Gold",
      emoji: "👑",
      description: "Gold rain, polished lens flare, clean push-in, and upscale premium contrast for luxury visuals.",
      mood: "Golden prestige and smooth reveal",
      motionPackId: "cinematic",
      parallaxEnabled: true,
      liveEffectStyle: "cinematic",
      liveEffectStrength: 0.78,
      videoEffectStyle: "vintage",
      videoEffectStrength: 0.18,
      atmosphereEffectsEnabled: true,
      atmosphereEffectStyle: "gold-rain",
      atmosphereEffectStrength: 0.58,
      transition: "cross-zoom",
      transitionDuration: 0.4,
      sceneChangeSpeed: 0.98,
      defaultSlideDuration: 3,
      captionsEnabled: true,
      captionLayout: "top-center",
      beatReactive: false,
      microShake: 0.08,
      focusShift: 0.52,
      lightLeak: 0.84,
      lensFlare: 0.72,
    },
    {
      id: "temple-aura",
      label: "Temple Aura",
      emoji: "🪔",
      description: "Diya flicker, petals, aura pulse, and peaceful camera motion made for bhakti and temple videos.",
      mood: "Sacred warmth with devotional movement",
      motionPackId: "calm",
      parallaxEnabled: true,
      liveEffectStyle: "dreamy",
      liveEffectStrength: 0.84,
      videoEffectStyle: "warm",
      videoEffectStrength: 0.22,
      atmosphereEffectsEnabled: true,
      atmosphereEffectStyle: "diya-glow",
      atmosphereEffectStrength: 0.7,
      transition: "fade",
      transitionDuration: 0.42,
      sceneChangeSpeed: 0.84,
      defaultSlideDuration: 3.8,
      captionsEnabled: true,
      captionLayout: "lyric",
      beatReactive: false,
      microShake: 0.05,
      focusShift: 0.5,
      lightLeak: 0.66,
      lensFlare: 0.44,
    },
    {
      id: "nature-flow",
      label: "Nature Flow",
      emoji: "🌿",
      description: "Parallax travel depth, lens flare, mist drift, and smooth pan motion for landscapes and nature.",
      mood: "Open-air cinematic movement",
      motionPackId: "smooth",
      parallaxEnabled: true,
      liveEffectStyle: "natural",
      liveEffectStrength: 0.72,
      videoEffectStyle: "cool",
      videoEffectStrength: 0.16,
      atmosphereEffectsEnabled: true,
      atmosphereEffectStyle: "fog",
      atmosphereEffectStrength: 0.52,
      transition: "cross-zoom",
      transitionDuration: 0.4,
      sceneChangeSpeed: 0.96,
      defaultSlideDuration: 3.2,
      captionsEnabled: false,
      captionLayout: "top-center",
      beatReactive: false,
      microShake: 0.09,
      focusShift: 0.44,
      lightLeak: 0.46,
      lensFlare: 0.68,
    },
    {
      id: "kids-fun-pop",
      label: "Kids Fun Pop",
      emoji: "🎈",
      description: "Brighter text pop, playful punch-ins, and cheerful sparkle motion for kids and learning shorts.",
      mood: "Bouncy energy with readable motion",
      motionPackId: "live",
      parallaxEnabled: true,
      liveEffectStyle: "natural",
      liveEffectStrength: 0.74,
      videoEffectStyle: "vivid",
      videoEffectStrength: 0.22,
      atmosphereEffectsEnabled: true,
      atmosphereEffectStyle: "light-particles",
      atmosphereEffectStrength: 0.42,
      transition: "fade",
      transitionDuration: 0.32,
      sceneChangeSpeed: 1.18,
      defaultSlideDuration: 2.35,
      captionsEnabled: true,
      captionLayout: "kinetic",
      beatReactive: true,
      microShake: 0.18,
      focusShift: 0.3,
      lightLeak: 0.38,
      lensFlare: 0.14,
    },
    {
      id: "epic-trailer",
      label: "Epic Trailer",
      emoji: "⚡",
      description: "Dramatic dolly-out, fog, sparks, and strong motion blur cuts for cinematic trailer-style edits.",
      mood: "High-impact depth and dramatic reveal",
      motionPackId: "live",
      parallaxEnabled: true,
      liveEffectStyle: "cinematic",
      liveEffectStrength: 0.86,
      videoEffectStyle: "cinematic-grade",
      videoEffectStrength: 0.28,
      atmosphereEffectsEnabled: true,
      atmosphereEffectStyle: "soft-embers",
      atmosphereEffectStrength: 0.58,
      transition: "cross-zoom",
      transitionDuration: 0.34,
      sceneChangeSpeed: 1.18,
      defaultSlideDuration: 2.55,
      captionsEnabled: true,
      captionLayout: "center",
      beatReactive: true,
      microShake: 0.22,
      focusShift: 0.58,
      lightLeak: 0.52,
      lensFlare: 0.34,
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
    {
      id: "motivation",
      label: "Motivation",
      emoji: "💪",
      description:
        "Bold punchy cuts for motivational quotes, gym reels, and success stories.",
      aspect: "9:16",
      transition: "cross-zoom",
      slideDuration: 2.2,
      overlay: 0.28,
      watermark: "smartutilitiesai.com",
      captionExample: "Every day is a new chance to grow",
      motions: ["zoom-in", "pan-left", "zoom-out", "pan-right", "ken-burns"],
      musicTitleSample: "Motivation Beat",
      outroTitle: "Keep going!",
      outroMessage: "Like, share, and follow for daily motivation.",
      outroPrimaryAction: "Follow",
      outroSecondaryActions: "Like • Save",
    },
    {
      id: "quotes",
      label: "Aesthetic Quotes",
      emoji: "✍️",
      description:
        "Text-forward aesthetic layout for quotes, poetry, and daily reflections.",
      aspect: "9:16",
      transition: "fade",
      slideDuration: 3.8,
      overlay: 0.46,
      watermark: "smartutilitiesai.com",
      captionExample: "Not all storms come to disrupt your life",
      motions: ["none", "zoom-in", "float", "none"],
      musicTitleSample: "Aesthetic Piano",
      outroTitle: "More quotes daily",
      outroMessage: "Follow for beautiful words that inspire your day.",
      outroPrimaryAction: "Follow",
      outroSecondaryActions: "Save • Share",
    },
    {
      id: "travel-cinematic",
      label: "Travel",
      emoji: "✈️",
      description:
        "Wide cinematic pacing for travel vlogs, destination reels, and adventures.",
      aspect: "16:9",
      transition: "cross-zoom",
      slideDuration: 3.2,
      overlay: 0.22,
      watermark: "smartutilitiesai.com",
      captionExample: "The world is a book — explore every page",
      motions: ["ken-burns", "pan-left", "zoom-in", "pan-right", "zoom-out"],
      musicTitleSample: "Travel Adventure Theme",
      outroTitle: "Next destination",
      outroMessage: "Follow for more travel stories and adventures.",
      outroPrimaryAction: "Follow",
      outroSecondaryActions: "Like • Share",
    },
    {
      id: "news-shorts",
      label: "News Shorts",
      emoji: "📰",
      description:
        "Clean, informative pacing for news bites, updates, and rapid explainers.",
      aspect: "9:16",
      transition: "cross-zoom",
      slideDuration: 2.6,
      overlay: 0.32,
      watermark: "smartutilitiesai.com",
      captionExample: "Breaking: here's what you need to know",
      motions: ["none", "zoom-in", "pan-left", "zoom-out"],
      musicTitleSample: "News Background Beat",
      outroTitle: "Stay informed",
      outroMessage: "Follow for daily news updates and trending stories.",
      outroPrimaryAction: "Follow",
      outroSecondaryActions: "Share • Like",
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
  private decodedAudioLoopProfile: AudioLoopProfile | null = null;

  private liveStream: MediaStream | null = null;
  private cameraRecorder: MediaRecorder | null = null;
  private cameraChunks: Blob[] = [];

  ngAfterViewInit(): void {
    this.applyBestDefaults();
    this.repaintPreview();
    void this.refreshExportPreflight();
    // Pre-load voices (some browsers populate this asynchronously)
    if (window.speechSynthesis) {
      this.loadVoices();
      window.speechSynthesis.onvoiceschanged = () => this.loadVoices();
    }
  }

  ngOnDestroy(): void {
    this.stopPreview(true);
    this.stopVoiceover();
    this.stopCamera();

    for (const slide of this.slides) {
      this.releaseSlideMedia(slide);
    }

    for (const clip of this.recordedClips) {
      URL.revokeObjectURL(clip.url);
    }

    if (this.logoObjectUrl) {
      URL.revokeObjectURL(this.logoObjectUrl);
    }

    this.releaseAudioUrlIfNeeded();
  }

  /** Revoke object URL and tear down any video element attached to a slide. */
  private releaseSlideMedia(slide: SlideAsset): void {
    URL.revokeObjectURL(slide.url);
    if (slide.video) {
      slide.video.pause();
      slide.video.removeAttribute("src");
      slide.video.load();
      slide.video = undefined;
    }
  }

  protected get totalSlides(): number {
    return this.slides.length;
  }

  private get baseSlidesDuration(): number {
    return this.slides.reduce(
      (sum, slide) => sum + this.getEffectiveSlideDuration(slide.duration),
      0
    );
  }

  private get desiredSceneTrackDuration(): number {
    const outro = this.outroEnabled ? this.safeDuration(this.outroDuration) : 0;
    const manualTarget =
      this.timingMode === "target-total"
        ? Math.max(0, this.manualTargetDurationSeconds - outro)
        : 0;
    const audioDriven = this.audioUrl && !this.audioLoopEnabled ? this.audioDuration : 0;

    return Math.max(manualTarget, audioDriven, 0);
  }

  private get slidesDuration(): number {
    const base = this.baseSlidesDuration;
    if (!this.loopImagesToFillDuration || base <= 0.001) {
      return base;
    }

    return Math.max(base, this.desiredSceneTrackDuration);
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

  protected get hasLogo(): boolean {
    return !!this.logoImage && !!this.logoObjectUrl;
  }

  protected get brandingStatusLabel(): string {
    if (this.hasLogo && this.logoEnabled) {
      return `Logo • ${this.logoPositionOptions.find((item) => item.value === this.logoPosition)?.label ?? "Bottom right"}`;
    }

    return this.brandingEnabled && this.watermarkText.trim() ? this.watermarkText.trim() : "Off by default";
  }

  protected get videoEffectStatusLabel(): string {
    return this.videoEffectOptions.find((item) => item.value === this.videoEffectStyle)?.label ?? "Clean";
  }

  protected get videoEffectHelper(): string {
    return this.videoEffectOptions.find((item) => item.value === this.videoEffectStyle)?.helper
      ?? "No extra color filter. Keeps the export natural and clean.";
  }


  protected get exportFormatLabel(): string {
    return this.exportFileFormat === "mp4" ? "MP4" : "WebM";
  }

  protected get exportFormatHelper(): string {
    if (this.exportFileFormat === "mp4") {
      return "MP4 is ready to upload to Instagram, YouTube and WhatsApp. WebM is used only if this browser cannot make MP4.";
    }

    return "WebM uses the native browser-safe encoder path and is the most reliable direct browser output format here.";
  }

  protected get exportFormatRuntimeBadge(): string {
    if (this.exportFileFormat === "mp4") {
      return this.lastExportFallbackNote ? "WebM (MP4 unavailable here)" : "MP4";
    }

    return "WebM browser export";
  }

  protected get sceneSpeedStatusLabel(): string {
    const speed = this.sceneChangeSpeed;
    if (speed > 1.02) {
      return `${speed.toFixed(2)}× faster scene flow`;
    }
    if (speed < 0.98) {
      return `${(1 / speed).toFixed(2)}× longer scene hold`;
    }
    return "Balanced scene pacing";
  }

  protected get sceneSpeedHelper(): string {
    return `Scene speed changes both preview and export. Current effective transition is ${this.getEffectiveTransitionDuration().toFixed(2)}s.`;
  }

  protected get imageLoopStatusLabel(): string {
    if (!this.loopImagesToFillDuration) {
      return "Scene track ends when the last uploaded image finishes.";
    }

    const desired = this.desiredSceneTrackDuration;
    if (desired > this.baseSlidesDuration + 0.05) {
      return `Images will repeat smoothly until the video fills about ${this.formatSeconds(Math.ceil(desired))} before the ending scene.`;
    }

    return "Images can repeat automatically if the video target becomes longer than the uploaded scene track.";
  }

  protected get atmosphereEffectsStatusLabel(): string {
    if (!this.atmosphereEffectsEnabled || this.atmosphereEffectStyle === "none") {
      return "Clean frame";
    }

    return this.atmosphereEffectOptions.find((item) => item.value === this.atmosphereEffectStyle)?.label ?? "Divine glow";
  }

  protected get atmosphereEffectHelper(): string {
    return this.atmosphereEffectOptions.find((item) => item.value === this.atmosphereEffectStyle)?.helper
      ?? "Soft premium overlay motion that stays visible in preview and export.";
  }

  protected get audioLoopStatusLabel(): string {
    if (!this.audioUrl) return "No soundtrack";
    if (!this.audioLoopEnabled) return "Play once";
    return this.seamlessAudioBlendEnabled ? "Seamless loop" : "Standard repeat";
  }

  protected get audioLoopDiagnosticText(): string {
    if (!this.audioUrl) {
      return "Upload or apply a soundtrack to enable browser-scheduled looping.";
    }

    const profile = this.decodedAudioLoopProfile;
    if (!profile) {
      return "The soundtrack is preloaded and decoded so preview and export can use timing-safe audio scheduling.";
    }

    const trimMs = Math.round((profile.leadingTrimSeconds + profile.trailingTrimSeconds) * 1000);
    if (trimMs > 16) {
      return `Loop analysis trimmed about ${trimMs} ms of silent padding around the repeat point for smoother joins.`;
    }

    return "Loop analysis found a clean repeat region. Seamless mode uses overlap scheduling so the join is not felt.";
  }

  protected get liveEffectsStatusLabel(): string {
    if (!this.livePhotoEffectsEnabled) return "Off";
    return this.liveEffectOptions.find((item) => item.value === this.liveEffectStyle)?.label ?? "Natural live";
  }

  protected get activeAliveMotionPreset(): AliveMotionPreset {
    return (
      this.aliveMotionPresets.find((item) => item.id === this.selectedAliveMotionPresetId) ??
      this.aliveMotionPresets[0]
    );
  }

  protected get aliveMotionPresetLabel(): string {
    return `${this.activeAliveMotionPreset.emoji} ${this.activeAliveMotionPreset.label}`;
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
      return `${this.getEffectiveSlideDuration(this.defaultSlideDuration).toFixed(1)}s / frame`;
    }

    const target = this.timingMode === "best-auto"
      ? this.recommendedTargetDurationSeconds
      : this.manualTargetDurationSeconds;
    const outro = this.outroEnabled ? this.safeDuration(this.outroDuration) : 0;
    const perSlide = Math.max(1.1, (target - outro) / this.slides.length);

    return `${perSlide.toFixed(1)}s visible / frame`;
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

  protected get selectedOutroActionIconOptions(): OutroActionIconOption[] {
    return this.outroActionIconOptions.filter((item) =>
      this.outroActionIconIds.includes(item.id)
    );
  }

  protected isOutroActionIconActive(id: OutroActionIconId): boolean {
    return this.outroActionIconIds.includes(id);
  }

  protected toggleOutroActionIcon(id: OutroActionIconId): void {
    if (this.outroActionIconIds.includes(id)) {
      this.outroActionIconIds = this.outroActionIconIds.filter((i) => i !== id);
    } else {
      this.outroActionIconIds = [...this.outroActionIconIds, id];
    }
    this.onPreviewSettingsChange();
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
    const rawPerSlide = Number(this.getRawDurationForVisualDuration(safePerSlide).toFixed(2));

    this.slides = this.slides.map((slide) => ({
      ...slide,
      duration: rawPerSlide,
    }));

    const actualTotal = this.slides.length * safePerSlide + outro;

    if (cappedForComfort) {
      this.statusText =
        `Best auto kept the timing comfortable. Each image now uses ${safePerSlide.toFixed(1)}s and the video becomes ${this.formatSeconds(actualTotal)}. Switch to My target if you want longer frame holds.`;
    } else {
      this.statusText =
        this.timingMode === "best-auto"
          ? `Best timing applied. Each image now shows about ${safePerSlide.toFixed(1)}s on screen for a ${this.formatSeconds(actualTotal)} video.`
          : `Custom target timing applied. Each image now shows about ${safePerSlide.toFixed(1)}s on screen so your video reaches about ${this.formatSeconds(actualTotal)} total.`;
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

  protected scrollAlivePresetRow(direction: -1 | 1): void {
    const el = this.alivePresetScrollerRef?.nativeElement;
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

  protected isAliveMotionPresetActive(id: AliveMotionPresetId): boolean {
    return this.selectedAliveMotionPresetId === id;
  }

  protected applyAliveMotionPreset(presetId: AliveMotionPresetId, updateSlides = true): void {
    const preset = this.aliveMotionPresets.find((item) => item.id === presetId);
    if (!preset) return;

    this.selectedAliveMotionPresetId = preset.id;
    this.selectedMotionPackId = preset.motionPackId;
    this.parallaxEnabled = preset.parallaxEnabled;
    this.livePhotoEffectsEnabled = true;
    this.liveEffectStyle = preset.liveEffectStyle;
    this.liveEffectStrength = preset.liveEffectStrength;
    this.videoEffectStyle = preset.videoEffectStyle;
    this.videoEffectStrength = preset.videoEffectStrength;
    this.atmosphereEffectsEnabled = preset.atmosphereEffectsEnabled;
    this.atmosphereEffectStyle = preset.atmosphereEffectStyle;
    this.atmosphereEffectStrength = preset.atmosphereEffectStrength;
    this.transition = preset.transition;
    this.transitionDuration = preset.transitionDuration;
    this.sceneChangeSpeed = preset.sceneChangeSpeed;
    this.defaultSlideDuration = preset.defaultSlideDuration;
    this.captionsEnabled = preset.captionsEnabled;
    this.captionLayout = preset.captionLayout;

    const motionSequence = this.getMotionSequenceForPack(preset.motionPackId, this.activeTemplate);
    if (updateSlides && this.slides.length) {
      this.slides = this.slides.map((slide, index) => ({
        ...slide,
        duration: preset.defaultSlideDuration,
        motion: motionSequence[index % motionSequence.length],
      }));
      this.applySmartTiming();
    } else {
      this.onPreviewSettingsChange();
    }

    const beatHint = preset.beatReactive && this.audioUrl
      ? " Load music and tap Beat sync for rhythm-aware cuts."
      : "";
    this.statusText = `${preset.label} preset applied — ${preset.mood}.${beatHint}`;
    this.repaintPreview();
  }

  protected onPreviewSettingsChange(): void {
    this.defaultSlideDuration = this.safeDuration(this.defaultSlideDuration);
    this.outroDuration = this.safeDuration(this.outroDuration);
    this.liveEffectStrength = this.clamp(this.liveEffectStrength, 0, 1);
    this.videoEffectStrength = this.clamp(this.videoEffectStrength, 0, 1);
    this.atmosphereEffectStrength = this.clamp(this.atmosphereEffectStrength, 0, 1);
    this.sceneChangeSpeed = this.clamp(this.sceneChangeSpeed, 0.55, 1.85);
    this.logoScale = this.clamp(this.logoScale, 0.06, 0.28);
    this.logoOpacity = this.clamp(this.logoOpacity, 0.15, 1);

    if (!this.brandingEnabled && !this.hasLogo) {
      this.watermarkText = "";
    }

    if (!this.hasLogo) {
      this.logoEnabled = false;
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
    this.selectedMotionPackId = "cinematic";
    this.selectedAliveMotionPresetId = "cinematic-alive";
    this.timingMode = "best-auto";
    this.exportSpeedPreset = "balanced";
    this.audioLoopEnabled = true;
    this.seamlessAudioBlendEnabled = true;
    this.audioLoopCrossfade = 0.24;
    this.audioVolume = 0.95;
    this.captionsEnabled = false;
    this.brandingEnabled = false;
    this.livePhotoEffectsEnabled = true;
    this.liveEffectStyle = "cinematic";
    this.liveEffectStrength = 0.72;
    this.videoEffectStyle = "cinematic-grade";
    this.videoEffectStrength = 0.22;
    this.sceneChangeSpeed = 0.94;
    this.loopImagesToFillDuration = true;
    this.exportFileFormat = "mp4";
    this.atmosphereEffectsEnabled = true;
    this.atmosphereEffectStyle = "glowing-dust";
    this.atmosphereEffectStrength = 0.48;
    this.logoEnabled = !!this.logoImage;
    this.logoPosition = "bottom-right";
    this.logoScale = 0.11;
    this.logoOpacity = 0.94;
    this.showMusicTitle = false;
    this.outroEnabled = true;
    this.outroShareIconsEnabled = true;
    this.outroShareIconIds = ["whatsapp", "instagram", "youtube"];
    this.watermarkText = "";
    this.outroTitle = "";
    this.outroMessage = "";
    this.outroPrimaryAction = "";
    this.outroSecondaryActions = "";

    // AI Shorts Studio defaults
    this.parallaxEnabled = true;
    this.voiceoverAutoCaptions = true;
    this.voiceoverEnabled = false;
    this.voiceoverRate = 0.9;
    this.voiceoverPitch = 1.0;
    this.voiceoverVolumeCtrl = 0.85;
    this.beatSyncEnabled = false;
    this.beatSyncApplied = false;
    this.beatMarkers = [];

    this.applyTemplate(this.selectedTemplateId, false);
    this.applyPublishTarget("instagram-reel");
    this.applyMotionPack("cinematic", false);
    this.applyAliveMotionPreset("cinematic-alive", false);

    if (this.slides.length) {
      const motions = this.getMotionSequenceForPack(this.selectedMotionPackId, this.activeTemplate);
      this.slides = this.slides.map((slide, index) => ({
        ...slide,
        duration: this.defaultSlideDuration,
        overlay: this.clamp(slide.overlay || this.activeTemplate.overlay, 0, 0.85),
        motion: motions[index % motions.length],
      }));
      this.applySmartTiming();
      this.repaintPreview();
      this.statusText = "Best creative defaults applied — cinematic motion, parallax depth, auto-captions, and polished export settings.";
    } else {
      this.onPreviewSettingsChange();
      this.statusText = "Best creative defaults are ready. Add photos or videos to start creating.";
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

  protected async onLogoPicked(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (!file) return;

    try {
      if (this.logoObjectUrl) {
        URL.revokeObjectURL(this.logoObjectUrl);
        this.logoObjectUrl = "";
      }

      const url = URL.createObjectURL(file);
      const image = await this.loadImage(url);

      this.logoObjectUrl = url;
      this.logoImage = image;
      this.logoFileName = file.name;
      this.logoEnabled = true;

      this.onPreviewSettingsChange();
    } catch {
      this.statusText = "Could not load the selected logo image.";
    } finally {
      input.value = "";
    }
  }

  protected removeLogo(): void {
    if (this.logoObjectUrl) {
      URL.revokeObjectURL(this.logoObjectUrl);
    }

    this.logoObjectUrl = "";
    this.logoImage = null;
    this.logoFileName = "";
    this.logoEnabled = false;
    this.onPreviewSettingsChange();
  }

  protected get activeEndScreenTemplate(): EndScreenTemplate {
    return this.endScreenTemplates.find((t) => t.id === this.endScreenTemplateId)
      ?? this.endScreenTemplates[0];
  }

  protected async onEndScreenAvatarPicked(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (!file) return;

    try {
      if (this.endScreenAvatarObjectUrl) {
        URL.revokeObjectURL(this.endScreenAvatarObjectUrl);
        this.endScreenAvatarObjectUrl = "";
      }
      const url = URL.createObjectURL(file);
      const image = await this.loadImage(url);
      this.endScreenAvatarObjectUrl = url;
      this.endScreenAvatarImage = image;
      this.endScreenAvatarFileName = file.name;
      this.onPreviewSettingsChange();
    } catch {
      this.statusText = "Could not load avatar image.";
    } finally {
      input.value = "";
    }
  }

  protected removeEndScreenAvatar(): void {
    if (this.endScreenAvatarObjectUrl) {
      URL.revokeObjectURL(this.endScreenAvatarObjectUrl);
    }
    this.endScreenAvatarObjectUrl = "";
    this.endScreenAvatarImage = null;
    this.endScreenAvatarFileName = "";
    this.onPreviewSettingsChange();
  }

  protected async onPhotosPicked(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []).filter(
      (f) => f.type.startsWith("image/") || f.type.startsWith("video/")
    );

    if (!files.length) return;

    const created: SlideAsset[] = [];
    const template = this.activeTemplate;
    const motionSequence = this.getMotionSequenceForPack(this.selectedMotionPackId, template);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const slide = await this.createMediaSlide(file);
        if (slide.mediaType !== "video") {
          slide.duration = template.slideDuration;
          slide.motion = motionSequence[(this.slides.length + i) % motionSequence.length];
        }
        slide.overlay = template.overlay;
        slide.caption = this.captionsEnabled ? template.captionExample : "";
        created.push(slide);
      } catch {
        // ignore invalid / unsupported file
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

  protected onPhotosDragOver(event: DragEvent): void {
    event.preventDefault();
    this.photoDragActive = true;
  }

  protected onPhotosDragLeave(): void {
    this.photoDragActive = false;
  }

  protected async onPhotosDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.photoDragActive = false;

    const files = Array.from(event.dataTransfer?.files ?? []).filter(
      (f) => f.type.startsWith("image/") || f.type.startsWith("video/")
    );
    if (!files.length) return;

    const created: SlideAsset[] = [];
    const template = this.activeTemplate;
    const motionSequence = this.getMotionSequenceForPack(this.selectedMotionPackId, template);

    for (let i = 0; i < files.length; i++) {
      try {
        const slide = await this.createMediaSlide(files[i]);
        if (slide.mediaType !== "video") {
          slide.duration = template.slideDuration;
          slide.motion = motionSequence[(this.slides.length + i) % motionSequence.length];
        }
        slide.overlay = template.overlay;
        slide.caption = this.captionsEnabled ? template.captionExample : "";
        created.push(slide);
      } catch {
        // ignore invalid / unsupported file
      }
    }

    this.slides = [...this.slides, ...created];
    this.statusText = `${this.slides.length} scene${this.slides.length > 1 ? "s" : ""} ready with ${template.label}.`;
    this.repaintPreview();
  }

  /** Dispatch to the correct factory based on MIME type. */
  private async createMediaSlide(file: File): Promise<SlideAsset> {
    if (file.type.startsWith("video/")) {
      return this.createVideoSlide(file);
    }
    return this.createSlide(file);
  }

  protected onAudioDragOver(event: DragEvent): void {
    event.preventDefault();
    this.audioDragActive = true;
  }

  protected onAudioDragLeave(): void {
    this.audioDragActive = false;
  }

  protected async onAudioDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.audioDragActive = false;

    const file = Array.from(event.dataTransfer?.files ?? []).find((f) =>
      f.type.startsWith("audio/")
    );
    if (!file) return;

    this.selectedAudioPresetId = "";
    const url = URL.createObjectURL(file);
    await this.loadAudioSource(url, file.name);
    this.onAudioSettingsChange();
  }

  protected removeAudio(): void {
    this.stopPreviewAudioGraph();
    this.releaseAudioUrlIfNeeded();
    this.audioUrl = "";
    this.audioFileName = "";
    this.audioDuration = 0;
    this.decodedAudioBuffer = null;
    this.decodedAudioLoopProfile = null;
    this.selectedAudioPresetId = "";
    this.statusText = "Background music removed.";
  }

  protected removeSlide(slide: SlideAsset): void {
    this.slides = this.slides.filter((item) => item.id !== slide.id);
    this.releaseSlideMedia(slide);

    if (this.previewCurrentTime > this.totalDuration) {
      this.previewCurrentTime = this.totalDuration;
    }

    this.statusText = "Scene removed.";
    this.repaintPreview();
  }

  protected duplicateSlide(slide: SlideAsset): void {
    const index = this.slides.indexOf(slide);
    if (index === -1) return;

    // Shallow-copy all fields, generate a fresh id.
    const copy: SlideAsset = { ...slide, id: this.uid() };
    const next = [...this.slides];
    next.splice(index + 1, 0, copy);
    this.slides = next;

    this.statusText = "Scene duplicated.";
    this.repaintPreview();
  }

  protected clearAllSlides(): void {
    for (const slide of this.slides) {
      this.releaseSlideMedia(slide);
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

    this.syncVideoSlides(this.previewCurrentTime);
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

  private async resolveExportFormat(plan: ExportPlan): Promise<{ actual: ExportFileFormat; fallbackNote: string }> {
    if (this.exportFileFormat === "webm") {
      return {
        actual: "webm",
        fallbackNote: "",
      };
    }

    if (await canEncodeVideo("avc", { width: plan.width, height: plan.height, bitrate: plan.bitrate })) {
      await ensureAacEncoder();
      return { actual: "mp4", fallbackNote: "" };
    }

    return {
      actual: "webm",
      fallbackNote: "This browser cannot make MP4, so the video was saved as WebM. Use Chrome, Edge or Safari for MP4.",
    };
  }

  private getDownloadExtension(format: ExportFileFormat): string {
    return format === "webm" ? ".webm" : ".mp4";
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
        ? 1280
        : 1920;

    const scale = Math.min(1, maxLongSide / Math.max(sourceLongSide, 1));

    return {
      width: this.toEven(this.canvasWidth * scale),
      height: this.toEven(this.canvasHeight * scale),
      fps:
        this.exportSpeedPreset === "fast"
          ? 24
          : Math.max(24, Math.min(this.fps, 30)),
      bitrate:
        this.exportSpeedPreset === "fast"
          ? 4_000_000
          : this.exportSpeedPreset === "balanced"
          ? 8_000_000
          : 12_000_000,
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
    const resolvedFormat = await this.resolveExportFormat(exportPlan);
    this.lastResolvedExportFormat = resolvedFormat.actual;
    this.lastExportFallbackNote = resolvedFormat.fallbackNote;
    this.exportStatusText = resolvedFormat.fallbackNote
      ? `Preparing ${exportPlan.modeLabel.toLowerCase()}… ${resolvedFormat.fallbackNote}`
      : `Preparing ${exportPlan.modeLabel.toLowerCase()}…`;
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

    const isMp4 = resolvedFormat.actual === "mp4";
    const format = isMp4 ? new Mp4OutputFormat({ fastStart: "in-memory" }) : new WebMOutputFormat();
    const target = new BufferTarget();
    let output: Output<Mp4OutputFormat | WebMOutputFormat, BufferTarget> | undefined;

    try {
      output = new Output({
        format,
        target,
      });

      const videoCodec =
        (await getFirstEncodableVideoCodec(isMp4 ? ["avc"] : format.getSupportedVideoCodecs(), {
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
          (await getFirstEncodableAudioCodec(isMp4 ? ["aac"] : format.getSupportedAudioCodecs())) ?? "opus";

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

          await this.seekExportVideoSlides(timestamp);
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

          await this.seekExportVideoSlides(timestamp);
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
      this.pendingExportFileName = `smartutilitiesai-creative-video-${Date.now()}${this.getDownloadExtension(resolvedFormat.actual)}`;
      this.exportModalState = "ready";
      this.exportProgress = 100;
      this.exportStatusText = resolvedFormat.fallbackNote
        ? `Your video is ready. ${exportPlan.width} × ${exportPlan.height} • ${exportPlan.fps} FPS • ${exportPlan.modeLabel}. ${resolvedFormat.fallbackNote}`
        : `Your video is ready. ${exportPlan.width} × ${exportPlan.height} • ${exportPlan.fps} FPS • ${exportPlan.modeLabel}.`;
      this.statusText = "Export completed successfully.";
    } catch (error) {
      console.error(error);
      this.exportModalState = "error";
      this.exportStatusText = `Export failed in this browser. Switch to Fast export, keep the video within ${this.browserVideoLimitLabel}, and try again. ${this.exportFormatHelper}`;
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
    this.decodedAudioLoopProfile = this.createAudioLoopProfile(decoded);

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
      loopProfile: this.decodedAudioLoopProfile,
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

    // Only reset canvas dimensions when they actually change.
    // Unconditional assignment clears the canvas buffer, flushes GPU rasterization
    // caches, and forces re-layout on EVERY frame — the primary cause of RAF freezes.
    if (canvas.width !== this.canvasWidth) canvas.width = this.canvasWidth;
    if (canvas.height !== this.canvasHeight) canvas.height = this.canvasHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    this.renderTimelineFrame(ctx, canvas, this.previewCurrentTime, this.previewChromeEnabled);
  }

  private tickPreview = (timestamp: number): void => {
    if (!this.previewPlaying) return;

    this.previewCurrentTime = (timestamp - this.previewStartedAt) / 1000;

    if (this.previewCurrentTime >= this.totalDuration) {
      this.previewCurrentTime = this.totalDuration;
      this.syncVideoSlides(this.previewCurrentTime);
      this.stopPreview(false);
      return;
    }

    this.syncVideoSlides(this.previewCurrentTime);
    this.repaintPreview();
    this.previewRaf = requestAnimationFrame(this.tickPreview);
  };

  /**
   * Keep video elements seeked to the correct clip position for the given
   * timeline time.  Only the currently-visible slide is seeked; others are
   * paused and left alone so they don't burn CPU decoding frames offscreen.
   *
   * We accept up to ~80 ms of drift before forcing a seek, which avoids
   * issuing redundant seeks on every single RAF frame during playback.
   */
  private syncVideoSlides(currentTime: number): void {
    const located = this.locateSlide(currentTime);

    // Pause all video slides first.
    for (const slide of this.slides) {
      if (slide.mediaType === "video" && slide.video && !slide.video.paused) {
        slide.video.pause();
      }
    }

    if (!located) return;
    const { slide, start } = located;
    if (slide.mediaType !== "video" || !slide.video) return;

    const video = slide.video;
    const clipStart = slide.trimStart ?? 0;
    const clipEnd   = slide.trimEnd   ?? (slide.videoDuration ?? video.duration ?? 0);
    const target    = this.clamp(clipStart + (currentTime - start), clipStart, clipEnd - 0.001);

    if (this.previewPlaying) {
      // During playback keep the video element playing so frames are decoded
      // ahead of time; only seek when we drift more than 80 ms.
      if (Math.abs(video.currentTime - target) > 0.08) {
        video.currentTime = target;
      }
      if (video.paused) {
        video.play().catch(() => undefined);
      }
    } else {
      // When paused / scrubbing, seek to the exact frame.
      if (Math.abs(video.currentTime - target) > 0.01) {
        video.currentTime = target;
      }
    }
  }

  private async createSlide(file: File): Promise<SlideAsset> {
  const url = URL.createObjectURL(file);
  const image = await this.loadImage(url);

  return {
    id: this.uid(),
    name: file.name,
    file,
    url,
    mediaType: "image",
    image,
    fitMode: "contain",
    duration: this.defaultSlideDuration,
    caption: "",
    motion: "none",
    overlay: 0.35,
  };
}

  private async createVideoSlide(file: File): Promise<SlideAsset> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  video.src = url;

  await this.waitForMediaReady(video);
  const clipDuration = Number.isFinite(video.duration) ? video.duration : 5;

  return {
    id: this.uid(),
    name: file.name,
    file,
    url,
    mediaType: "video",
    video,
    videoDuration: clipDuration,
    trimStart: 0,
    trimEnd: clipDuration,
    itemMuted: false,
    fitMode: "contain",
    duration: Math.min(
      clipDuration,
      this.defaultSlideDuration > 1 ? this.defaultSlideDuration : clipDuration
    ),
    caption: "",
    motion: "none",
    overlay: 0.25,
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
      this.drawAtmosphereEffectOverlay(ctx, cw, ch, timeSeconds, outroProgress);
      this.drawBrandOverlay(ctx, cw, ch);
      if (includeHud) {
        this.drawHud(ctx, cw, ch, timeSeconds);
      }
      return;
    }

    if (!this.slides.length) {
      this.drawOutroScene(ctx, cw, ch, 0, includeHud ? timeSeconds : null);
      this.drawAtmosphereEffectOverlay(ctx, cw, ch, timeSeconds, 0);
      this.drawBrandOverlay(ctx, cw, ch);
      if (includeHud) {
        this.drawHud(ctx, cw, ch, timeSeconds);
      }
      return;
    }

    const located = this.locateSlide(timeSeconds);
    if (!located) {
      this.drawEmptyState(ctx, cw, ch);
      return;
    }

    const { start, end, slide } = located;
    const effectiveDuration = Math.max(this.getEffectiveSlideDuration(slide.duration), 0.001);
    const localProgress = this.clamp(
      (timeSeconds - start) / effectiveDuration,
      0,
      1
    );

    const transitionDuration = this.getEffectiveTransitionDuration();
    const hasNext = end < slidesDuration - 0.0005;
    const timeLeft = end - timeSeconds;
    const rawBlend =
      hasNext && timeLeft < transitionDuration
        ? this.clamp(1 - timeLeft / transitionDuration, 0, 1)
        : 0;
    const blend = this.easeInOutCubic(rawBlend);
    const beatPulse = this.getBeatPulse(timeSeconds);

    if (blend > 0 && hasNext) {
      const nextLocated = this.locateSlide(Math.min(end + 0.001, Math.max(slidesDuration - 0.0005, 0)));
      const nextSlide = nextLocated?.slide ?? slide;
      const nextDuration = Math.max(this.getEffectiveSlideDuration(nextSlide.duration), 0.001);
      const nextProgress = nextLocated
        ? this.clamp((timeSeconds + (transitionDuration - timeLeft) - nextLocated.start) / nextDuration, 0, 1)
        : blend;

      if (this.transition === "cross-zoom") {
        this.drawSlide(ctx, cw, ch, slide, localProgress, 1 - blend * 0.18, blend * 0.035, timeSeconds, beatPulse);
        this.drawSlide(ctx, cw, ch, nextSlide, nextProgress, blend, 0.09 - blend * 0.02, timeSeconds, beatPulse);
        this.drawMotionBlurTransitionOverlay(ctx, cw, ch, blend, timeSeconds);
      } else {
        this.drawSlide(ctx, cw, ch, slide, localProgress, 1 - blend, 0, timeSeconds, beatPulse);
        this.drawSlide(ctx, cw, ch, nextSlide, nextProgress, blend, 0, timeSeconds, beatPulse);
      }
    } else {
      this.drawSlide(ctx, cw, ch, slide, localProgress, 1, 0, timeSeconds, beatPulse);
    }

    this.drawAtmosphereEffectOverlay(ctx, cw, ch, timeSeconds, localProgress);
    this.drawCreatorOverlay(ctx, cw, ch, timeSeconds);

    if (this.captionsEnabled && slide.caption?.trim()) {
      this.drawCaption(ctx, cw, ch, slide.caption.trim(), localProgress, timeSeconds, beatPulse);
    }

    this.drawBrandOverlay(ctx, cw, ch);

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

  private drawCreatorOverlay(
    ctx: CanvasRenderingContext2D,
    cw: number,
    ch: number,
    timeSeconds: number
  ): void {
    if (!this.creatorOverlayEnabled) return;

    const start = this.creatorOverlayStartTime;
    const end = start + this.creatorOverlayDuration;
    if (timeSeconds < start || timeSeconds > end) return;

    const fadeWindow = 0.4;
    const fadeIn = this.clamp((timeSeconds - start) / fadeWindow, 0, 1);
    const fadeOut = this.clamp((end - timeSeconds) / fadeWindow, 0, 1);
    const alpha = Math.min(fadeIn, fadeOut);
    if (alpha <= 0) return;

    ctx.save();
    ctx.globalAlpha = alpha;

    const style = this.creatorOverlayStyle;
    const pos = this.creatorOverlayPosition;
    const boxW = Math.min(cw * 0.72, 480);
    const boxH = 68;
    const boxR = 16;
    const margin = Math.floor(cw * 0.055);

    let bx = (cw - boxW) / 2;
    let by = ch - boxH - margin;

    if (pos === "top") {
      by = margin;
    } else if (pos === "bottom-left") {
      bx = margin;
      by = ch - boxH - margin;
    } else if (pos === "bottom-right") {
      bx = cw - boxW - margin;
      by = ch - boxH - margin;
    }

    // pill background
    this.fillRoundRect(ctx, bx, by, boxW, boxH, boxR, "rgba(8,10,24,0.72)");
    this.strokeRoundRect(ctx, bx, by, boxW, boxH, boxR, "rgba(255,255,255,0.14)");

    // icon + label
    let icon = "🔔";
    let lines: string[] = [];

    if (style === "subscribe") {
      icon = "🔔";
      lines = ["Subscribe & hit the bell"];
    } else if (style === "like-subscribe") {
      icon = "👍";
      lines = ["Like & Subscribe for more"];
    } else if (style === "follow") {
      icon = "❤️";
      lines = ["Follow for daily videos"];
    } else if (style === "like-share") {
      icon = "🔁";
      lines = ["Like & Share this video"];
    } else if (style === "comment") {
      icon = "💬";
      lines = ["Comment below — let me know!"];
    }

    const fs = Math.max(16, Math.floor(cw * 0.017));
    const iconSize = Math.max(24, Math.floor(cw * 0.03));
    const iconX = bx + 18;
    const centerY = by + boxH / 2;

    ctx.font = `${iconSize}px serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255,255,255,0.96)";
    ctx.fillText(icon, iconX, centerY);

    ctx.font = `700 ${fs}px Inter, Arial, sans-serif`;
    ctx.fillStyle = "rgba(255,255,255,0.96)";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(lines[0] ?? "", iconX + iconSize + 12, centerY);

    ctx.restore();
  }

  private drawOutroScene(
    ctx: CanvasRenderingContext2D,
    cw: number,
    ch: number,
    progress: number,
    hudTimeSeconds: number | null = null
  ): void {
    // Professional end screen — delegates entirely when enabled
    if (this.endScreenEnabled) {
      this.drawEndScreen(ctx, cw, ch, progress, hudTimeSeconds);
      if (this.showMusicTitle && this.musicTitleText.trim()) {
        this.drawMusicTitle(ctx, cw, ch);
      }
      return;
    }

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

    // ── Big end-screen action icons (Subscribe / Follow / Like…) ──
    if (this.outroActionIconsEnabled) {
      const actionItems = this.selectedOutroActionIconOptions;
      if (actionItems.length > 0) {
        // Time source: real time for preview (alive animation), progress-proxy for export
        const animT = hudTimeSeconds !== null ? hudTimeSeconds : progress * 4;

        // Size: generous — fills a good chunk of the screen
        const maxByWidth  = Math.floor(cw / (actionItems.length + 0.6));
        const maxByHeight = Math.floor(ch * 0.22);
        const iconSize    = Math.min(maxByWidth, maxByHeight, 280);
        const r           = iconSize / 2;

        const iconGap        = Math.max(28, Math.floor(iconSize * 0.28));
        const labelGap       = Math.max(14, Math.floor(iconSize * 0.11));
        const labelFontSize  = Math.max(18, Math.floor(iconSize * 0.22));
        const sublabelFontSize = Math.max(13, Math.floor(iconSize * 0.15));
        const cardH = iconSize + labelGap + labelFontSize + 8 + sublabelFontSize + 8;
        const totalW = actionItems.length * iconSize + Math.max(0, actionItems.length - 1) * iconGap;

        let rowStartX = (cw - totalW) / 2;
        const safeBottom = Math.floor(ch * 0.07);
        const rowY = textMode
          ? Math.min(cursorY + 22, ch - cardH - safeBottom)
          : Math.floor((ch - cardH) / 2);

        // Pop-in bounce: fast spring on entry
        const t = this.clamp(progress * 2.8, 0, 1);
        const bounce =
          t < 0.65
            ? t / 0.65
            : 1 + 0.14 * Math.sin(((t - 0.65) / 0.35) * Math.PI);

        for (let i = 0; i < actionItems.length; i++) {
          const item = actionItems[i];
          const cx   = rowStartX + r;
          const cy   = rowY + r;

          // Per-icon animation phase (staggered so icons pulse at different times)
          const phase   = animT * 2.0 + i * 1.4;
          // Breathing: gentle scale oscillation
          const breathe = 1 + 0.05 * Math.sin(phase);
          // Ring expansion: two rings on alternating phase
          const ring1T  = (Math.sin(phase * 0.85)            * 0.5 + 0.5);
          const ring2T  = (Math.sin(phase * 0.85 + Math.PI)  * 0.5 + 0.5);

          ctx.save();
          // Apply pop-in + breathing together
          ctx.translate(cx, cy);
          ctx.scale(bounce * breathe, bounce * breathe);
          ctx.translate(-cx, -cy);

          // ── Expanding glow ring 1 ──
          const ring1R = r * (1.28 + 0.42 * ring1T);
          const rg1 = ctx.createRadialGradient(cx, cy, r * 0.9, cx, cy, ring1R);
          rg1.addColorStop(0, this.withAlpha(item.color, 0.38 * (1 - ring1T)));
          rg1.addColorStop(1, this.withAlpha(item.color, 0));
          ctx.fillStyle = rg1;
          ctx.beginPath(); ctx.arc(cx, cy, ring1R, 0, Math.PI * 2); ctx.fill();

          // ── Expanding glow ring 2 (offset phase) ──
          const ring2R = r * (1.52 + 0.48 * ring2T);
          const rg2 = ctx.createRadialGradient(cx, cy, r, cx, cy, ring2R);
          rg2.addColorStop(0, this.withAlpha(item.color, 0.22 * (1 - ring2T)));
          rg2.addColorStop(1, this.withAlpha(item.color, 0));
          ctx.fillStyle = rg2;
          ctx.beginPath(); ctx.arc(cx, cy, ring2R, 0, Math.PI * 2); ctx.fill();

          // ── Deep glow base ──
          const glowR = r * 1.12;
          const gg = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, glowR);
          gg.addColorStop(0, this.withAlpha(item.color, 0.72));
          gg.addColorStop(0.55, this.withAlpha(item.color, 0.28));
          gg.addColorStop(1, this.withAlpha(item.color, 0));
          ctx.fillStyle = gg;
          ctx.beginPath(); ctx.arc(cx, cy, glowR, 0, Math.PI * 2); ctx.fill();

          // ── Circle fill ──
          const cf = ctx.createRadialGradient(
            cx - r * 0.22, cy - r * 0.22, 0,
            cx, cy, r
          );
          cf.addColorStop(0,   this.withAlpha(item.color, 1));
          cf.addColorStop(0.7, this.withAlpha(item.color, 0.90));
          cf.addColorStop(1,   "rgba(0,0,0,0.25)");
          ctx.fillStyle = cf;
          ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();

          // ── White border ring ──
          ctx.strokeStyle = "rgba(255,255,255,0.48)";
          ctx.lineWidth = Math.max(3, r * 0.048);
          ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();

          // ── Top-left sheen arc ──
          ctx.strokeStyle = "rgba(255,255,255,0.22)";
          ctx.lineWidth = Math.max(2, r * 0.03);
          ctx.beginPath();
          ctx.arc(cx, cy, r * 0.74, -Math.PI * 0.8, -Math.PI * 0.08);
          ctx.stroke();

          // ── Icon symbol (canvas paths, no emoji) ──
          this.drawOutroActionSymbol(ctx, item.id, cx, cy, r);

          ctx.restore();

          // ── Labels (outside animated transform — stable position) ──
          const labelY = rowY + iconSize + labelGap;
          ctx.font = `800 ${labelFontSize}px Inter, Arial, sans-serif`;
          ctx.fillStyle = "rgba(255,255,255,0.97)";
          ctx.textAlign = "center";
          ctx.textBaseline = "top";
          ctx.fillText(item.label, cx, labelY);

          ctx.font = `500 ${sublabelFontSize}px Inter, Arial, sans-serif`;
          ctx.fillStyle = "rgba(203,213,225,0.72)";
          ctx.fillText(item.sublabel, cx, labelY + labelFontSize + 5);

          rowStartX += iconSize + iconGap;
        }
      }
    }

    if (this.showMusicTitle && this.musicTitleText.trim()) {
      this.drawMusicTitle(ctx, cw, ch);
    }

    ctx.restore();
  }

  // ═══════════════════════════════════════════════════════
  //  PROFESSIONAL END SCREEN — dispatch + 4 templates
  // ═══════════════════════════════════════════════════════

  private drawEndScreen(
    ctx: CanvasRenderingContext2D,
    cw: number,
    ch: number,
    progress: number,
    hudTimeSeconds: number | null
  ): void {
    const id = this.endScreenTemplateId;
    if      (id === "youtube-classic")   this.drawEndScreenYoutubeClassic(ctx, cw, ch, progress, hudTimeSeconds);
    else if (id === "minimal-dark")      this.drawEndScreenMinimalDark(ctx, cw, ch, progress);
    else if (id === "split-bold")        this.drawEndScreenSplitBold(ctx, cw, ch, progress, hudTimeSeconds);
    else if (id === "creator-spotlight") this.drawEndScreenCreatorSpotlight(ctx, cw, ch, progress, hudTimeSeconds);
  }

  /** Shared helpers for end screen drawing */

  /**
   * Draw the circular avatar. Respects endScreenAvatarNone flag.
   * Priority: uploaded avatar → logo image → initial-letter placeholder
   */
  private esDrawAvatar(
    ctx: CanvasRenderingContext2D,
    cx: number, cy: number, r: number,
    initial: string
  ): void {
    // "None" chosen — draw nothing
    if (this.endScreenAvatarNone) return;

    ctx.save();
    // Clip to circle
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    const useImg = this.endScreenAvatarImage ?? this.logoImage;
    if (useImg && useImg.naturalWidth > 0 && useImg.naturalHeight > 0) {
      // 9-argument drawImage: center-crop source → exact circle fill (no squish, no letterbox)
      const iw = useImg.naturalWidth, ih = useImg.naturalHeight;
      let sx = 0, sy = 0, sw = iw, sh = ih;
      if (iw > ih) {
        sw = ih;
        sx = (iw - sw) / 2;
      } else if (ih > iw) {
        sh = iw;
        sy = (ih - sh) / 2;
      }
      // draw the square center-crop onto the exact r*2 × r*2 destination
      ctx.drawImage(useImg, sx, sy, sw, sh, cx - r, cy - r, r * 2, r * 2);
    } else {
      // Placeholder: dark bg + bold initial letter
      ctx.fillStyle = "rgba(18,22,40,0.92)";
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      const grd = ctx.createLinearGradient(cx - r * 0.5, cy - r * 0.5, cx + r * 0.5, cy + r * 0.5);
      grd.addColorStop(0, "rgba(139,92,246,0.72)");
      grd.addColorStop(1, "rgba(236,72,153,0.72)");
      ctx.fillStyle = grd;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      ctx.fillStyle = "#ffffff";
      ctx.font = `800 ${Math.floor(r * 0.72)}px Inter, Arial, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText((initial || "C").toUpperCase()[0], cx, cy + 2);
    }
    ctx.restore();

    // White border ring
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.72)";
    ctx.lineWidth = Math.max(2, r * 0.06);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Draw a proper bell icon using bezier paths.
   * s = overall scale (half-width of the bell body at its widest).
   * Center of the full symbol is (cx, cy).
   */
  private esDrawBell(
    ctx: CanvasRenderingContext2D,
    cx: number, cy: number,
    s: number,
    color: string
  ): void {
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // --- mount hook at very top (tiny arc) ---
    const hookR = s * 0.16;
    const hookY = cy - s * 1.08;
    ctx.lineWidth = s * 0.18;
    ctx.beginPath();
    ctx.arc(cx, hookY, hookR, Math.PI, 0);
    ctx.stroke();

    // --- bell body as a single closed bezier path ---
    // The bell shape:
    //   starts at the bottom-left rim, curves up the sides,
    //   narrows at the neck (just below the hook), crosses the top dome,
    //   then mirrors back down to the bottom-right rim,
    //   finishes with a flat bottom bar.
    const topY   = cy - s * 0.92;   // dome top
    const neckY  = cy - s * 0.62;   // narrow neck
    const shoulderY = cy - s * 0.18; // widest flare
    const rimY   = cy + s * 0.46;   // bottom rim line
    const halfW  = s * 1.00;        // half-width at widest

    ctx.beginPath();
    // bottom-left rim
    ctx.moveTo(cx - halfW, rimY);
    // left side: curve up through shoulder → neck → top dome
    ctx.bezierCurveTo(
      cx - halfW,       shoulderY,       // ctrl1: stay wide through shoulder
      cx - s * 0.42,    neckY,           // ctrl2: narrow at neck
      cx,               topY             // end: dome top
    );
    // right side: mirror
    ctx.bezierCurveTo(
      cx + s * 0.42,    neckY,
      cx + halfW,       shoulderY,
      cx + halfW,       rimY
    );
    // flat bottom rim bar
    ctx.closePath();
    ctx.fill();

    // --- flat rim accent line (slightly darker) ---
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = "rgba(0,0,0,0.5)";
    ctx.lineWidth = s * 0.10;
    ctx.beginPath();
    ctx.moveTo(cx - halfW - s * 0.06, rimY);
    ctx.lineTo(cx + halfW + s * 0.06, rimY);
    ctx.stroke();
    ctx.restore();

    // --- clapper ball ---
    ctx.beginPath();
    ctx.arc(cx, rimY + s * 0.30, s * 0.20, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private esDrawSubscribeBtn(
    ctx: CanvasRenderingContext2D,
    cx: number, cy: number, w: number, h: number,
    label: string, animT: number
  ): void {
    const fs      = Math.max(13, Math.floor(h * 0.42));
    const bellS   = h * 0.22;
    const padL    = h * 0.62;           // left padding before bell
    const bellGap = bellS * 1.36;       // gap from bell center to text
    const padR    = h * 0.50;           // right padding after text

    // Measure label and compute minimum button width so text never clips
    ctx.save();
    ctx.font = `800 ${fs}px Inter, Arial, sans-serif`;
    const textW = ctx.measureText(label || "Subscribe").width;
    ctx.restore();

    const minW = padL + bellGap + textW + padR;
    const btnW = Math.max(w, minW);     // never shrink below caller's hint

    // Pulse glow
    const pulse = 0.72 + 0.28 * Math.abs(Math.sin(animT * 1.8));
    ctx.save();
    ctx.globalAlpha = pulse * 0.5;
    const glow = ctx.createRadialGradient(cx, cy, h * 0.2, cx, cy, btnW * 0.72);
    glow.addColorStop(0, "#ef4444");
    glow.addColorStop(1, "rgba(239,68,68,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(cx - btnW, cy - h, btnW * 2, h * 2);
    ctx.restore();

    // Red pill button
    const bx = cx - btnW / 2, by = cy - h / 2;
    const fill = ctx.createLinearGradient(bx, by, bx + btnW, by + h);
    fill.addColorStop(0, "#ef4444");
    fill.addColorStop(1, "#dc2626");
    this.fillRoundRect(ctx, bx, by, btnW, h, 999, fill);

    // Top sheen
    const sheen = ctx.createLinearGradient(bx, by, bx, by + h * 0.5);
    sheen.addColorStop(0, "rgba(255,255,255,0.22)");
    sheen.addColorStop(1, "rgba(255,255,255,0)");
    this.fillRoundRect(ctx, bx + 2, by + 2, btnW - 4, h * 0.45, 999, sheen);

    // Bell (left-aligned inside pill)
    const bellX = bx + padL;
    const bellY = cy - bellS * 0.12;
    this.esDrawBell(ctx, bellX, bellY, bellS, "#ffffff");

    // Label text
    ctx.save();
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 ${fs}px Inter, Arial, sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(label || "Subscribe", bellX + bellGap, cy + 1);
    ctx.restore();
  }

  private esDrawUpNextCard(
    ctx: CanvasRenderingContext2D,
    x: number, y: number, w: number, h: number,
    label: string, progress: number
  ): void {
    const alpha = this.clamp(progress * 1.8, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;

    // Card background
    this.fillRoundRect(ctx, x, y, w, h, 18, "rgba(20,24,40,0.88)");
    this.strokeRoundRect(ctx, x, y, w, h, 18, "rgba(255,255,255,0.18)");

    // Top sheen
    const sheen = ctx.createLinearGradient(x, y, x, y + h * 0.45);
    sheen.addColorStop(0, "rgba(255,255,255,0.09)");
    sheen.addColorStop(1, "rgba(255,255,255,0)");
    this.fillRoundRect(ctx, x + 1, y + 1, w - 2, h * 0.44, 16, sheen);

    // Thumbnail placeholder (inner rect)
    const pad = w * 0.08;
    const thumbH = h * 0.50;
    this.fillRoundRect(ctx, x + pad, y + pad, w - pad * 2, thumbH, 10, "rgba(255,255,255,0.08)");
    this.strokeRoundRect(ctx, x + pad, y + pad, w - pad * 2, thumbH, 10, "rgba(255,255,255,0.12)");

    // Play icon inside thumbnail
    const pcx = x + w / 2, pcy = y + pad + thumbH / 2;
    const pr = thumbH * 0.22;
    ctx.fillStyle = "rgba(255,255,255,0.82)";
    ctx.beginPath();
    ctx.arc(pcx, pcy, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(20,24,40,0.9)";
    const pa = pr * 0.44;
    ctx.beginPath();
    ctx.moveTo(pcx - pa * 0.5, pcy - pa);
    ctx.lineTo(pcx + pa, pcy);
    ctx.lineTo(pcx - pa * 0.5, pcy + pa);
    ctx.closePath();
    ctx.fill();

    // "UP NEXT" label
    const titleY = y + pad + thumbH + pad * 0.9;
    const fs1 = Math.max(11, Math.floor(w * 0.09));
    const fs2 = Math.max(13, Math.floor(w * 0.11));
    ctx.fillStyle = "rgba(148,163,184,0.82)";
    ctx.font = `700 ${fs1}px Inter, Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText("UP NEXT", x + w / 2, titleY);

    ctx.fillStyle = "rgba(255,255,255,0.94)";
    ctx.font = `800 ${fs2}px Inter, Arial, sans-serif`;
    ctx.fillText(label || "Watch Next", x + w / 2, titleY + fs1 + 5);

    ctx.restore();
  }

  // ── Template 1: YouTube Classic ──────────────────────────────
  private drawEndScreenYoutubeClassic(
    ctx: CanvasRenderingContext2D,
    cw: number, ch: number, progress: number,
    hudTimeSeconds: number | null
  ): void {
    const animT = hudTimeSeconds ?? progress * 4;
    const fadeIn = this.clamp(progress * 2.5, 0, 1);

    // Background
    const bg = ctx.createLinearGradient(0, 0, cw, ch);
    bg.addColorStop(0, "#070e1e");
    bg.addColorStop(0.5, "#0c1528");
    bg.addColorStop(1, "#130d20");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);

    // Ambient light accents
    const aA = ctx.createRadialGradient(cw * 0.15, ch * 0.5, 0, cw * 0.15, ch * 0.5, cw * 0.55);
    aA.addColorStop(0, "rgba(139,92,246,0.20)");
    aA.addColorStop(1, "rgba(139,92,246,0)");
    ctx.fillStyle = aA; ctx.fillRect(0, 0, cw, ch);

    const aB = ctx.createRadialGradient(cw * 0.85, ch * 0.3, 0, cw * 0.85, ch * 0.3, cw * 0.45);
    aB.addColorStop(0, "rgba(236,72,153,0.18)");
    aB.addColorStop(1, "rgba(236,72,153,0)");
    ctx.fillStyle = aB; ctx.fillRect(0, 0, cw, ch);

    const isPortrait = ch > cw;
    ctx.save();
    ctx.globalAlpha = fadeIn;

    if (isPortrait) {
      // ── Portrait (9:16) stacked layout ──
      const margin = cw * 0.06;
      const avatarR = Math.min(cw * 0.18, 110);
      const avatarCx = cw / 2;
      const avatarCy = ch * 0.18;

      this.esDrawAvatar(ctx, avatarCx, avatarCy, avatarR,
        (this.endScreenChannelName || "C")[0]);

      // Channel name
      const nameFontSize = Math.max(20, Math.floor(cw * 0.052));
      ctx.fillStyle = "rgba(255,255,255,0.97)";
      ctx.font = `800 ${nameFontSize}px Inter, Arial, sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      ctx.fillText(this.endScreenChannelName || "Your Channel",
        avatarCx, avatarCy + avatarR + 14);

      const subtitleFontSize = Math.max(13, Math.floor(cw * 0.034));
      ctx.fillStyle = "rgba(203,213,225,0.72)";
      ctx.font = `500 ${subtitleFontSize}px Inter, Arial, sans-serif`;
      ctx.fillText(this.endScreenSubtitle, avatarCx,
        avatarCy + avatarR + 14 + nameFontSize + 6);

      // Thanks text
      const thanksFontSize = Math.max(28, Math.floor(cw * 0.075));
      ctx.fillStyle = "rgba(255,255,255,0.97)";
      ctx.font = `800 ${thanksFontSize}px Inter, Arial, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("THANKS FOR", cw / 2, ch * 0.45);
      ctx.fillText("WATCHING!", cw / 2, ch * 0.45 + thanksFontSize + 6);

      // Subscribe button
      const btnW = Math.min(cw * 0.72, 340);
      const btnH = Math.max(44, Math.floor(ch * 0.065));
      this.esDrawSubscribeBtn(ctx, cw / 2, ch * 0.65, btnW, btnH,
        this.endScreenSubscribeText, animT);

      // Up Next card
      const cardW = Math.min(cw * 0.72, 300);
      const cardH = cardW * 0.62;
      this.esDrawUpNextCard(ctx, (cw - cardW) / 2, ch * 0.74,
        cardW, cardH, this.endScreenUpNextTitle, progress);

    } else {
      // ── Landscape / Square 3-column layout ──
      const margin = cw * 0.04;
      const colGap = cw * 0.025;
      const leftW = cw * 0.26;
      const rightW = cw * 0.26;
      const centerW = cw - leftW - rightW - margin * 2 - colGap * 2;
      const leftX = margin;
      const centerX = leftX + leftW + colGap;
      const rightX = centerX + centerW + colGap;

      // --- Left: avatar + name + subscribe ---
      const avatarR = Math.min(leftW * 0.38, 80);
      const avatarCx = leftX + leftW / 2;
      const avatarCy = ch * 0.36;

      this.esDrawAvatar(ctx, avatarCx, avatarCy, avatarR,
        (this.endScreenChannelName || "C")[0]);

      const nameFontSize = Math.max(14, Math.floor(leftW * 0.12));
      ctx.fillStyle = "rgba(255,255,255,0.97)";
      ctx.font = `800 ${nameFontSize}px Inter, Arial, sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      const nameLines = this.wrapText(ctx,
        this.endScreenChannelName || "Your Channel", leftW - 8, 2, nameFontSize);
      let nameY = avatarCy + avatarR + 12;
      for (const line of nameLines) {
        ctx.fillText(line, avatarCx, nameY);
        nameY += nameFontSize + 4;
      }

      const subFs = Math.max(11, Math.floor(leftW * 0.09));
      ctx.fillStyle = "rgba(203,213,225,0.66)";
      ctx.font = `500 ${subFs}px Inter, Arial, sans-serif`;
      ctx.fillText(this.endScreenSubtitle, avatarCx, nameY + 2);

      const btnW = Math.min(leftW * 0.88, 200);
      const btnH = Math.max(36, Math.floor(ch * 0.07));
      this.esDrawSubscribeBtn(ctx, avatarCx, ch * 0.72, btnW, btnH,
        this.endScreenSubscribeText, animT);

      // --- Center: thanks text ---
      const thanksFontSize = Math.max(28, Math.floor(centerW * 0.115));
      const thanksY = ch * 0.35;
      ctx.fillStyle = "rgba(255,255,255,0.97)";
      ctx.font = `800 ${thanksFontSize}px Inter, Arial, sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";

      // Slide-up entrance
      const slideUp = (1 - this.clamp(progress * 1.6, 0, 1)) * 24;
      ctx.fillText("THANKS FOR", centerX + centerW / 2, thanksY + slideUp);
      ctx.fillText("WATCHING!", centerX + centerW / 2,
        thanksY + thanksFontSize + 8 + slideUp);

      const subTagFs = Math.max(14, Math.floor(centerW * 0.055));
      ctx.fillStyle = "rgba(226,232,240,0.78)";
      ctx.font = `600 ${subTagFs}px Inter, Arial, sans-serif`;
      ctx.fillText(this.endScreenSubtitle,
        centerX + centerW / 2,
        thanksY + thanksFontSize * 2 + 28 + slideUp);

      // Divider accent line
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 10]);
      ctx.beginPath();
      ctx.moveTo(centerX, ch * 0.22);
      ctx.lineTo(centerX, ch * 0.82);
      ctx.stroke();
      ctx.moveTo(centerX + centerW, ch * 0.22);
      ctx.lineTo(centerX + centerW, ch * 0.82);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // --- Right: Up Next card ---
      const cardX = rightX;
      const cardW = Math.min(rightW * 0.94, 220);
      const cardH = cardW * 0.70;
      const cardY = ch * 0.28;
      this.esDrawUpNextCard(ctx, cardX, cardY, cardW, cardH,
        this.endScreenUpNextTitle, progress);
    }

    ctx.restore();
  }

  // ── Template 2: Minimal Dark ─────────────────────────────────
  private drawEndScreenMinimalDark(
    ctx: CanvasRenderingContext2D,
    cw: number, ch: number, progress: number
  ): void {
    const fadeIn = this.clamp(progress * 2.2, 0, 1);

    // Pure dark gradient
    const bg = ctx.createLinearGradient(0, 0, 0, ch);
    bg.addColorStop(0, "#050913");
    bg.addColorStop(1, "#0f0a1e");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, cw, ch);

    // Thin top accent bar
    const accentBar = ctx.createLinearGradient(0, 0, cw, 0);
    accentBar.addColorStop(0, "rgba(139,92,246,0)");
    accentBar.addColorStop(0.5, "rgba(139,92,246,0.72)");
    accentBar.addColorStop(1, "rgba(236,72,153,0.72)");
    ctx.fillStyle = accentBar;
    ctx.fillRect(0, 0, cw, Math.max(3, Math.floor(ch * 0.004)));

    ctx.save();
    ctx.globalAlpha = fadeIn;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const midX = cw / 2;

    // Channel name — large headline
    const headFontSize = Math.max(24, Math.floor(cw * 0.055));
    const headY = ch * 0.30;
    ctx.fillStyle = "rgba(255,255,255,0.96)";
    ctx.font = `800 ${headFontSize}px Inter, Arial, sans-serif`;
    ctx.fillText(this.endScreenChannelName || "Your Channel", midX, headY);

    // Subtitle
    const subFs = Math.max(14, Math.floor(cw * 0.025));
    ctx.fillStyle = "rgba(148,163,184,0.82)";
    ctx.font = `500 ${subFs}px Inter, Arial, sans-serif`;
    ctx.fillText(this.endScreenSubtitle, midX, headY + headFontSize + 14);

    // Gradient divider
    const divY = headY + headFontSize + 44;
    const div = ctx.createLinearGradient(cw * 0.15, 0, cw * 0.85, 0);
    div.addColorStop(0, "rgba(255,255,255,0)");
    div.addColorStop(0.5, "rgba(255,255,255,0.28)");
    div.addColorStop(1, "rgba(255,255,255,0)");
    ctx.strokeStyle = div;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(cw * 0.15, divY); ctx.lineTo(cw * 0.85, divY); ctx.stroke();

    // Thanks line
    const thanksFontSize = Math.max(22, Math.floor(cw * 0.044));
    ctx.fillStyle = "rgba(226,232,240,0.90)";
    ctx.font = `700 ${thanksFontSize}px Inter, Arial, sans-serif`;
    ctx.fillText("Thanks for watching!", midX, ch * 0.52);

    // Subscribe button
    const btnW = Math.min(cw * 0.52, 300);
    const btnH = Math.max(48, Math.floor(ch * 0.08));
    const animT = progress * 4;
    this.esDrawSubscribeBtn(ctx, midX, ch * 0.67, btnW, btnH,
      this.endScreenSubscribeText, animT);

    // Bottom tagline
    const tagFs = Math.max(12, Math.floor(cw * 0.02));
    ctx.fillStyle = "rgba(100,116,139,0.7)";
    ctx.font = `500 ${tagFs}px Inter, Arial, sans-serif`;
    ctx.fillText(this.endScreenUpNextTitle, midX, ch * 0.82);

    ctx.restore();
  }

  // ── Template 3: Split Bold ───────────────────────────────────
  private drawEndScreenSplitBold(
    ctx: CanvasRenderingContext2D,
    cw: number, ch: number, progress: number,
    hudTimeSeconds: number | null
  ): void {
    const animT = hudTimeSeconds ?? progress * 4;
    const fadeIn = this.clamp(progress * 2.0, 0, 1);
    const isPortrait = ch > cw;

    // Full background
    const bg = ctx.createLinearGradient(0, 0, cw, ch);
    bg.addColorStop(0, "#06091a");
    bg.addColorStop(1, "#12082a");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, cw, ch);

    ctx.save();
    ctx.globalAlpha = fadeIn;

    if (isPortrait) {
      // Stacked split: top brand half, bottom CTA
      const splitY = ch * 0.50;

      // Top panel gradient
      const topGrd = ctx.createLinearGradient(0, 0, cw, splitY);
      topGrd.addColorStop(0, "rgba(99,102,241,0.34)");
      topGrd.addColorStop(1, "rgba(139,92,246,0.14)");
      ctx.fillStyle = topGrd; ctx.fillRect(0, 0, cw, splitY);

      // Channel name large
      const cNameFs = Math.max(26, Math.floor(cw * 0.068));
      ctx.fillStyle = "#ffffff";
      ctx.font = `800 ${cNameFs}px Inter, Arial, sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(this.endScreenChannelName || "Your Channel", cw / 2, splitY * 0.38);
      const subFs = Math.max(14, Math.floor(cw * 0.034));
      ctx.fillStyle = "rgba(203,213,225,0.80)";
      ctx.font = `500 ${subFs}px Inter, Arial, sans-serif`;
      ctx.fillText(this.endScreenSubtitle, cw / 2, splitY * 0.38 + cNameFs + 10);

      // Split divider
      const divGrd = ctx.createLinearGradient(0, 0, cw, 0);
      divGrd.addColorStop(0, "rgba(139,92,246,0.6)");
      divGrd.addColorStop(1, "rgba(236,72,153,0.6)");
      ctx.strokeStyle = divGrd; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, splitY); ctx.lineTo(cw, splitY); ctx.stroke();

      // Bottom: thanks + subscribe
      const thanksFs = Math.max(24, Math.floor(cw * 0.060));
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.font = `800 ${thanksFs}px Inter, Arial, sans-serif`;
      ctx.fillText("THANKS FOR WATCHING!", cw / 2, splitY + (ch - splitY) * 0.28);

      const btnW = Math.min(cw * 0.68, 300);
      const btnH = Math.max(44, Math.floor(ch * 0.063));
      this.esDrawSubscribeBtn(ctx, cw / 2, splitY + (ch - splitY) * 0.60,
        btnW, btnH, this.endScreenSubscribeText, animT);
    } else {
      // Side-by-side
      const splitX = cw * 0.48;

      // Left gradient panel
      const leftGrd = ctx.createLinearGradient(0, 0, splitX, ch);
      leftGrd.addColorStop(0, "rgba(99,102,241,0.32)");
      leftGrd.addColorStop(1, "rgba(139,92,246,0.12)");
      ctx.fillStyle = leftGrd; ctx.fillRect(0, 0, splitX, ch);

      // Left: channel brand
      const cNameFs = Math.max(22, Math.floor(splitX * 0.10));
      ctx.fillStyle = "#ffffff";
      ctx.font = `800 ${cNameFs}px Inter, Arial, sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const nameLines = this.wrapText(ctx,
        this.endScreenChannelName || "Your Channel", splitX - 40, 2, cNameFs);
      let nameY = ch * 0.34;
      for (const line of nameLines) {
        ctx.fillText(line, splitX / 2, nameY); nameY += cNameFs + 8;
      }
      const subFs = Math.max(12, Math.floor(splitX * 0.065));
      ctx.fillStyle = "rgba(203,213,225,0.72)";
      ctx.font = `500 ${subFs}px Inter, Arial, sans-serif`;
      ctx.fillText(this.endScreenSubtitle, splitX / 2, nameY + 4);

      // Vertical divider
      const dvGrd = ctx.createLinearGradient(0, 0, 0, ch);
      dvGrd.addColorStop(0, "rgba(139,92,246,0)");
      dvGrd.addColorStop(0.5, "rgba(139,92,246,0.72)");
      dvGrd.addColorStop(1, "rgba(236,72,153,0)");
      ctx.strokeStyle = dvGrd; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(splitX, ch * 0.08);
      ctx.lineTo(splitX, ch * 0.92); ctx.stroke();

      // Right: thanks + subscribe
      const rightCx = splitX + (cw - splitX) / 2;
      const thanksFs = Math.max(22, Math.floor((cw - splitX) * 0.12));
      ctx.fillStyle = "rgba(255,255,255,0.97)";
      ctx.font = `800 ${thanksFs}px Inter, Arial, sans-serif`;
      ctx.fillText("THANKS FOR", rightCx, ch * 0.36);
      ctx.fillText("WATCHING!", rightCx, ch * 0.36 + thanksFs + 8);

      const btnW = Math.min((cw - splitX) * 0.72, 220);
      const btnH = Math.max(40, Math.floor(ch * 0.08));
      this.esDrawSubscribeBtn(ctx, rightCx, ch * 0.66,
        btnW, btnH, this.endScreenSubscribeText, animT);
    }

    ctx.restore();
  }

  // ── Template 4: Creator Spotlight ────────────────────────────
  private drawEndScreenCreatorSpotlight(
    ctx: CanvasRenderingContext2D,
    cw: number, ch: number, progress: number,
    hudTimeSeconds: number | null
  ): void {
    const animT = hudTimeSeconds ?? progress * 4;
    const fadeIn = this.clamp(progress * 2.0, 0, 1);

    // Background
    const bg = ctx.createRadialGradient(cw * 0.5, ch * 0.28, 0, cw * 0.5, ch * 0.28, cw * 0.9);
    bg.addColorStop(0, "#131428");
    bg.addColorStop(1, "#06070f");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, cw, ch);

    // Spotlight glow from top
    const spot = ctx.createRadialGradient(cw / 2, 0, 0, cw / 2, 0, ch * 0.7);
    spot.addColorStop(0, "rgba(139,92,246,0.28)");
    spot.addColorStop(0.6, "rgba(139,92,246,0.08)");
    spot.addColorStop(1, "rgba(139,92,246,0)");
    ctx.fillStyle = spot; ctx.fillRect(0, 0, cw, ch);

    ctx.save();
    ctx.globalAlpha = fadeIn;

    // Avatar — prominent center-top
    const avatarR = Math.min(cw * 0.18, ch * 0.16, 120);
    const avatarCx = cw / 2;
    const avatarCy = ch * 0.25;

    // Animated ring behind avatar
    const ringPulse = 0.5 + 0.5 * Math.sin(animT * 1.4);
    const ringR = avatarR * (1.22 + 0.12 * ringPulse);
    const rg = ctx.createRadialGradient(avatarCx, avatarCy, avatarR, avatarCx, avatarCy, ringR);
    rg.addColorStop(0, this.withAlpha("#8b5cf6", 0.48 * (1 - ringPulse)));
    rg.addColorStop(1, this.withAlpha("#8b5cf6", 0));
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(avatarCx, avatarCy, ringR, 0, Math.PI * 2); ctx.fill();

    this.esDrawAvatar(ctx, avatarCx, avatarCy, avatarR,
      (this.endScreenChannelName || "C")[0]);

    // Channel name
    const nameFontSize = Math.max(22, Math.floor(cw * 0.052));
    const nameY = avatarCy + avatarR + 18;
    ctx.fillStyle = "rgba(255,255,255,0.97)";
    ctx.font = `800 ${nameFontSize}px Inter, Arial, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    ctx.fillText(this.endScreenChannelName || "Your Channel", cw / 2, nameY);

    const subFs = Math.max(13, Math.floor(cw * 0.030));
    ctx.fillStyle = "rgba(148,163,184,0.78)";
    ctx.font = `500 ${subFs}px Inter, Arial, sans-serif`;
    ctx.fillText(this.endScreenSubtitle, cw / 2, nameY + nameFontSize + 6);

    // Thanks text
    const thanksFs = Math.max(18, Math.floor(cw * 0.042));
    ctx.fillStyle = "rgba(226,232,240,0.90)";
    ctx.font = `700 ${thanksFs}px Inter, Arial, sans-serif`;
    ctx.textBaseline = "middle";
    ctx.fillText("Thanks for watching!", cw / 2, ch * 0.65);

    // Two action buttons: Subscribe + Up Next (side by side)
    const totalBtnW = Math.min(cw * 0.78, 400);
    const btnH = Math.max(44, Math.floor(ch * 0.072));
    const gap = totalBtnW * 0.06;
    const btnW = (totalBtnW - gap) / 2;
    const btnsY = ch * 0.75;

    // Subscribe (red)
    const subBx = cw / 2 - btnW - gap / 2;
    this.esDrawSubscribeBtn(ctx, subBx + btnW / 2, btnsY + btnH / 2,
      btnW, btnH, this.endScreenSubscribeText, animT);

    // Up Next (ghost)
    const nextBx = cw / 2 + gap / 2;
    const nextFill = "rgba(255,255,255,0.10)";
    this.fillRoundRect(ctx, nextBx, btnsY, btnW, btnH, 999, nextFill);
    this.strokeRoundRect(ctx, nextBx, btnsY, btnW, btnH, 999, "rgba(255,255,255,0.24)");
    const nextFs = Math.max(13, Math.floor(btnH * 0.38));
    ctx.fillStyle = "rgba(255,255,255,0.94)";
    ctx.font = `700 ${nextFs}px Inter, Arial, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(this.endScreenUpNextTitle || "Watch Next",
      nextBx + btnW / 2, btnsY + btnH / 2);

    ctx.restore();
  }

  /** Inline helper to avoid closure capture issues */
  private centerWidth(w: number): number { return w; }

  /** Dispatch to the correct canvas-path icon for each OutroActionIconId */
  private drawOutroActionSymbol(
    ctx: CanvasRenderingContext2D,
    id: OutroActionIconId,
    cx: number,
    cy: number,
    r: number
  ): void {
    ctx.save();
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#ffffff";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const s = r * 0.50;
    if      (id === "subscribe") this.drawIconBell(ctx, cx, cy, s);
    else if (id === "follow")    this.drawIconHeart(ctx, cx, cy, s);
    else if (id === "like")      this.drawIconThumbsUp(ctx, cx, cy, s);
    else if (id === "share")     this.drawIconShare(ctx, cx, cy, s);
    else if (id === "comment")   this.drawIconComment(ctx, cx, cy, s);
    ctx.restore();
  }

  /** Bell — delegates to shared esDrawBell for consistent shape */
  private drawIconBell(
    ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number
  ): void {
    this.esDrawBell(ctx, cx, cy, s, "#ffffff");
  }

  /** Heart — two bezier lobes meeting at bottom point */
  private drawIconHeart(
    ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number
  ): void {
    ctx.save();
    ctx.fillStyle = "#ffffff";
    const top = cy - s * 0.28;
    ctx.beginPath();
    ctx.moveTo(cx, cy + s * 0.72);
    ctx.bezierCurveTo(cx - s * 0.18, cy + s * 0.46, cx - s * 1.02, cy + s * 0.12, cx - s * 1.02, top);
    ctx.arc(cx - s * 0.51, top, s * 0.51, Math.PI, 0);
    ctx.arc(cx + s * 0.51, top, s * 0.51, Math.PI, 0);
    ctx.bezierCurveTo(cx + s * 1.02, cy + s * 0.12, cx + s * 0.18, cy + s * 0.46, cx, cy + s * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /** Thumbs-up — thumb + fist */
  private drawIconThumbsUp(
    ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number
  ): void {
    ctx.save();
    ctx.fillStyle = "#ffffff";
    // Thumb
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.14, cy + s * 0.96);
    ctx.lineTo(cx - s * 0.14, cy);
    ctx.arc(cx + s * 0.18, cy - s * 0.60, s * 0.60, Math.PI * 0.9, Math.PI * 1.95);
    ctx.lineTo(cx + s * 0.82, cy - s * 0.10);
    ctx.lineTo(cx + s * 0.82, cy + s * 0.96);
    ctx.closePath();
    ctx.fill();
    // Fist base
    this.fillRoundRect(ctx, cx - s * 0.82, cy, s * 0.68, s * 0.96, s * 0.12, "#ffffff");
    ctx.restore();
  }

  /** Retweet arrows */
  private drawIconShare(
    ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number
  ): void {
    ctx.save();
    ctx.strokeStyle = "#ffffff";
    ctx.fillStyle = "#ffffff";
    ctx.lineWidth = s * 0.24;

    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.70, -Math.PI * 0.06, -Math.PI * 0.94, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + s * 0.64, cy - s * 0.50);
    ctx.lineTo(cx + s * 1.00, cy - s * 0.08);
    ctx.lineTo(cx + s * 0.28, cy - s * 0.08);
    ctx.closePath(); ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.70, Math.PI * 0.94, Math.PI * 0.06, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.64, cy + s * 0.50);
    ctx.lineTo(cx - s * 1.00, cy + s * 0.08);
    ctx.lineTo(cx - s * 0.28, cy + s * 0.08);
    ctx.closePath(); ctx.fill();

    ctx.restore();
  }

  /** Speech bubble with tail + three dots */
  private drawIconComment(
    ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number
  ): void {
    ctx.save();
    ctx.fillStyle = "#ffffff";
    const bx = cx - s * 0.90, by = cy - s * 0.78;
    const bw = s * 1.80, bh = s * 1.22, br = s * 0.28;

    ctx.beginPath();
    ctx.moveTo(bx + br, by);
    ctx.lineTo(bx + bw - br, by);
    ctx.arc(bx + bw - br, by + br, br, -Math.PI / 2, 0);
    ctx.lineTo(bx + bw, by + bh - br);
    ctx.arc(bx + bw - br, by + bh - br, br, 0, Math.PI / 2);
    ctx.lineTo(bx + bw * 0.52, by + bh);
    ctx.lineTo(bx + bw * 0.30, by + bh + s * 0.40);
    ctx.lineTo(bx + bw * 0.30, by + bh);
    ctx.lineTo(bx + br, by + bh);
    ctx.arc(bx + br, by + bh - br, br, Math.PI / 2, Math.PI);
    ctx.lineTo(bx, by + br);
    ctx.arc(bx + br, by + br, br, Math.PI, -Math.PI / 2);
    ctx.closePath();
    ctx.fill();

    // Three dots (punched in semi-transparent)
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    const dotY = by + bh * 0.50, dotR = s * 0.10;
    for (let d = 0; d < 3; d++) {
      ctx.beginPath();
      ctx.arc(bx + bw * (0.26 + d * 0.24), dotY, dotR, 0, Math.PI * 2);
      ctx.fill();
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
  extraZoom: number,
  timeSeconds: number,
  beatPulse: number
): void {
  const isVideo = slide.mediaType === "video" && !!slide.video;
  const mediaSource: CanvasImageSource | null =
    isVideo ? (slide.video ?? null) : (slide.image ?? null);

  if (!mediaSource) return;

  const nativeW = isVideo
    ? (slide.video!.videoWidth || slide.video!.width || cw)
    : (slide.image!.naturalWidth || slide.image!.width || cw);
  const nativeH = isVideo
    ? (slide.video!.videoHeight || slide.video!.height || ch)
    : (slide.image!.naturalHeight || slide.image!.height || ch);

  // Default should fit full media in preview/export without cropping.
  const fitMode = slide.fitMode ?? "contain";
  const isContain = fitMode === "contain";

  const fit = isContain
    ? Math.min(cw / nativeW, ch / nativeH)
    : Math.max(cw / nativeW, ch / nativeH);

  // When using contain, do not auto-zoom or pan.
  const motionForDraw: MotionPreset = isContain ? "none" : slide.motion;
  const motionScale = isVideo ? 0.5 : 1;
  const depthBias = this.parallaxEnabled && !isContain ? 1 : 0;
  const easedProgress = this.easeInOutSine(progress);
  const activePreset = this.activeAliveMotionPreset;
  const reactiveBeat = activePreset.beatReactive ? beatPulse : beatPulse * 0.4;
  const focusShift = this.clamp(activePreset.focusShift, 0, 1);
  const microShake = this.clamp(activePreset.microShake, 0, 1);

  let scale = isContain ? 1 : 1.06 + extraZoom;

  switch (motionForDraw) {
    case "zoom-in":
      scale = 1.02 + easedProgress * 0.16 * motionScale + extraZoom + depthBias * 0.008;
      break;
    case "zoom-out":
      scale = 1.18 - easedProgress * 0.14 * motionScale + extraZoom + depthBias * 0.006;
      break;
    case "pan-left":
    case "pan-right":
    case "pan-up":
    case "pan-down":
      scale = 1.12 + extraZoom;
      break;
    case "push-in-focus":
      scale = 1.05 + easedProgress * 0.18 * motionScale + extraZoom + focusShift * 0.014;
      break;
    case "dolly-out":
      scale = 1.17 - easedProgress * 0.13 * motionScale + extraZoom + focusShift * 0.006;
      break;
    case "drift-left":
    case "drift-right":
      scale = 1.08 + easedProgress * 0.05 * motionScale + extraZoom + depthBias * 0.006;
      break;
    case "float":
      scale = 1.06 + Math.sin(easedProgress * Math.PI) * 0.03 * motionScale + extraZoom + depthBias * 0.01;
      break;
    case "pulse":
      scale = 1.05 + Math.sin(easedProgress * Math.PI * 2.4) * 0.035 * motionScale + extraZoom + depthBias * 0.004;
      break;
    case "ken-burns":
      scale = 1.08 + easedProgress * 0.12 * motionScale + extraZoom + depthBias * 0.014;
      break;
    case "none":
    default:
      scale = isContain ? 1 : 1.02 + extraZoom;
      break;
  }

  scale += reactiveBeat * 0.018;

  const drawWidth = nativeW * fit * scale;
  const drawHeight = nativeH * fit * scale;

  let x = (cw - drawWidth) / 2;
  let y = (ch - drawHeight) / 2;

  const overflowX = Math.max(0, drawWidth - cw);
  const overflowY = Math.max(0, drawHeight - ch);
  const ambientDriftX = depthBias ? Math.sin(progress * Math.PI * 2) * overflowX * 0.018 : 0;
  const ambientDriftY = depthBias ? Math.cos(progress * Math.PI * 1.5) * overflowY * 0.018 : 0;
  const shakeX = microShake > 0
    ? Math.sin(timeSeconds * 18.2 + progress * 7) * (1.2 + reactiveBeat * 4.5) * microShake
    : 0;
  const shakeY = microShake > 0
    ? Math.cos(timeSeconds * 15.7 + progress * 5) * (1 + reactiveBeat * 3.8) * microShake
    : 0;

  switch (motionForDraw) {
    case "pan-left":
      x = -overflowX * easedProgress;
      break;
    case "pan-right":
      x = -overflowX * (1 - easedProgress);
      break;
    case "pan-up":
      y = -overflowY * easedProgress;
      break;
    case "pan-down":
      y = -overflowY * (1 - easedProgress);
      break;
    case "push-in-focus":
      x = (cw - drawWidth) / 2 - overflowX * 0.16 * easedProgress;
      y = (ch - drawHeight) / 2 - overflowY * 0.09 * easedProgress;
      break;
    case "dolly-out":
      x = (cw - drawWidth) / 2 + overflowX * 0.06 * (1 - easedProgress);
      y = (ch - drawHeight) / 2 + overflowY * 0.04 * (1 - easedProgress);
      break;
    case "drift-left":
      x = (cw - drawWidth) / 2 - overflowX * 0.22 - overflowX * easedProgress * 0.32;
      y = (ch - drawHeight) / 2 - overflowY * 0.06 * Math.sin(easedProgress * Math.PI);
      break;
    case "drift-right":
      x = (cw - drawWidth) / 2 - overflowX * 0.46 + overflowX * easedProgress * 0.32;
      y = (ch - drawHeight) / 2 + overflowY * 0.05 * Math.sin(easedProgress * Math.PI);
      break;
  }

  x += ambientDriftX + shakeX;
  y += ambientDriftY + shakeY;

  ctx.save();
  if (focusShift > 0 && !isContain) {
    const blurScale = 1.01 + focusShift * 0.018;
    const bgW = drawWidth * blurScale;
    const bgH = drawHeight * blurScale;
    const bgX = x - (bgW - drawWidth) / 2;
    const bgY = y - (bgH - drawHeight) / 2;
    ctx.save();
    ctx.globalAlpha = alpha * (0.18 + focusShift * 0.12);
    ctx.filter = `blur(${3 + focusShift * 6}px)`;
    ctx.drawImage(mediaSource, bgX, bgY, bgW, bgH);
    ctx.restore();
  }
  ctx.globalAlpha = alpha;
  ctx.shadowColor = "rgba(15, 23, 42, 0.18)";
  ctx.shadowBlur = this.parallaxEnabled && !isContain ? 26 : 14;
  ctx.shadowOffsetY = this.parallaxEnabled && !isContain ? 10 : 6;
  ctx.drawImage(mediaSource, x, y, drawWidth, drawHeight);
  ctx.shadowColor = "transparent";

  // Parallax depth layer — subtle secondary draw at slightly different scale/offset
  if (this.parallaxEnabled && !isContain && alpha > 0.5) {
    const floatWave = Math.sin(progress * Math.PI * 1.6);
    const depthScale = 1.012 + Math.sin(progress * Math.PI) * 0.022;
    const depthOffsetX = overflowX * 0.05 * floatWave;
    const depthOffsetY = overflowY * 0.035 * Math.cos(progress * Math.PI * 1.2);

    ctx.globalCompositeOperation = "multiply";
    ctx.globalAlpha = alpha * 0.1;
    ctx.filter = "blur(14px)";
    ctx.drawImage(mediaSource, x + depthOffsetX * 0.4, y + depthOffsetY * 0.9, drawWidth, drawHeight);

    const dw2 = drawWidth * depthScale;
    const dh2 = drawHeight * depthScale;
    const dx2 = x - (dw2 - drawWidth) / 2 - depthOffsetX;
    const dy2 = y - (dh2 - drawHeight) / 2 - depthOffsetY;
    ctx.globalAlpha = alpha * 0.2;
    ctx.globalCompositeOperation = "screen";
    ctx.filter = "blur(7px)";
    ctx.drawImage(mediaSource, dx2, dy2, dw2, dh2);
    ctx.filter = "none";

    const lightLeak = ctx.createLinearGradient(0, 0, drawWidth, drawHeight);
    lightLeak.addColorStop(0, `rgba(255,255,255,${0.1 + activePreset.lightLeak * 0.14})`);
    lightLeak.addColorStop(0.42, `rgba(255,255,255,${0.03 + activePreset.lightLeak * 0.04})`);
    lightLeak.addColorStop(1, "rgba(255,220,180,0)");
    ctx.globalAlpha = alpha * (0.08 + activePreset.lightLeak * 0.14 + reactiveBeat * 0.08);
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = lightLeak;
    ctx.fillRect(x, y, drawWidth, drawHeight);
    ctx.globalCompositeOperation = "source-over";
  }

  ctx.restore();
}
  private drawVideoEffectOverlay(
    ctx: CanvasRenderingContext2D,
    cw: number,
    ch: number,
    progress: number
  ): void {
    if (this.videoEffectStyle === "none") return;

    const strength = this.clamp(this.videoEffectStrength, 0, 1);
    const pulse = 0.92 + Math.sin(progress * Math.PI * 2) * 0.08;

    ctx.save();

    switch (this.videoEffectStyle) {
      case "vivid": {
        const alpha = 0.10 + strength * 0.16;
        const grad = ctx.createLinearGradient(0, 0, cw, ch);
        grad.addColorStop(0, `rgba(255,120,70,${alpha * 0.55})`);
        grad.addColorStop(0.5, `rgba(255,255,255,${alpha * 0.12})`);
        grad.addColorStop(1, `rgba(80,140,255,${alpha * 0.5})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, cw, ch);
        break;
      }

      case "cinematic-grade": {
        const top = ctx.createLinearGradient(0, 0, 0, ch);
        top.addColorStop(0, `rgba(12,20,40,${0.12 + strength * 0.18})`);
        top.addColorStop(0.5, `rgba(0,0,0,0)`);
        top.addColorStop(1, `rgba(18,10,6,${0.08 + strength * 0.14})`);
        ctx.fillStyle = top;
        ctx.fillRect(0, 0, cw, ch);

        ctx.fillStyle = `rgba(0,0,0,${0.04 + strength * 0.08})`;
        ctx.fillRect(0, 0, cw, ch);
        break;
      }

      case "warm": {
        ctx.fillStyle = `rgba(255,170,80,${0.08 + strength * 0.18})`;
        ctx.fillRect(0, 0, cw, ch);
        break;
      }

      case "cool": {
        ctx.fillStyle = `rgba(70,140,255,${0.08 + strength * 0.18})`;
        ctx.fillRect(0, 0, cw, ch);
        break;
      }

      case "mono": {
        ctx.fillStyle = `rgba(18,18,18,${0.10 + strength * 0.22})`;
        ctx.fillRect(0, 0, cw, ch);
        ctx.globalCompositeOperation = "saturation";
        ctx.fillStyle = `rgba(128,128,128,0.88)`;
        ctx.fillRect(0, 0, cw, ch);
        break;
      }

      case "vintage": {
        ctx.fillStyle = `rgba(166,120,70,${0.08 + strength * 0.16})`;
        ctx.fillRect(0, 0, cw, ch);

        const vignette = ctx.createRadialGradient(
          cw / 2,
          ch / 2,
          Math.min(cw, ch) * 0.18,
          cw / 2,
          ch / 2,
          Math.max(cw, ch) * 0.78
        );
        vignette.addColorStop(0, "rgba(0,0,0,0)");
        vignette.addColorStop(1, `rgba(50,20,0,${0.14 + strength * 0.18})`);
        ctx.fillStyle = vignette;
        ctx.fillRect(0, 0, cw, ch);
        break;
      }
    }

    if (this.videoEffectStyle !== "mono") {
      const softGlow = ctx.createRadialGradient(
        cw * 0.5,
        ch * 0.35,
        20,
        cw * 0.5,
        ch * 0.35,
        Math.max(cw, ch) * 0.8
      );
      softGlow.addColorStop(0, `rgba(255,255,255,${(0.02 + strength * 0.04) * pulse})`);
      softGlow.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = softGlow;
      ctx.fillRect(0, 0, cw, ch);
    }

    ctx.restore();
  }

  private drawBrandOverlay(
    ctx: CanvasRenderingContext2D,
    cw: number,
    ch: number
  ): void {
    const margin = Math.max(24, Math.floor(Math.min(cw, ch) * 0.024));
    const topHudReserved = 84;
    const bottomHudReserved = 86;

    if (this.logoEnabled && this.logoImage) {
      const img = this.logoImage;
      const widthRatio = this.clamp(this.logoScale, 0.06, 0.28);
      const maxBoxW = Math.max(92, Math.floor(cw * widthRatio));
      const maxBoxH = Math.max(34, Math.floor(ch * 0.11));
      const imageRatio = Math.max(0.01, img.width / Math.max(1, img.height));

      let drawW = maxBoxW;
      let drawH = drawW / imageRatio;

      if (drawH > maxBoxH) {
        drawH = maxBoxH;
        drawW = drawH * imageRatio;
      }

      drawW = Math.max(42, Math.floor(drawW));
      drawH = Math.max(20, Math.floor(drawH));

      let x = margin;
      let y = margin;

      switch (this.logoPosition) {
        case "top-left":
          x = margin;
          y = topHudReserved;
          break;
        case "top-center":
          x = (cw - drawW) / 2;
          y = topHudReserved;
          break;
        case "top-right":
          x = cw - drawW - margin;
          y = topHudReserved;
          break;
        case "bottom-left":
          x = margin;
          y = ch - drawH - bottomHudReserved;
          break;
        case "bottom-center":
          x = (cw - drawW) / 2;
          y = ch - drawH - bottomHudReserved;
          break;
        case "bottom-right":
        default:
          x = cw - drawW - margin;
          y = ch - drawH - bottomHudReserved;
          break;
      }

      const framePadX = Math.max(8, Math.floor(drawW * 0.08));
      const framePadY = Math.max(8, Math.floor(drawH * 0.16));

      ctx.save();
      ctx.globalAlpha *= this.clamp(this.logoOpacity, 0.15, 1);
      ctx.shadowColor = "rgba(2, 8, 23, 0.34)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;

      this.fillRoundRect(
        ctx,
        x - framePadX,
        y - framePadY,
        drawW + framePadX * 2,
        drawH + framePadY * 2,
        18,
        "rgba(7,12,28,0.20)"
      );
      this.strokeRoundRect(
        ctx,
        x - framePadX,
        y - framePadY,
        drawW + framePadX * 2,
        drawH + framePadY * 2,
        18,
        "rgba(255,255,255,0.16)",
        1.2
      );

      ctx.shadowColor = "transparent";
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img, x, y, drawW, drawH);
      ctx.restore();
      return;
    }

    if (this.brandingEnabled && this.watermarkText.trim()) {
      ctx.save();
      ctx.fillStyle = "rgba(255,255,255,0.90)";
      ctx.textAlign = "right";
      ctx.font = `700 ${Math.max(16, Math.floor(cw * 0.014))}px Inter, Arial, sans-serif`;
      ctx.fillText(this.watermarkText.trim(), cw - 32, ch - 66);
      ctx.restore();
    }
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
    const preset = this.activeAliveMotionPreset;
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

    if (preset.lightLeak > 0.01) {
      const leakX = cw * (0.08 + progress * 0.84);
      const leak = ctx.createLinearGradient(leakX - cw * 0.2, 0, leakX + cw * 0.12, ch);
      leak.addColorStop(0, "rgba(255,240,220,0)");
      leak.addColorStop(0.5, `rgba(255,220,180,${0.04 + preset.lightLeak * 0.12})`);
      leak.addColorStop(1, "rgba(255,180,120,0)");
      ctx.fillStyle = leak;
      ctx.fillRect(0, 0, cw, ch);
    }

    if (preset.lensFlare > 0.01) {
      const flareX = cw * (0.12 + progress * 0.7);
      const flareY = ch * (0.18 + Math.sin(progress * Math.PI * 2) * 0.04);
      const flare = ctx.createRadialGradient(flareX, flareY, 4, flareX, flareY, Math.max(cw, ch) * 0.18);
      flare.addColorStop(0, `rgba(255,245,214,${0.08 + preset.lensFlare * 0.16})`);
      flare.addColorStop(0.4, `rgba(255,215,168,${0.03 + preset.lensFlare * 0.08})`);
      flare.addColorStop(1, "rgba(255,220,180,0)");
      ctx.fillStyle = flare;
      ctx.fillRect(0, 0, cw, ch);
    }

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
    progress: number,
    timeSeconds: number,
    beatPulse: number
  ): void {
    // Respect captionStartOffset — slide-local time before caption appears
    const slideDuration = this.defaultSlideDuration || 3;
    const slideLocalTime = progress * slideDuration;
    if (slideLocalTime < this.captionStartOffset) return;

    // Adjusted progress after the start offset, scaled by captionSpeed
    const offsetProgress = this.clamp(
      (slideLocalTime - this.captionStartOffset) / Math.max(0.01, slideDuration - this.captionStartOffset) * this.captionSpeed,
      0, 1
    );

    const layout = this.captionLayout;
    const reveal = this.clamp(offsetProgress * 2.2, 0, 1);
    const scaledTime = timeSeconds * this.captionSpeed;

    switch (layout) {
      case "top-center":    return this.drawCaptionTopCenter(ctx, cw, ch, text, reveal, beatPulse);
      case "center":        return this.drawCaptionCenter(ctx, cw, ch, text, reveal, beatPulse);
      case "lyric":         return this.drawCaptionLyric(ctx, cw, ch, text, reveal, offsetProgress, beatPulse);
      case "kinetic":       return this.drawCaptionKinetic(ctx, cw, ch, text, offsetProgress, scaledTime, beatPulse);
      case "ticker":        return this.drawCaptionTicker(ctx, cw, ch, text, scaledTime);
      default:              return this.drawCaptionBottomCenter(ctx, cw, ch, text, reveal, offsetProgress, beatPulse);
    }
  }

  private drawCaptionBottomCenter(
    ctx: CanvasRenderingContext2D, cw: number, ch: number,
    text: string, reveal: number, _progress: number, beatPulse: number
  ): void {
    const boxWidth = cw * 0.82;
    const x = (cw - boxWidth) / 2;
    const lift = (1 - reveal) * 22;
    const fontSize = Math.max(24, Math.floor(cw * 0.031));
    const lines = this.wrapText(ctx, text, boxWidth - 64, 3, fontSize);
    const lineHeight = Math.max(38, cw * 0.030);
    const boxHeight = lines.length * lineHeight + 44;
    const y = ch * 0.71 + lift;

    ctx.save();
    ctx.globalAlpha *= (0.65 + reveal * 0.35);
    ctx.translate(0, -beatPulse * 6);
    this.fillRoundRect(ctx, x, y, boxWidth, boxHeight, 28, "rgba(5,10,24,0.72)");
    this.strokeRoundRect(ctx, x, y, boxWidth, boxHeight, 28, "rgba(255,255,255,0.14)");

    const accent = ctx.createLinearGradient(x, y, x + boxWidth, y);
    accent.addColorStop(0, "rgba(255,255,255,0.06)");
    accent.addColorStop(0.5, "rgba(255,255,255,0.22)");
    accent.addColorStop(1, "rgba(255,255,255,0.06)");
    ctx.fillStyle = accent;
    this.roundRectPath(ctx, x + 20, y + 13, boxWidth - 40, 5, 999);
    ctx.fill();

    ctx.fillStyle = "rgba(255,255,255,0.97)";
    ctx.font = `800 ${fontSize}px Inter, Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    lines.forEach((line, i) => ctx.fillText(line, cw / 2, y + 28 + lineHeight / 2 + i * lineHeight));
    ctx.restore();
  }

  private drawCaptionTopCenter(
    ctx: CanvasRenderingContext2D, cw: number, ch: number,
    text: string, reveal: number, beatPulse: number
  ): void {
    const boxWidth = cw * 0.82;
    const x = (cw - boxWidth) / 2;
    const fontSize = Math.max(22, Math.floor(cw * 0.028));
    const lines = this.wrapText(ctx, text, boxWidth - 64, 3, fontSize);
    const lineHeight = Math.max(34, cw * 0.028);
    const boxHeight = lines.length * lineHeight + 40;
    const y = ch * 0.08 + (1 - reveal) * 18;

    ctx.save();
    ctx.globalAlpha *= (0.65 + reveal * 0.35);
    ctx.translate(0, -beatPulse * 4);
    this.fillRoundRect(ctx, x, y, boxWidth, boxHeight, 24, "rgba(5,10,24,0.72)");
    this.strokeRoundRect(ctx, x, y, boxWidth, boxHeight, 24, "rgba(255,255,255,0.14)");
    ctx.fillStyle = "rgba(255,255,255,0.97)";
    ctx.font = `700 ${fontSize}px Inter, Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    lines.forEach((line, i) => ctx.fillText(line, cw / 2, y + 24 + lineHeight / 2 + i * lineHeight));
    ctx.restore();
  }

  private drawCaptionCenter(
    ctx: CanvasRenderingContext2D, cw: number, ch: number,
    text: string, reveal: number, beatPulse: number
  ): void {
    const fontSize = Math.max(28, Math.floor(cw * 0.036));
    const boxWidth = cw * 0.78;
    const lines = this.wrapText(ctx, text, boxWidth - 40, 3, fontSize);
    const lineHeight = Math.max(44, fontSize * 1.4);
    const boxHeight = lines.length * lineHeight + 52;
    const x = (cw - boxWidth) / 2;
    const y = ch / 2 - boxHeight / 2 + (1 - reveal) * 28;

    ctx.save();
    ctx.globalAlpha *= (0.6 + reveal * 0.4);
    ctx.translate(0, -beatPulse * 8);
    ctx.scale(1 + beatPulse * 0.018, 1 + beatPulse * 0.018);

    // Centered glow backdrop
    const glow = ctx.createRadialGradient(cw / 2, ch / 2, 20, cw / 2, ch / 2, boxWidth * 0.72);
    glow.addColorStop(0, "rgba(139,92,246,0.28)");
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, cw, ch);

    this.fillRoundRect(ctx, x, y, boxWidth, boxHeight, 32, "rgba(5,8,22,0.78)");
    this.strokeRoundRect(ctx, x, y, boxWidth, boxHeight, 32, "rgba(139,92,246,0.36)");

    ctx.fillStyle = "rgba(255,255,255,0.98)";
    ctx.font = `800 ${fontSize}px Inter, Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(139,92,246,0.6)";
    ctx.shadowBlur = 18;
    lines.forEach((line, i) => ctx.fillText(line, cw / 2, y + 30 + lineHeight / 2 + i * lineHeight));
    ctx.restore();
  }

  private drawCaptionLyric(
    ctx: CanvasRenderingContext2D, cw: number, ch: number,
    text: string, reveal: number, progress: number, beatPulse: number
  ): void {
    // Bhajan/lyric style — large glowing text at lower third with gold accent line
    const fontSize = Math.max(30, Math.floor(cw * 0.038));
    const boxWidth = cw * 0.88;
    const x = (cw - boxWidth) / 2;
    const lines = this.wrapText(ctx, text, boxWidth - 32, 3, fontSize);
    const lineHeight = Math.max(46, fontSize * 1.42);
    const boxHeight = lines.length * lineHeight + 48;
    const lift = (1 - reveal) * 30;
    const y = ch * 0.68 + lift;

    ctx.save();
    ctx.globalAlpha *= (0.55 + reveal * 0.45);
    ctx.translate(0, -beatPulse * 5);

    // Gold gradient bar at top
    const barGrad = ctx.createLinearGradient(x, y, x + boxWidth, y);
    barGrad.addColorStop(0, "rgba(255,198,80,0)");
    barGrad.addColorStop(0.3, "rgba(255,198,80,0.9)");
    barGrad.addColorStop(0.7, "rgba(255,198,80,0.9)");
    barGrad.addColorStop(1, "rgba(255,198,80,0)");
    ctx.fillStyle = barGrad;
    ctx.fillRect(x + 20, y, boxWidth - 40, 3);

    // Semi-transparent dark background
    this.fillRoundRect(ctx, x, y + 4, boxWidth, boxHeight, 18, "rgba(4,8,20,0.76)");

    // Text with gold glow
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 ${fontSize}px Inter, Arial, sans-serif`;
    ctx.shadowColor = "rgba(255,180,60,0.55)";
    ctx.shadowBlur = 22;
    const pulse = 0.9 + Math.sin(progress * Math.PI * 2) * 0.1;
    lines.forEach((line, i) => {
      const opacity = Math.min(1, pulse * (0.88 + i * 0.04));
      ctx.fillStyle = `rgba(255,240,180,${opacity})`;
      ctx.fillText(line, cw / 2, y + 16 + lineHeight / 2 + i * lineHeight);
    });
    ctx.restore();
  }

  private drawCaptionKinetic(
    ctx: CanvasRenderingContext2D, cw: number, ch: number,
    text: string, progress: number, _timeSeconds: number, beatPulse: number
  ): void {
    // Reveal words one by one as progress advances
    const words = text.split(/\s+/).filter(Boolean);
    if (!words.length) return;

    const visibleCount = Math.max(1, Math.round(progress * words.length));
    const visibleText = words.slice(0, visibleCount).join(" ");

    const fontSize = Math.max(32, Math.floor(cw * 0.042));
    const boxWidth = cw * 0.84;
    const x = (cw - boxWidth) / 2;
    const lines = this.wrapText(ctx, visibleText, boxWidth - 40, 4, fontSize);
    const lineHeight = Math.max(50, fontSize * 1.38);
    const boxHeight = lines.length * lineHeight + 40;
    const y = ch * 0.65 - boxHeight / 2;

    // Word reveal alpha: last word fades in
    const wordProgress = (progress * words.length) % 1;
    const lastAlpha = 0.4 + wordProgress * 0.6;

    ctx.save();
    ctx.translate(0, -beatPulse * 10);
    ctx.scale(1 + beatPulse * 0.024, 1 + beatPulse * 0.024);
    this.fillRoundRect(ctx, x, y, boxWidth, boxHeight, 22, "rgba(4,8,20,0.70)");

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    lines.forEach((line, i) => {
      const isLast = i === lines.length - 1;
      ctx.globalAlpha = isLast ? lastAlpha : 1;
      ctx.font = `900 ${fontSize}px Inter, Arial, sans-serif`;
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "rgba(255,255,255,0.5)";
      ctx.shadowBlur = 12;
      ctx.fillText(line, cw / 2, y + 22 + lineHeight / 2 + i * lineHeight);
    });
    ctx.restore();
  }

  private drawCaptionTicker(
    ctx: CanvasRenderingContext2D, cw: number, ch: number,
    text: string, timeSeconds: number
  ): void {
    // Scrolling ticker at bottom
    const h = Math.max(44, Math.floor(ch * 0.055));
    const y = ch - h - Math.floor(ch * 0.04);
    const fontSize = Math.max(20, Math.floor(h * 0.48));
    const speed = cw * 0.12; // px/sec
    const fullText = `  ${text}  •  ${text}  `;

    ctx.save();
    ctx.font = `700 ${fontSize}px Inter, Arial, sans-serif`;
    const textW = ctx.measureText(fullText).width;
    const offset = (timeSeconds * speed) % Math.max(1, textW);

    this.fillRoundRect(ctx, 0, y, cw, h, 0, "rgba(4,8,20,0.82)");

    // Draw scrolling text twice for seamless loop
    ctx.fillStyle = "rgba(255,220,100,0.96)";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText(fullText, -offset, y + h / 2);
    ctx.fillText(fullText, textW - offset, y + h / 2);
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

    const baseDuration = Math.max(this.baseSlidesDuration, 0.001);
    const totalVisualDuration = Math.max(this.slidesDuration, 0.001);
    const clampedTime = this.clamp(timeSeconds, 0, Math.max(totalVisualDuration - 0.001, 0));
    const cycleIndex = this.loopImagesToFillDuration ? Math.floor(clampedTime / baseDuration) : 0;
    const cycleOffset = cycleIndex * baseDuration;
    const localTime = this.loopImagesToFillDuration
      ? this.mod(clampedTime, baseDuration)
      : this.clamp(clampedTime, 0, Math.max(baseDuration - 0.001, 0));

    let cursor = 0;

    for (let index = 0; index < this.slides.length; index++) {
      const slide = this.slides[index];
      const duration = this.getEffectiveSlideDuration(slide.duration);
      const end = cursor + duration;

      if (localTime < end || index === this.slides.length - 1) {
        return { index, start: cycleOffset + cursor, end: cycleOffset + end, slide };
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
          loopProfile: this.decodedAudioLoopProfile ?? this.createAudioLoopProfile(this.decodedAudioBuffer),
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
    loopProfile?: AudioLoopProfile | null;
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
    const fullDuration = buffer.duration;

    if (!Number.isFinite(fullDuration) || fullDuration <= 0.02 || totalPlayForSeconds <= 0.02) {
      return nodes;
    }

    const profile = options.loopProfile ?? this.createAudioLoopProfile(buffer);
    const loopStart = loopEnabled ? profile.regionStartSeconds : 0;
    const loopEnd = loopEnabled ? profile.regionEndSeconds : fullDuration;
    const loopDuration = loopEnabled
      ? Math.max(0.02, profile.playableDurationSeconds)
      : fullDuration;

    let chunkOffset = loopEnabled
      ? loopStart + this.mod(options.offsetSeconds, loopDuration)
      : this.clamp(options.offsetSeconds, 0, fullDuration);

    if (!loopEnabled && chunkOffset >= fullDuration - 0.02) {
      return nodes;
    }

    let cursor = 0;
    const requestedFade = loopEnabled && options.crossfadeSeconds > 0
      ? Math.max(options.crossfadeSeconds, profile.suggestedCrossfadeSeconds)
      : 0;

    while (cursor < totalPlayForSeconds - 0.01) {
      const activeEnd = loopEnabled ? loopEnd : fullDuration;
      const remainingFromOffset = Math.max(0.02, activeEnd - chunkOffset);
      const remainingTimeline = totalPlayForSeconds - cursor;
      const chunkDuration = Math.min(remainingFromOffset, remainingTimeline);

      if (chunkDuration <= 0.02) {
        break;
      }

      const fade = requestedFade > 0
        ? this.clamp(
            requestedFade,
            0,
            Math.min(0.58, loopDuration * 0.24, chunkDuration * 0.44)
          )
        : 0;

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
        cursor + chunkDuration < totalPlayForSeconds - 0.001;

      if (shouldFadeIn) {
        this.applyEqualPowerFade(gain.gain, startAt, fade, 0, targetVolume);
      } else {
        gain.gain.setValueAtTime(targetVolume, startAt);
      }

      if (shouldFadeOut) {
        const fadeOutStart = Math.max(startAt, startAt + chunkDuration - fade);
        gain.gain.setValueAtTime(targetVolume, fadeOutStart);
        this.applyEqualPowerFade(gain.gain, fadeOutStart, fade, targetVolume, 0);
      }

      source.start(startAt, chunkOffset, chunkDuration);
      source.stop(startAt + chunkDuration + 0.02);
      nodes.push({ source, gain });

      if (!loopEnabled) {
        break;
      }

      cursor += Math.max(0.02, chunkDuration - fade);
      chunkOffset = loopStart;
    }

    return nodes;
  }

  private applyEqualPowerFade(
    param: AudioParam,
    startTime: number,
    duration: number,
    from: number,
    to: number
  ): void {
    const safeDuration = Math.max(0.001, duration);
    const steps = 64;
    const curve = new Float32Array(steps);

    for (let index = 0; index < steps; index += 1) {
      const t = index / (steps - 1);
      const eased = Math.sin((t * Math.PI) / 2);
      curve[index] = from + (to - from) * eased;
    }

    param.cancelScheduledValues(startTime);
    param.setValueAtTime(from, startTime);
    param.setValueCurveAtTime(curve, startTime, safeDuration);
  }

  private createAudioLoopProfile(buffer: AudioBuffer): AudioLoopProfile {
    const sampleRate = Math.max(1, buffer.sampleRate || 44100);
    const channelCount = Math.max(1, buffer.numberOfChannels || 1);
    const length = Math.max(1, buffer.length || 0);
    const fullDuration = Math.max(0.02, buffer.duration || length / sampleRate);
    const windowSize = Math.max(128, Math.floor(sampleRate * 0.008));
    const threshold = 0.0035;

    const readRms = (startIndex: number): number => {
      const endIndex = Math.min(length, startIndex + windowSize);
      let total = 0;
      let count = 0;

      for (let channelIndex = 0; channelIndex < channelCount; channelIndex += 1) {
        const channel = buffer.getChannelData(channelIndex);
        for (let sampleIndex = startIndex; sampleIndex < endIndex; sampleIndex += 1) {
          const sample = channel[sampleIndex] ?? 0;
          total += sample * sample;
          count += 1;
        }
      }

      return count > 0 ? Math.sqrt(total / count) : 0;
    };

    let firstActive = 0;
    while (firstActive < length - windowSize && readRms(firstActive) < threshold) {
      firstActive += windowSize;
    }

    let lastActive = Math.max(0, length - windowSize);
    while (lastActive > windowSize && readRms(lastActive) < threshold) {
      lastActive -= windowSize;
    }

    const pad = Math.floor(sampleRate * 0.012);
    let startSample = Math.max(0, firstActive - pad);
    let endSample = Math.min(length, lastActive + windowSize + pad);

    if (endSample - startSample < Math.floor(sampleRate * 0.4)) {
      startSample = 0;
      endSample = length;
    }

    const regionStartSeconds = startSample / sampleRate;
    const regionEndSeconds = endSample / sampleRate;
    const playableDurationSeconds = Math.max(0.02, regionEndSeconds - regionStartSeconds);
    const leadingTrimSeconds = regionStartSeconds;
    const trailingTrimSeconds = Math.max(0, fullDuration - regionEndSeconds);
    // Allow up to 0.36 s of crossfade; minimum 0.06 s so very short tracks still blend.
    const suggestedCrossfadeSeconds = this.clamp(
      Math.min(0.36, playableDurationSeconds * 0.15),
      0.06,
      Math.min(0.36, playableDurationSeconds * 0.22)
    );

    return {
      regionStartSeconds,
      regionEndSeconds,
      playableDurationSeconds,
      leadingTrimSeconds,
      trailingTrimSeconds,
      suggestedCrossfadeSeconds,
    };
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
        const totalExportDuration = Math.max(0.05, Math.min(
          this.totalDuration,
          this.audioLoopEnabled ? this.totalDuration : this.audioDuration
        ));

        return {
          start: async () => {
            // Apply audio fade in / fade out via gain automation
            if (this.audioFadeInEnabled && this.audioFadeInDuration > 0) {
              const fadeInSec = Math.min(this.audioFadeInDuration, totalExportDuration * 0.45);
              masterGain.gain.setValueAtTime(0, ctx.currentTime);
              masterGain.gain.linearRampToValueAtTime(1, ctx.currentTime + fadeInSec);
            }
            if (this.audioFadeOutEnabled && this.audioFadeOutDuration > 0) {
              const fadeOutSec = Math.min(this.audioFadeOutDuration, totalExportDuration * 0.45);
              const fadeOutStart = ctx.currentTime + Math.max(0, totalExportDuration - fadeOutSec);
              masterGain.gain.setValueAtTime(1, fadeOutStart);
              masterGain.gain.linearRampToValueAtTime(0, ctx.currentTime + totalExportDuration);
            }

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
              loopProfile: this.decodedAudioLoopProfile,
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

  /**
   * During export: seek any video slide that is active at `timeSeconds` to
   * exactly the right clip position and wait for the browser to decode the
   * frame.  We timeout after 120 ms per frame so a stuck video never blocks
   * the entire export.
   */
  private async seekExportVideoSlides(timeSeconds: number): Promise<void> {
    const located = this.locateSlide(timeSeconds);
    if (!located) return;
    const { slide, start } = located;
    if (slide.mediaType !== "video" || !slide.video) return;

    const video = slide.video;
    const clipStart = slide.trimStart ?? 0;
    const clipEnd   = slide.trimEnd   ?? (slide.videoDuration ?? video.duration ?? 0);
    const target    = this.clamp(clipStart + (timeSeconds - start), clipStart, clipEnd - 0.001);

    if (Math.abs(video.currentTime - target) < 0.004) return;

    // Pause so the seek updates the frame synchronously.
    video.pause();
    video.currentTime = target;

    await Promise.race([
      new Promise<void>((resolve) => {
        const handler = () => { video.removeEventListener("seeked", handler); resolve(); };
        video.addEventListener("seeked", handler, { once: true });
      }),
      this.sleep(120),
    ]);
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

  private getEffectiveSlideDuration(value: number): number {
    const base = this.safeDuration(value);
    return Math.max(0.8, base / this.clamp(this.sceneChangeSpeed, 0.55, 1.85));
  }

  private getRawDurationForVisualDuration(value: number): number {
    return Math.max(0.8, this.safeDuration(value) * this.clamp(this.sceneChangeSpeed, 0.55, 1.85));
  }

  private getEffectiveTransitionDuration(): number {
    const base = this.safeDuration(this.transitionDuration);
    const speed = this.clamp(this.sceneChangeSpeed, 0.55, 1.85);
    return this.clamp(base / Math.max(0.72, Math.sqrt(speed)), 0.18, 1.4);
  }

  private easeInOutCubic(value: number): number {
    const t = this.clamp(value, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  private easeInOutSine(value: number): number {
    const t = this.clamp(value, 0, 1);
    return -(Math.cos(Math.PI * t) - 1) / 2;
  }

  private getBeatPulse(timeSeconds: number): number {
    if (!this.beatMarkers.length || !this.activeAliveMotionPreset.beatReactive) {
      return 0;
    }

    let nearest = Number.POSITIVE_INFINITY;
    for (const marker of this.beatMarkers) {
      const delta = Math.abs(marker.time - timeSeconds);
      if (delta < nearest) nearest = delta;
      if (nearest < 0.001) break;
    }

    const windowSeconds = 0.16;
    if (!Number.isFinite(nearest) || nearest > windowSeconds) {
      return 0;
    }

    return Math.pow(1 - nearest / windowSeconds, 1.6);
  }

  private drawMotionBlurTransitionOverlay(
    ctx: CanvasRenderingContext2D,
    cw: number,
    ch: number,
    blend: number,
    timeSeconds: number
  ): void {
    if (blend <= 0.01) return;

    const activePreset = this.activeAliveMotionPreset;
    const intensity = this.clamp(blend * (0.35 + activePreset.microShake * 0.7), 0, 1);

    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = intensity * 0.32;

    for (let i = 0; i < 5; i += 1) {
      const y = ch * (0.18 + i * 0.14) + Math.sin(timeSeconds * 4 + i) * 16;
      const startX = -cw * 0.12 + i * 80;
      const grad = ctx.createLinearGradient(startX, y, startX + cw * 0.88, y);
      grad.addColorStop(0, "rgba(255,255,255,0)");
      grad.addColorStop(0.5, `rgba(255,255,255,${0.14 + intensity * 0.22})`);
      grad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 4 + i * 0.5;
      ctx.beginPath();
      ctx.moveTo(startX, y);
      ctx.lineTo(startX + cw * 0.88, y + Math.sin(i + blend * Math.PI) * 8);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawAtmosphereEffectOverlay(
    ctx: CanvasRenderingContext2D,
    cw: number,
    ch: number,
    timeSeconds: number,
    progress: number
  ): void {
    if (!this.atmosphereEffectsEnabled || this.atmosphereEffectStyle === "none") return;

    const strength = this.clamp(this.atmosphereEffectStrength, 0, 1);
    const t = Math.max(0, timeSeconds);

    ctx.save();
    ctx.globalAlpha *= 0.34 + strength * 0.46;

    const drawGlowParticle = (x: number, y: number, radius: number, color: string, alpha: number): void => {
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, this.withAlpha(color, alpha));
      glow.addColorStop(0.5, this.withAlpha(color, alpha * 0.4));
      glow.addColorStop(1, this.withAlpha(color, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    };

    switch (this.atmosphereEffectStyle) {
      case "divine-glow": {
        const sweep = ctx.createRadialGradient(cw * 0.5, ch * 0.26, 18, cw * 0.5, ch * 0.26, Math.max(cw, ch) * 0.58);
        sweep.addColorStop(0, `rgba(255,228,188,${0.16 + strength * 0.14})`);
        sweep.addColorStop(0.45, `rgba(255,236,200,${0.06 + strength * 0.08})`);
        sweep.addColorStop(1, "rgba(255,236,200,0)");
        ctx.fillStyle = sweep;
        ctx.fillRect(0, 0, cw, ch);
        for (let i = 0; i < 11; i += 1) {
          const x = ((cw * 0.14) + i * (cw * 0.08) + t * 9 * (i % 2 === 0 ? 1 : -1)) % (cw + 120) - 60;
          const y = ch * (0.16 + ((i * 0.09) % 0.58)) + Math.sin(t * 0.8 + i) * 18;
          drawGlowParticle(x, y, 10 + (i % 3) * 5, "#ffe6b8", 0.20 + strength * 0.16);
        }
        break;
      }
      case "diya-glow": {
        const aura = ctx.createRadialGradient(cw * 0.5, ch * 0.7, 20, cw * 0.5, ch * 0.7, Math.max(cw, ch) * 0.52);
        aura.addColorStop(0, `rgba(255,200,100,${0.12 + strength * 0.16})`);
        aura.addColorStop(0.42, `rgba(255,150,70,${0.08 + strength * 0.08})`);
        aura.addColorStop(1, "rgba(255,120,20,0)");
        ctx.fillStyle = aura;
        ctx.fillRect(0, 0, cw, ch);

        for (let i = 0; i < 5; i += 1) {
          const flameX = cw * (0.22 + i * 0.14) + Math.sin(t * 1.8 + i) * 12;
          const flameY = ch * (0.8 + (i % 2) * 0.03);
          const flameH = 34 + (i % 3) * 10 + Math.sin(t * 4 + i) * 5;
          const flameW = 10 + (i % 3) * 3;
          const glow = ctx.createRadialGradient(flameX, flameY - flameH * 0.6, 0, flameX, flameY - flameH * 0.55, flameH);
          glow.addColorStop(0, `rgba(255,245,200,${0.24 + strength * 0.24})`);
          glow.addColorStop(0.35, `rgba(255,180,80,${0.14 + strength * 0.18})`);
          glow.addColorStop(1, "rgba(255,120,40,0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(flameX, flameY - flameH * 0.55, flameH, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "rgba(255,196,78,0.92)";
          ctx.beginPath();
          ctx.ellipse(flameX, flameY - flameH * 0.45, flameW, flameH * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        for (let i = 0; i < 16; i += 1) {
          const x = ((cw * 0.1) + i * (cw * 0.055) + Math.sin(t * 0.9 + i) * 14) % (cw + 40);
          const y = ch * (0.25 + ((i * 0.06) % 0.55)) + Math.cos(t * 0.8 + i) * 22;
          drawGlowParticle(x, y, 5 + (i % 3) * 3, i % 2 === 0 ? "#ffd699" : "#fbbf24", 0.14 + strength * 0.16);
        }
        break;
      }
      case "glowing-dust": {
        for (let i = 0; i < 18; i += 1) {
          const x = ((cw * 0.05) + i * (cw * 0.06) + t * 4 * (i % 2 === 0 ? 1 : -1)) % (cw + 80) - 40;
          const y = ch * (0.12 + ((i * 0.07) % 0.72)) + Math.cos(t * 0.7 + i * 1.3) * 14;
          drawGlowParticle(x, y, 4 + (i % 4), "#ffffff", 0.12 + strength * 0.14);
        }
        break;
      }
      case "light-particles": {
        for (let i = 0; i < 12; i += 1) {
          const x = ((cw * 0.12) + i * (cw * 0.09) + t * 12) % (cw + 90) - 45;
          const y = ch * (0.18 + ((i * 0.11) % 0.58)) + Math.sin(t * 1.2 + i) * 22;
          drawGlowParticle(x, y, 8 + (i % 3) * 6, i % 2 === 0 ? "#fff5d6" : "#dbeafe", 0.14 + strength * 0.16);
        }
        break;
      }
      case "gold-rain": {
        ctx.strokeStyle = `rgba(255,214,102,${0.18 + strength * 0.18})`;
        ctx.lineWidth = 1.4;
        ctx.lineCap = "round";
        for (let i = 0; i < 16; i += 1) {
          const x = ((cw * 0.08) + i * (cw * 0.065) + Math.sin(i * 2.1) * 18) % (cw + 60);
          const y = ((t * 140) + i * (ch * 0.08)) % (ch + 90) - 45;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - 8, y + 28 + (i % 3) * 8);
          ctx.stroke();
          drawGlowParticle(x - 4, y + 24, 5 + (i % 2) * 2, "#ffd666", 0.14 + strength * 0.12);
        }
        break;
      }
      case "cinematic-sparkles": {
        for (let i = 0; i < 10; i += 1) {
          const x = ((cw * 0.1) + i * (cw * 0.095) + t * 10) % (cw + 60);
          const y = ch * (0.18 + ((i * 0.12) % 0.56)) + Math.cos(t * 1.1 + i) * 16;
          const size = 5 + (i % 3) * 2;
          ctx.strokeStyle = `rgba(255,248,220,${0.24 + strength * 0.18})`;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(x - size, y);
          ctx.lineTo(x + size, y);
          ctx.moveTo(x, y - size);
          ctx.lineTo(x, y + size);
          ctx.stroke();
          drawGlowParticle(x, y, size * 2.4, "#fff6d8", 0.12 + strength * 0.12);
        }
        break;
      }
      case "soft-embers": {
        for (let i = 0; i < 14; i += 1) {
          const x = ((cw * 0.16) + i * (cw * 0.06) + Math.sin(i) * 24) % (cw + 100) - 50;
          const y = ch - (((t * 34) + i * 48) % (ch * 0.9));
          drawGlowParticle(x, y, 6 + (i % 3) * 4, i % 2 === 0 ? "#fb923c" : "#f59e0b", 0.14 + strength * 0.16);
        }
        break;
      }
      case "light-streaks": {
        ctx.lineCap = "round";
        for (let i = 0; i < 6; i += 1) {
          const y = ch * (0.18 + i * 0.11) + Math.sin(t * 0.7 + i) * 12;
          const startX = ((t * 110) + i * 120) % (cw + 240) - 120;
          const grad = ctx.createLinearGradient(startX, y, startX + 180, y);
          grad.addColorStop(0, "rgba(255,255,255,0)");
          grad.addColorStop(0.5, `rgba(255,255,255,${0.10 + strength * 0.12})`);
          grad.addColorStop(1, "rgba(255,255,255,0)");
          ctx.strokeStyle = grad;
          ctx.lineWidth = 2 + (i % 2);
          ctx.beginPath();
          ctx.moveTo(startX, y);
          ctx.lineTo(startX + 180, y + Math.sin(t + i) * 8);
          ctx.stroke();
        }
        break;
      }

      case "rain":
      case "heavy-rain": {
        const isHeavy = this.atmosphereEffectStyle === "heavy-rain";
        const count = isHeavy ? 140 : 70;
        const speed = isHeavy ? 520 : 320;
        const angle = isHeavy ? 0.22 : 0.12; // lean in radians
        const dropAlpha = (isHeavy ? 0.55 : 0.38) + strength * 0.22;
        const dropLen = isHeavy ? 28 : 18;

        ctx.save();
        ctx.strokeStyle = `rgba(180,210,255,${dropAlpha})`;
        ctx.lineWidth = isHeavy ? 1.2 : 0.9;
        ctx.lineCap = "round";

        for (let i = 0; i < count; i++) {
          // Deterministic but varied per-drop using index as seed
          const seedX = (i * 137.508 + 23) % 1;
          const seedY = (i * 241.312 + 7) % 1;
          const seedSpeed = 0.7 + (i * 0.031 % 0.6);

          const x = (seedX * cw + t * speed * seedSpeed * angle) % (cw + 80) - 40;
          const y = (seedY * ch + t * speed * seedSpeed) % (ch + dropLen);

          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - dropLen * angle * 1.5, y - dropLen);
          ctx.stroke();
        }

        // Puddle ripple at bottom for heavy rain
        if (isHeavy) {
          for (let i = 0; i < 6; i++) {
            const rx = ((i * 173 + t * 80) % cw);
            const ry = ch * (0.88 + (i % 3) * 0.04);
            const rPhase = (t * 2.4 + i * 1.7) % 1;
            const rr = rPhase * 22 * (1 + i % 2);
            ctx.save();
            ctx.globalAlpha = (1 - rPhase) * dropAlpha * 0.6;
            ctx.strokeStyle = `rgba(180,210,255,0.7)`;
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.ellipse(rx, ry, rr * 2.2, rr * 0.6, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }
        ctx.restore();
        break;
      }

      case "fog": {
        // Three layered fog planes drifting at different speeds
        const fogAlpha = 0.18 + strength * 0.28;
        for (let layer = 0; layer < 3; layer++) {
          const layerSpeed = 22 + layer * 14;
          const offsetX = (t * layerSpeed * (layer % 2 === 0 ? 1 : -1)) % cw;
          const layerY = ch * (0.2 + layer * 0.28);
          const layerH = ch * (0.22 + layer * 0.08);

          for (let pass = -1; pass <= 1; pass++) {
            const fx = offsetX + pass * cw;
            const fogGrad = ctx.createLinearGradient(fx, layerY, fx, layerY + layerH);
            fogGrad.addColorStop(0, "rgba(200,215,240,0)");
            fogGrad.addColorStop(0.4, `rgba(200,215,240,${fogAlpha * (1 - layer * 0.2)})`);
            fogGrad.addColorStop(0.6, `rgba(200,215,240,${fogAlpha * (1 - layer * 0.2)})`);
            fogGrad.addColorStop(1, "rgba(200,215,240,0)");
            ctx.fillStyle = fogGrad;
            ctx.fillRect(fx, layerY, cw, layerH);
          }
        }
        break;
      }

      case "wind": {
        // Horizontal dust streaks + small particles
        ctx.lineCap = "round";
        const windAlpha = 0.18 + strength * 0.22;
        for (let i = 0; i < 22; i++) {
          const seedY = (i * 167.3 + 11) % 1;
          const seedLen = 60 + (i * 37 % 120);
          const wx = ((t * (150 + i * 12)) + i * cw / 22) % (cw + seedLen) - seedLen;
          const wy = ch * (0.08 + seedY * 0.84) + Math.sin(t * 1.2 + i) * 8;
          const wGrad = ctx.createLinearGradient(wx, wy, wx + seedLen, wy);
          wGrad.addColorStop(0, "rgba(220,210,190,0)");
          wGrad.addColorStop(0.5, `rgba(220,210,190,${windAlpha})`);
          wGrad.addColorStop(1, "rgba(220,210,190,0)");
          ctx.strokeStyle = wGrad;
          ctx.lineWidth = 1 + (i % 2);
          ctx.beginPath();
          ctx.moveTo(wx, wy);
          ctx.quadraticCurveTo(wx + seedLen * 0.5, wy + Math.sin(i) * 6, wx + seedLen, wy);
          ctx.stroke();
        }
        break;
      }

      case "snow": {
        const flakeAlpha = 0.55 + strength * 0.30;
        const flakeCount = 55;
        for (let i = 0; i < flakeCount; i++) {
          const seedX = (i * 131.1 + 17) % 1;
          const seedSpeed = 0.5 + (i * 0.027 % 0.7);
          const seedSize = 2 + (i % 4);
          const sway = Math.sin(t * 0.9 + i * 1.3) * 14;
          const fx = (seedX * cw + sway) % (cw + 40) - 20;
          const fy = ((i * (ch / flakeCount) + t * 60 * seedSpeed) % (ch + seedSize * 2)) - seedSize;
          ctx.save();
          ctx.globalAlpha = flakeAlpha * (0.5 + (i % 3) * 0.25);
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(fx, fy, seedSize, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        break;
      }

      case "petals": {
        // Pink/white falling flower petals — perfect for bhajan and temple videos
        const petalCount = 22;
        const colors = ["rgba(255,182,193,", "rgba(255,220,230,", "rgba(255,240,245,", "rgba(255,160,180,"];
        for (let i = 0; i < petalCount; i++) {
          const seedX = (i * 149.7 + 5) % 1;
          const seedSpeed = 0.35 + (i * 0.031 % 0.55);
          const seedSway = 22 + (i % 3) * 14;
          const seedRot = t * (0.4 + i * 0.07);
          const petalW = 8 + (i % 5) * 4;
          const petalH = petalW * 0.5;
          const fx = (seedX * cw + Math.sin(t * 0.6 + i) * seedSway) % (cw + 40);
          const fy = ((i * (ch / petalCount) + t * 55 * seedSpeed) % (ch + 30)) - 15;
          const col = colors[i % colors.length];

          ctx.save();
          ctx.globalAlpha = 0.55 + strength * 0.28;
          ctx.translate(fx, fy);
          ctx.rotate(seedRot);
          // Petal shape: ellipse
          ctx.fillStyle = `${col}0.85)`;
          ctx.beginPath();
          ctx.ellipse(0, 0, petalW, petalH, 0, 0, Math.PI * 2);
          ctx.fill();
          // Highlight
          ctx.fillStyle = "rgba(255,255,255,0.35)";
          ctx.beginPath();
          ctx.ellipse(-petalW * 0.2, -petalH * 0.2, petalW * 0.35, petalH * 0.28, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        break;
      }

      case "fireflies": {
        const ffCount = 18;
        for (let i = 0; i < ffCount; i++) {
          const seedX = (i * 157.3 + 3) % 1;
          const seedY = (i * 231.7 + 9) % 1;
          const pulse = 0.4 + 0.6 * Math.abs(Math.sin(t * (0.8 + i * 0.11) + i * 2.1));
          const wx = seedX * cw + Math.sin(t * 0.3 + i) * 28;
          const wy = seedY * ch + Math.cos(t * 0.25 + i * 1.4) * 22;
          const r = 3 + (i % 3) * 2;

          ctx.save();
          ctx.globalAlpha = pulse * (0.55 + strength * 0.30);

          const ffGlow = ctx.createRadialGradient(wx, wy, 0, wx, wy, r * 5);
          ffGlow.addColorStop(0, "rgba(180,255,120,0.9)");
          ffGlow.addColorStop(0.4, "rgba(140,220,80,0.4)");
          ffGlow.addColorStop(1, "rgba(100,200,60,0)");
          ctx.fillStyle = ffGlow;
          ctx.beginPath();
          ctx.arc(wx, wy, r * 5, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(220,255,180,${0.8 + pulse * 0.2})`;
          ctx.beginPath();
          ctx.arc(wx, wy, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        break;
      }
    }

    const softLens = ctx.createRadialGradient(
      cw * (0.3 + Math.sin(progress * Math.PI) * 0.1),
      ch * 0.24,
      12,
      cw * 0.5,
      ch * 0.4,
      Math.max(cw, ch) * 0.62
    );
    softLens.addColorStop(0, `rgba(255,255,255,${0.03 + strength * 0.04})`);
    softLens.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = softLens;
    ctx.fillRect(0, 0, cw, ch);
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
    // beginPath() is required — without it each call appends to the existing path,
    // causing shapes to compound and bleed across unrelated draw calls.
    ctx.beginPath();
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
    this.decodedAudioLoopProfile = this.decodedAudioBuffer ? this.createAudioLoopProfile(this.decodedAudioBuffer) : null;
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
    const ctx = this.createAudioContext();
    if (!ctx) return null;

    try {
      const response = await fetch(url);
      const buffer = await response.arrayBuffer();
      return await ctx.decodeAudioData(buffer.slice(0));
    } catch {
      return null;
    } finally {
      if (ctx.state !== "closed") {
        await ctx.close().catch(() => undefined);
      }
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

  // ── AI Shorts Studio — Voiceover ─────────────────────────────

  protected get voiceoverWordCount(): number {
    return this.voiceoverScript.trim().split(/\s+/).filter(Boolean).length;
  }

  protected get estimatedVoiceoverDuration(): number {
    const wordsPerSec = 2.17 * Math.max(0.5, this.voiceoverRate);
    return this.voiceoverWordCount / Math.max(0.1, wordsPerSec);
  }

  protected loadVoices(): void {
    const voices = window.speechSynthesis?.getVoices() ?? [];
    this.availableVoices = voices;
    if (!this.selectedVoiceName && voices.length) {
      const preferred =
        voices.find((v) => v.lang.startsWith("en") && !v.name.includes("Google")) ??
        voices[0];
      this.selectedVoiceName = preferred.name;
    }
  }

  protected generateVoiceoverSegments(): void {
    if (!this.voiceoverScript.trim()) {
      this.statusText = "Enter a voiceover script first.";
      return;
    }

    if (!this.slides.length) {
      this.statusText = "Add photo scenes before generating voiceover segments.";
      return;
    }

    const sentences = this.voiceoverScript
      .split(/(?<=[.!?])\s+|(?<=[.!?])$/)
      .map((s) => s.trim())
      .filter(Boolean);

    const wordsPerSec = 2.17 * Math.max(0.5, this.voiceoverRate);
    const sentencesPerSlide = Math.max(1, Math.ceil(sentences.length / this.slides.length));

    this.voiceoverSegments = [];
    let cursor = 0;

    for (let i = 0; i < this.slides.length; i++) {
      const chunk = sentences.slice(i * sentencesPerSlide, (i + 1) * sentencesPerSlide);
      const text = chunk.join(" ").trim();
      if (!text) continue;
      const duration = Math.max(1.8, text.split(/\s+/).length / wordsPerSec);
      this.voiceoverSegments.push({ text, slideIndex: i, startTime: cursor, duration });
      cursor += duration;
    }

    if (this.voiceoverAutoCaptions) {
      this.captionsEnabled = true;
      this.slides = this.slides.map((slide, i) => ({
        ...slide,
        caption: this.voiceoverSegments[i]?.text ?? slide.caption,
      }));
    }

    this.slides = this.slides.map((slide, i) => ({
      ...slide,
      duration: Math.max(1.8, this.getRawDurationForVisualDuration(
        this.voiceoverSegments[i]?.duration ?? this.getEffectiveSlideDuration(slide.duration)
      )),
    }));

    this.statusText = `Script split into ${this.voiceoverSegments.length} segments. Captions and timing auto-applied.`;
    this.repaintPreview();
  }

  protected previewVoiceover(): void {
    if (!this.voiceoverSegments.length) {
      this.generateVoiceoverSegments();
    }

    this.stopVoiceover();

    if (!window.speechSynthesis) {
      this.statusText = "Web Speech API is not supported in this browser.";
      this.voiceoverStatus = "error";
      return;
    }

    if (!this.voiceoverSegments.length) return;

    const fullText = this.voiceoverSegments.map((s) => s.text).join(". ");
    const utterance = new SpeechSynthesisUtterance(fullText);
    utterance.rate = this.voiceoverRate;
    utterance.pitch = this.voiceoverPitch;
    utterance.volume = this.voiceoverVolumeCtrl;

    this.loadVoices();
    const voice = this.availableVoices.find((v) => v.name === this.selectedVoiceName);
    if (voice) utterance.voice = voice;

    utterance.onstart = () => { this.voiceoverStatus = "playing"; };
    utterance.onend = () => { this.voiceoverStatus = "done"; };
    utterance.onerror = () => { this.voiceoverStatus = "error"; };

    this.currentUtterance = utterance;
    this.voiceoverStatus = "preparing";
    window.speechSynthesis.speak(utterance);

    if (!this.previewPlaying) {
      this.startPreview();
    }
  }

  protected stopVoiceover(): void {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    this.currentUtterance = null;
    this.voiceoverStatus = "idle";
  }

  protected clearVoiceover(): void {
    this.stopVoiceover();
    this.voiceoverScript = "";
    this.voiceoverSegments = [];
    this.voiceoverStatus = "idle";
    this.statusText = "Voiceover script cleared.";
    this.repaintPreview();
  }

  // ── AI Shorts Studio — Beat Sync ──────────────────────────────

  protected async analyzeBeatsAndSync(): Promise<void> {
    if (!this.decodedAudioBuffer) {
      this.statusText = "Load a soundtrack first so beat detection can analyse it.";
      return;
    }

    if (!this.slides.length) {
      this.statusText = "Add photo scenes before applying beat sync.";
      return;
    }

    this.beatSyncAnalyzing = true;
    this.beatSyncApplied = false;
    this.statusText = "Analysing audio beats…";
    await this.sleep(0);

    try {
      this.beatMarkers = this.detectBeats(this.decodedAudioBuffer);

      if (this.beatMarkers.length < 2) {
        this.statusText = "Could not detect clear beats. Try music with a stronger rhythm.";
        this.beatSyncAnalyzing = false;
        return;
      }

      this.applyBeatSyncToSlides(this.beatMarkers);
      this.beatSyncApplied = true;
      this.statusText = `Beat sync applied — ${this.beatMarkers.length} beats detected, slide durations aligned to rhythm.`;
    } catch {
      this.statusText = "Beat detection failed. Try a different soundtrack.";
    }

    this.beatSyncAnalyzing = false;
    this.repaintPreview();
  }

  private detectBeats(buffer: AudioBuffer): BeatMarker[] {
    const sampleRate = buffer.sampleRate;
    const channelData = buffer.getChannelData(0);
    const frameSize = Math.floor(sampleRate * 0.023);
    const hopSize = Math.floor(frameSize / 2);
    const historyLen = 43;
    const markers: BeatMarker[] = [];
    const energyHistory: number[] = [];

    let i = 0;
    while (i + frameSize < channelData.length) {
      let energy = 0;
      for (let j = i; j < i + frameSize; j++) {
        energy += channelData[j] * channelData[j];
      }
      energy = Math.sqrt(energy / frameSize);

      energyHistory.push(energy);
      if (energyHistory.length > historyLen) energyHistory.shift();

      if (energyHistory.length === historyLen) {
        const mean = energyHistory.reduce((a, b) => a + b, 0) / historyLen;
        const variance = energyHistory.reduce((a, b) => a + (b - mean) ** 2, 0) / historyLen;
        const threshold = mean + Math.sqrt(variance) * 1.5;

        if (energy > threshold) {
          const timeSeconds = i / sampleRate;
          const last = markers[markers.length - 1];
          if (!last || timeSeconds - last.time > 0.25) {
            markers.push({
              time: timeSeconds,
              strength: this.clamp(energy / (mean + 0.001), 0, 1),
            });
          }
        }
      }
      i += hopSize;
    }
    return markers;
  }

  private applyBeatSyncToSlides(beats: BeatMarker[]): void {
    if (!this.slides.length || beats.length < 2) return;

    const beatsPerSlide = Math.max(1, Math.floor(beats.length / this.slides.length));

    this.slides = this.slides.map((slide, index) => {
      const beatStart = beats[index * beatsPerSlide];
      const beatEnd = beats[Math.min((index + 1) * beatsPerSlide, beats.length - 1)];
      if (!beatStart || !beatEnd) return slide;
      const visualDuration = this.clamp(beatEnd.time - beatStart.time, 1.0, 8.0);
      return {
        ...slide,
        duration: Number(this.getRawDurationForVisualDuration(visualDuration).toFixed(2)),
      };
    });
  }

  protected resetBeatSync(): void {
    this.beatMarkers = [];
    this.beatSyncApplied = false;
    this.statusText = "Beat sync cleared. Slide durations unchanged.";
  }
}
