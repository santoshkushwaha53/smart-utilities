import { CommonModule } from "@angular/common";
import { HttpClient } from "@angular/common/http";
import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from "@angular/core";
import { FormsModule } from "@angular/forms";

type ExampleType = "cinematic" | "reel" | "product" | "music";
type ToolGuideType = "runway" | "veo" | "pika" | "kling";
type OutputTabType =
  | "all"
  | "master"
  | "tool"
  | "camera"
  | "scene"
  | "negative"
  | "voice";

interface VideoPromptForm {
  subject: string;
  goal: string;
  platform: string;
  style: string;
  duration: string;
  aspectRatio: string;
  audience: string;
  action: string;
  scene: string;
  environment: string;
  lighting: string;
  mood: string;
  colorTone: string;
  cameraAngle: string;
  cameraMovement: string;
  lens: string;
  pacing: string;
  details: string;
  voice: string;
  sound: string;
  textOverlay: string;
  negative: string;
  directorNotes: string;
}

interface VideoPromptTemplate {
  id: string;
  title: string;
  category: string;
  blurb: string;
  tags?: string[];
  form: Partial<VideoPromptForm>;
}

interface SavedPromptHistoryItem {
  id: string;
  title: string;
  summary: string;
  subject: string;
  platform: string;
  style: string;
  generatedAt: string;
  masterPrompt: string;
  toolPrompt: string;
}

@Component({
  selector: "app-video-prompt-generator-page",
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: "./video-prompt-generator.page.html",
  styleUrls: ["./video-prompt-generator.page.scss"],
})
export class VideoPromptGeneratorPageComponent implements OnInit, OnDestroy {
  private http = inject(HttpClient);
  private readonly historyStorageKey = "smartutilitiesai_video_prompt_history_v1";

  @ViewChild("templateScroller")
  templateScrollerRef?: ElementRef<HTMLDivElement>;

  @ViewChild("builderTemplateScroller")
  builderTemplateScrollerRef?: ElementRef<HTMLDivElement>;

  @ViewChild("outputHero")
  outputHeroRef?: ElementRef<HTMLElement>;

  @ViewChild("builderSubjectInput")
  builderSubjectInputRef?: ElementRef<HTMLInputElement>;

  selectedChip = signal<string>("scene");
  selectedDemo = signal<ExampleType | null>(null);
  selectedToolGuide = signal<ToolGuideType>("runway");
  selectedOutputTab = signal<OutputTabType>("all");
  copiedKey = signal<string | null>(null);

  sectionCoreOpen = signal(true);
  sectionLookOpen = signal(false);
  sectionCameraOpen = signal(false);
  sectionAdvancedOpen = signal(false);

  infoModalOpen = signal(false);
  builderModalOpen = signal(false);
  strengthOpen = signal(false);
  guideOpen = signal(false);
  modesOpen = signal(false);

  templateQuery = signal<string>("");
  selectedTemplateCategory = signal<string>("All");
  templatesLoading = signal<boolean>(false);
  templatesError = signal<string>("");
  templates = signal<VideoPromptTemplate[]>([]);
  appliedTemplateId = signal<string | null>(null);
  promptHistory = signal<SavedPromptHistoryItem[]>([]);

  goals = [
    "Cinematic scene",
    "Reel / Shorts content",
    "Product advertisement",
    "Storytelling clip",
    "Music video",
    "Educational explainer",
    "Brand awareness",
    "Fashion showcase",
    "Travel video",
    "App / SaaS promo",
    "Devotional video",
    "Food content",
    "Corporate presentation",
  ];

  platforms = [
    "General / Multi-platform",
    "YouTube",
    "YouTube Shorts",
    "Instagram Reels",
    "TikTok",
    "Facebook Ads",
    "Website hero video",
    "Presentation / Promo",
    "LinkedIn video",
  ];

  styles = [
    "Ultra realistic cinematic",
    "Luxury ad film",
    "Documentary realism",
    "Moody noir",
    "Dreamy soft focus",
    "Futuristic cyberpunk",
    "Minimal premium commercial",
    "Warm lifestyle film",
    "Anime-inspired motion",
    "3D animation look",
    "High-energy social ad",
    "Devotional spiritual glow",
    "Bold and modern",
  ];

  durations = [
    "5 seconds",
    "8 seconds",
    "10 seconds",
    "15 seconds",
    "20 seconds",
    "30 seconds",
    "45 seconds",
    "60 seconds",
  ];

  aspectRatios = [
    "16:9 landscape",
    "9:16 vertical",
    "1:1 square",
    "4:5 portrait",
    "21:9 cinematic wide",
  ];

  environments = [
    "Urban street",
    "Luxury interior",
    "Nature landscape",
    "Studio setup",
    "Rainy city",
    "Office environment",
    "Festival / crowd",
    "Night club / stage",
    "Beach / coastal",
    "Mountain / outdoors",
    "Fantasy environment",
    "Temple / spiritual setting",
    "Kitchen / food studio",
  ];

  lightings = [
    "Soft natural daylight",
    "Golden hour sunlight",
    "Blue-hour cinematic glow",
    "Neon lighting",
    "Moody low-key lighting",
    "High-contrast studio lighting",
    "Luxury commercial lighting",
    "Backlit silhouette lighting",
    "Warm indoor ambient lighting",
    "Rain-reflected night lighting",
    "Divine spiritual glow",
  ];

  moods = [
    "Emotional",
    "Inspirational",
    "Energetic",
    "Luxury",
    "Calm",
    "Epic",
    "Playful",
    "Mysterious",
    "Bold and modern",
    "Devotional",
    "Peaceful",
  ];

  colorTones = [
    "Warm cinematic",
    "Cool blue steel",
    "Teal and orange",
    "Muted premium tones",
    "Rich luxury gold",
    "Soft pastel",
    "Dark moody contrast",
    "Vibrant social media palette",
    "Natural true-to-life colors",
    "Spiritual saffron gold",
  ];

  cameraAngles = [
    "Wide establishing shot",
    "Eye-level medium shot",
    "Close-up portrait shot",
    "Low-angle hero shot",
    "High-angle top view",
    "Over-the-shoulder shot",
    "Macro detail shot",
    "Tracking side shot",
  ];

  cameraMovements = [
    "Slow dolly-in",
    "Smooth dolly-out",
    "Handheld follow shot",
    "Orbit around subject",
    "Crane rise",
    "Steadicam walk-through",
    "Locked cinematic frame",
    "Push-in with subtle parallax",
    "Slow pan left to right",
    "Fast energetic motion tracking",
  ];

  lensLooks = [
    "35mm cinematic lens",
    "50mm natural perspective",
    "85mm portrait compression",
    "24mm wide immersive lens",
    "Macro product lens",
    "Shallow depth-of-field look",
    "Anamorphic cinematic lens",
  ];

  pacings = [
    "Slow and atmospheric",
    "Balanced cinematic rhythm",
    "Fast social-media pacing",
    "Luxury slow-motion feel",
    "Dynamic ad-edit pacing",
    "Emotional storytelling tempo",
  ];

  toolGuides: Record<ToolGuideType, { title: string; desc: string }> = {
    runway: {
      title: "Runway-style prompt guidance",
      desc:
        "Use scene clarity, camera intent, smooth motion, environment detail, and strong cinematic phrasing. Best when your prompt clearly describes subject, action, atmosphere, and visual realism.",
    },
    veo: {
      title: "Veo-style prompt guidance",
      desc:
        "Use detailed natural language with strong scene realism, narrative clarity, camera movement, mood, environment, and continuity. Great for premium, descriptive prompts.",
    },
    pika: {
      title: "Pika-style prompt guidance",
      desc:
        "Use shorter, visually direct prompt structures with clear action and a vivid look. Keep the scene strong, motion specific, and styling clean for snappier outputs.",
    },
    kling: {
      title: "Kling-style prompt guidance",
      desc:
        "Use strong cinematic composition, realistic movement, subject consistency, and atmospheric detail. Camera movement, pacing, and physical realism matter a lot here.",
    },
  };

  form: VideoPromptForm = this.getDefaultForm();

  generated = {
    masterPrompt: "",
    toolReadyPrompt: "",
    shortPrompt: "",
    cameraNotes: "",
    sceneBreakdown: "",
    negativePrompt: "",
    voiceoverStarter: "",
    promptStrategy: "",
  };

  promptScore = computed(() => {
    let score = 20;
    if (this.isFilled(this.form.subject)) score += 15;
    if (this.isFilled(this.form.scene)) score += 10;
    if (this.isFilled(this.form.action)) score += 10;
    if (this.isFilled(this.form.audience)) score += 5;
    if (this.isFilled(this.form.details)) score += 15;
    if (this.isFilled(this.form.voice)) score += 10;
    if (this.isFilled(this.form.sound)) score += 5;
    if (this.isFilled(this.form.textOverlay)) score += 5;
    if (this.isFilled(this.form.negative)) score += 10;
    if (this.isFilled(this.form.directorNotes)) score += 15;
    return Math.min(score, 100);
  });

  activeToolGuide = computed(() => this.toolGuides[this.selectedToolGuide()]);

  templateCategories = computed(() => {
    const categories = new Set(this.templates().map((t) => t.category));
    return ["All", ...Array.from(categories).sort()];
  });

  filteredTemplates = computed(() => {
    const q = this.templateQuery().trim().toLowerCase();
    const category = this.selectedTemplateCategory();

    return this.templates().filter((t) => {
      const matchCategory = category === "All" || t.category === category;
      const searchText = [t.title, t.category, t.blurb, ...(t.tags || [])]
        .join(" ")
        .toLowerCase();

      const matchQuery = !q || searchText.includes(q);
      return matchCategory && matchQuery;
    });
  });

  private copyTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    this.loadPromptHistory();
    this.loadTemplates();
  }

  loadTemplates(): void {
    this.templatesLoading.set(true);
    this.templatesError.set("");

    this.http
      .get<VideoPromptTemplate[]>("assets/data/video-prompt-templates.json")
      .subscribe({
        next: (data) => {
          this.templates.set(Array.isArray(data) ? data : []);
          this.templatesLoading.set(false);
        },
        error: () => {
          this.templatesLoading.set(false);
          this.templatesError.set("Could not load templates.");
        },
      });
  }

  applyTemplate(template: VideoPromptTemplate): void {
    this.form = {
      ...this.getDefaultForm(),
      ...template.form,
    };

    this.appliedTemplateId.set(template.id);
    this.selectedDemo.set(null);
    this.selectedOutputTab.set("all");
    this.markDirty();
  }

  markDirty(): void {
    this.generated = {
      masterPrompt: "",
      toolReadyPrompt: "",
      shortPrompt: "",
      cameraNotes: "",
      sceneBreakdown: "",
      negativePrompt: "",
      voiceoverStarter: "",
      promptStrategy: "",
    };
    this.copiedKey.set(null);
  }

  generatePrompt(): void {
    const subject = this.clean(this.form.subject);
    const action = this.clean(this.form.action);
    const scene = this.clean(this.form.scene);
    const audience = this.clean(this.form.audience);
    const details = this.clean(this.form.details);
    const voice = this.clean(this.form.voice);
    const sound = this.clean(this.form.sound);
    const textOverlay = this.clean(this.form.textOverlay);
    const negative = this.clean(this.form.negative);
    const directorNotes = this.clean(this.form.directorNotes);
    const shotIntent = this.getShotIntent();
    const motionIntent = this.getMotionIntent();
    const platformIntent = this.getPlatformIntent();
    const toolIntent = this.activeToolGuide().title.replace("-style prompt guidance", "");
    const openingHook = this.buildOpeningHook(subject, scene, action);

    const master = [
      `Create a ${this.form.duration} ${this.form.platform} AI-generated video in ${this.form.aspectRatio} format with premium production quality.`,
      `Main concept: ${subject || "a visually strong central subject with cinematic presence"}.`,
      `Video goal: ${this.form.goal}.`,
      `Platform intent: ${platformIntent}.`,
      `Style: ${this.form.style}.`,
      `Environment: ${this.form.environment}.`,
      `Scene setting: ${scene || "a detailed, visually rich environment with depth and atmosphere"}.`,
      `Main action: ${action || "natural, realistic character or object movement"}.`,
      `Lighting: ${this.form.lighting}.`,
      `Mood: ${this.form.mood}.`,
      `Color treatment: ${this.form.colorTone}.`,
      `Camera framing: ${this.form.cameraAngle}.`,
      `Camera movement: ${this.form.cameraMovement}.`,
      `Lens look: ${this.form.lens}.`,
      `Pacing: ${this.form.pacing}.`,
      `Shot priority: ${shotIntent}.`,
      `Motion treatment: ${motionIntent}.`,
      `Audience: ${audience || "general viewers"}.`,
      `Visual details to emphasize: ${details || "rich textures, realistic depth, clean composition, premium detail"}.`,
      sound ? `Sound design / music feel: ${sound}.` : "",
      textOverlay ? `Text overlay: "${textOverlay}".` : "",
      voice ? `Voiceover or spoken line inspiration: ${voice}.` : "",
      directorNotes ? `Director notes: ${directorNotes}.` : "",
      `Opening hook: ${openingHook}.`,
      `Ensure realistic motion, clean subject consistency, strong composition, believable lighting interaction, premium production quality, detailed textures, visually coherent backgrounds, and cinematic transitions.`,
    ]
      .filter(Boolean)
      .join(" ");

    const toolReadyPrompt = [
      `${toolIntent} prompt:`,
      `Subject: ${subject || "high-detail cinematic subject"}.`,
      `Scene: ${scene || this.form.environment}.`,
      `Action: ${action || "natural realistic motion"}.`,
      `Look: ${this.form.style}, ${this.form.colorTone.toLowerCase()}, ${this.form.lighting.toLowerCase()}.`,
      `Camera: ${this.form.cameraAngle.toLowerCase()}, ${this.form.cameraMovement.toLowerCase()}, ${this.form.lens.toLowerCase()}.`,
      `Mood and pacing: ${this.form.mood.toLowerCase()}, ${this.form.pacing.toLowerCase()}.`,
      `Technical target: ${this.form.duration}, ${this.form.aspectRatio}, optimized for ${this.form.platform}.`,
      `Details: ${details || "clean texture, premium depth, stable subject identity, realistic material response"}.`,
      textOverlay ? `On-screen text: ${textOverlay}.` : "",
      sound ? `Audio feel: ${sound}.` : "",
      voice ? `Voice or narration: ${voice}.` : "",
      directorNotes ? `Direction: ${directorNotes}.` : "",
      `Avoid: ${negative || "flicker, identity drift, broken anatomy, bad hands, blurry face, random artifacts, cheap CGI look"}.`,
    ]
      .filter(Boolean)
      .join(" ");

    const shortPrompt = [
      `${subject || "A cinematic subject"} in ${scene || this.form.environment.toLowerCase()}`,
      `${action || "moving naturally"}`,
      `${this.form.style.toLowerCase()}`,
      `${this.form.lighting.toLowerCase()}`,
      `${this.form.cameraMovement.toLowerCase()}`,
      `${this.form.lens.toLowerCase()}`,
      `${this.form.mood.toLowerCase()} mood`,
      `${this.form.aspectRatio}`,
      `${this.form.duration}`,
    ].join(", ");

    const cameraNotes = [
      `Use ${this.form.cameraAngle.toLowerCase()} with ${this.form.cameraMovement.toLowerCase()}.`,
      `Lens treatment: ${this.form.lens}.`,
      `Keep motion ${this.form.pacing.toLowerCase()}.`,
      `Maintain stable framing, cinematic realism, natural depth, clean focus control, and smooth subject tracking.`,
      `Include an opening visual hook, then escalate into stronger subject emphasis by the middle beat.`,
      `Avoid random camera jitter unless intentionally stylistic.`,
    ].join(" ");

    const sceneBreakdown = [
      `Scene 1: Hook the viewer immediately with ${openingHook.toLowerCase()} using ${this.form.cameraAngle.toLowerCase()} and strong atmosphere.`,
      `Scene 2: Establish the world with ${scene || this.form.environment.toLowerCase()} and visible cinematic depth.`,
      `Scene 3: Focus on ${subject || "the main subject"} showing ${action || "natural movement"} with stronger emotional emphasis.`,
      `Scene 4: Add detail shots that highlight ${details || "texture, lighting, and story elements"}.`,
      `Scene 5: End with a visually memorable closing frame that matches the ${this.form.mood.toLowerCase()} tone and supports the video goal.`,
    ].join(" ");

    const negativePrompt = [
      "Avoid: low-resolution output, blurry face, distorted anatomy, extra fingers, broken hands, warped limbs, flickering objects, unstable motion, ugly background details, random artifacts, overexposed highlights, oversaturated skin, text glitches, poor lip sync, cheap CGI look, duplicate objects, inconsistent subject identity",
      negative ? `, ${negative}` : "",
    ].join("");

    const voiceoverStarter = voice
      ? voice
      : `Write a short ${this.form.mood.toLowerCase()} voiceover that matches a ${this.form.style.toLowerCase()} video about ${
          subject || "the main subject"
        } for ${this.form.platform}.`;

    const promptStrategy = [
      `Best use case: ${this.form.goal} for ${this.form.platform}.`,
      `Why this prompt is stronger: it defines subject, environment, action, camera language, pacing, mood, and negative controls in one structure.`,
      `For even better output, keep subject identity consistent across shots and avoid changing too many visual ideas in one scene.`,
    ].join(" ");

    this.generated = {
      masterPrompt: master,
      toolReadyPrompt,
      shortPrompt,
      cameraNotes,
      sceneBreakdown,
      negativePrompt,
      voiceoverStarter,
      promptStrategy,
    };

    this.copiedKey.set(null);
    this.savePromptToHistory();
    this.focusGeneratedOutput();
  }

  fillExample(type: ExampleType): void {
    this.selectedDemo.set(type);
    this.appliedTemplateId.set(null);

    if (type === "cinematic") {
      this.form = {
        subject:
          "a young traveler in a long coat walking through a neon-lit Tokyo street at night",
        goal: "Cinematic scene",
        platform: "YouTube Shorts",
        style: "Ultra realistic cinematic",
        duration: "15 seconds",
        aspectRatio: "9:16 vertical",
        audience: "cinematic lovers, travel viewers, visual storytelling fans",
        action:
          "walking slowly through light rain while looking up at the glowing signs",
        scene:
          "wet road reflections, drifting mist, glowing shop signs, distant traffic blur, layered city depth",
        environment: "Rainy city",
        lighting: "Rain-reflected night lighting",
        mood: "Mysterious",
        colorTone: "Teal and orange",
        cameraAngle: "Wide establishing shot",
        cameraMovement: "Slow dolly-in",
        lens: "Anamorphic cinematic lens",
        pacing: "Slow and atmospheric",
        details:
          "raindrops on coat fabric, detailed reflections, subtle breath in cold air, realistic skin and eye detail",
        voice: "Every city hides a moment that feels like a movie.",
        sound: "ambient rain, distant traffic, soft cinematic synth",
        textOverlay: "A city that never stops glowing",
        negative: "cartoon look, unrealistic rain physics, bad face symmetry",
        directorNotes:
          "start wide, move into medium close-up, preserve realism and premium filmic mood",
      };
    }

    if (type === "reel") {
      this.form = {
        subject: "a confident creator getting ready for the day with fast transitions",
        goal: "Reel / Shorts content",
        platform: "Instagram Reels",
        style: "High-energy social ad",
        duration: "10 seconds",
        aspectRatio: "9:16 vertical",
        audience: "young social media users and lifestyle viewers",
        action: "switching outfits, grabbing phone, stepping out with confidence",
        scene:
          "modern apartment, mirror transitions, clean desk, stylish hallway exit",
        environment: "Luxury interior",
        lighting: "Soft natural daylight",
        mood: "Energetic",
        colorTone: "Vibrant social media palette",
        cameraAngle: "Eye-level medium shot",
        cameraMovement: "Fast energetic motion tracking",
        lens: "35mm cinematic lens",
        pacing: "Fast social-media pacing",
        details:
          "snap transitions, clean fashion styling, bright highlights, confident expressions",
        voice: "Get ready to own the day.",
        sound: "upbeat trendy beat with fast whoosh transitions",
        textOverlay: "Morning glow-up",
        negative: "awkward transitions, bad hands, messy face details",
        directorNotes: "make every frame scroll-stopping and highly polished",
      };
    }

    if (type === "product") {
      this.form = {
        subject: "a premium smartwatch rotating on a luxury display pedestal",
        goal: "Product advertisement",
        platform: "Facebook Ads",
        style: "Luxury ad film",
        duration: "15 seconds",
        aspectRatio: "1:1 square",
        audience: "tech buyers, premium lifestyle shoppers",
        action:
          "slow product reveal, close-up on screen, strap detail, elegant wrist fit shot",
        scene:
          "dark premium studio background with floating light streaks and soft reflections",
        environment: "Studio setup",
        lighting: "Luxury commercial lighting",
        mood: "Luxury",
        colorTone: "Rich luxury gold",
        cameraAngle: "Macro detail shot",
        cameraMovement: "Orbit around subject",
        lens: "Macro product lens",
        pacing: "Luxury slow-motion feel",
        details:
          "polished metal edges, glowing display, premium texture, controlled reflections",
        voice: "Precision, elegance, and intelligence on your wrist.",
        sound: "deep premium hit, soft tech ambience, elegant rise",
        textOverlay: "Designed to move with you",
        negative: "plastic look, weak reflections, low detail screen",
        directorNotes:
          "keep every shot premium, minimal, elegant, and conversion-focused",
      };
    }

    if (type === "music") {
      this.form = {
        subject:
          "a singer performing under neon stage lights with dancers moving in slow motion",
        goal: "Music video",
        platform: "YouTube",
        style: "Dreamy soft focus",
        duration: "30 seconds",
        aspectRatio: "16:9 landscape",
        audience: "music lovers and visual art fans",
        action:
          "singing emotionally while dancers move through haze and colored backlight",
        scene:
          "stage haze, glowing backlights, reflective floor, soft floating particles",
        environment: "Night club / stage",
        lighting: "Neon lighting",
        mood: "Emotional",
        colorTone: "Soft pastel",
        cameraAngle: "Close-up portrait shot",
        cameraMovement: "Steadicam walk-through",
        lens: "85mm portrait compression",
        pacing: "Emotional storytelling tempo",
        details:
          "soft haze, glowing edges, expressive eyes, rhythmic slow-motion moments",
        voice: "Let the music say what words cannot.",
        sound: "emotional synth-pop with layered reverb",
        textOverlay: "",
        negative: "flat stage lighting, awkward dance pose, bad face details",
        directorNotes:
          "blend intimacy and scale, keep the emotional performance authentic",
      };
    }

    this.markDirty();
    this.generatePrompt();
  }

  toggleSection(section: "core" | "look" | "camera" | "advanced"): void {
    if (section === "core") this.sectionCoreOpen.update((v) => !v);
    if (section === "look") this.sectionLookOpen.update((v) => !v);
    if (section === "camera") this.sectionCameraOpen.update((v) => !v);
    if (section === "advanced") this.sectionAdvancedOpen.update((v) => !v);
  }

  expandAllSections(): void {
    this.sectionCoreOpen.set(true);
    this.sectionLookOpen.set(true);
    this.sectionCameraOpen.set(true);
    this.sectionAdvancedOpen.set(true);
  }

  collapseAllSections(): void {
    this.sectionCoreOpen.set(false);
    this.sectionLookOpen.set(false);
    this.sectionCameraOpen.set(false);
    this.sectionAdvancedOpen.set(false);
  }

  openBuilderModal(): void {
    this.builderModalOpen.set(true);

    if (typeof window !== "undefined") {
      window.setTimeout(() => {
        this.builderSubjectInputRef?.nativeElement?.focus();
      }, 50);
    }
  }

  closeBuilderModal(): void {
    if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.builderModalOpen.set(false);
  }

  generatePromptAndFocus(): void {
    this.generatePrompt();
  }

  generateFromBuilder(): void {
    this.generatePrompt();
    this.closeBuilderModal();
  }

  scrollTemplateRow(direction: -1 | 1): void {
    const el = this.builderModalOpen()
      ? this.builderTemplateScrollerRef?.nativeElement
      : this.templateScrollerRef?.nativeElement;
    if (!el) return;

    const amount = Math.max(260, el.clientWidth * 0.86);
    el.scrollBy({
      left: direction * amount,
      behavior: "smooth",
    });
  }

  scoreLabel(): string {
    const score = this.promptScore();
    if (score >= 75) return "Strong prompt setup";
    if (score >= 45) return "Good start — add more detail";
    return "Basic prompt — needs more direction";
  }

  scoreHint(): string {
    const score = this.promptScore();
    if (score >= 75) {
      return "You already have enough detail for richer and more consistent outputs.";
    }
    if (score >= 45) {
      return "Add scene texture, negative prompts, and director notes to improve the result.";
    }
    return "Add subject, scene, action, details, and negative prompts for stronger video generation.";
  }

  isFilled(value: string): boolean {
    return this.clean(value).length > 0;
  }

  async copyText(key: string, value: string): Promise<void> {
    if (!value) return;

    try {
      await navigator.clipboard.writeText(value);
      this.showCopiedState(key);
    } catch {
      // no-op
    }
  }

  async copyAll(): Promise<void> {
    const full = [
      "MASTER PROMPT",
      this.generated.masterPrompt,
      "",
      "TOOL-READY PROMPT",
      this.generated.toolReadyPrompt,
      "",
      "SHORT PROMPT",
      this.generated.shortPrompt,
      "",
      "CAMERA + MOTION NOTES",
      this.generated.cameraNotes,
      "",
      "SCENE BREAKDOWN",
      this.generated.sceneBreakdown,
      "",
      "NEGATIVE PROMPT",
      this.generated.negativePrompt,
      "",
      "VOICEOVER STARTER",
      this.generated.voiceoverStarter,
      "",
      "PROMPT STRATEGY",
      this.generated.promptStrategy,
    ].join("\n");

    if (!full.trim()) return;

    try {
      await navigator.clipboard.writeText(full);
      this.showCopiedState("all");
    } catch {
      // no-op
    }
  }

  resetForm(): void {
    this.form = this.getDefaultForm();

    this.generated = {
      masterPrompt: "",
      toolReadyPrompt: "",
      shortPrompt: "",
      cameraNotes: "",
      sceneBreakdown: "",
      negativePrompt: "",
      voiceoverStarter: "",
      promptStrategy: "",
    };

    this.copiedKey.set(null);
    this.selectedDemo.set(null);
    this.appliedTemplateId.set(null);
    this.selectedChip.set("scene");
    this.selectedOutputTab.set("all");

    this.sectionCoreOpen.set(true);
    this.sectionLookOpen.set(false);
    this.sectionCameraOpen.set(false);
    this.sectionAdvancedOpen.set(false);

    this.strengthOpen.set(false);
    this.guideOpen.set(false);
    this.modesOpen.set(false);
    this.infoModalOpen.set(false);
  }

  ngOnDestroy(): void {
    if (this.copyTimer) clearTimeout(this.copyTimer);
  }

  useHistoryItem(item: SavedPromptHistoryItem): void {
    this.generated.masterPrompt = item.masterPrompt;
    this.generated.toolReadyPrompt = item.toolPrompt;
    this.selectedOutputTab.set("all");
    this.copiedKey.set(null);
    this.focusGeneratedOutput();
  }

  removeHistoryItem(id: string): void {
    this.promptHistory.set(this.promptHistory().filter((item) => item.id !== id));
    this.persistPromptHistory();
  }

  clearPromptHistory(): void {
    this.promptHistory.set([]);
    this.persistPromptHistory();
  }

  private showCopiedState(key: string): void {
    this.copiedKey.set(key);

    if (this.copyTimer) clearTimeout(this.copyTimer);

    this.copyTimer = setTimeout(() => this.copiedKey.set(null), 1800);
  }

  private clean(value: string): string {
    return (value || "").trim();
  }

  private loadPromptHistory(): void {
    if (typeof localStorage === "undefined") return;

    try {
      const raw = localStorage.getItem(this.historyStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        this.promptHistory.set(parsed.slice(0, 5));
      }
    } catch {
      this.promptHistory.set([]);
    }
  }

  private persistPromptHistory(): void {
    if (typeof localStorage === "undefined") return;

    try {
      localStorage.setItem(this.historyStorageKey, JSON.stringify(this.promptHistory().slice(0, 5)));
    } catch {
      // no-op
    }
  }

  private savePromptToHistory(): void {
    if (!this.generated.masterPrompt.trim()) return;

    const item: SavedPromptHistoryItem = {
      id: `${Date.now()}`,
      title: this.clean(this.form.goal) || "Video prompt",
      summary: `${this.form.style} • ${this.form.platform} • ${this.form.duration}`,
      subject: this.clean(this.form.subject) || "Untitled subject",
      platform: this.form.platform,
      style: this.form.style,
      generatedAt: new Date().toISOString(),
      masterPrompt: this.generated.masterPrompt,
      toolPrompt: this.generated.toolReadyPrompt,
    };

    const next = [item, ...this.promptHistory()].slice(0, 5);
    this.promptHistory.set(next);
    this.persistPromptHistory();
  }

  private getShotIntent(): string {
    return `${this.form.cameraAngle}, ${this.form.cameraMovement}, ${this.form.lens}, ${this.form.pacing.toLowerCase()}`;
  }

  private getMotionIntent(): string {
    return `Use believable subject motion, smooth transitions, stable identity, and visual continuity that fits ${this.form.goal.toLowerCase()}`;
  }

  private getPlatformIntent(): string {
    const platform = this.form.platform.toLowerCase();
    if (platform.includes("short") || platform.includes("reel") || platform.includes("tiktok")) {
      return "Hook early, keep visuals punchy, and make each second scroll-stopping";
    }
    if (platform.includes("ad") || platform.includes("website")) {
      return "Prioritize product clarity, conversion focus, and premium framing";
    }
    return "Balance cinematic quality, story clarity, and strong viewer retention";
  }

  private buildOpeningHook(subject: string, scene: string, action: string): string {
    if (subject && action) {
      return `open with ${subject} ${action}`;
    }
    if (subject && scene) {
      return `open with ${subject} inside ${scene}`;
    }
    return "open with a visually striking first frame that instantly establishes the mood";
  }

  private focusGeneratedOutput(): void {
    const el = this.outputHeroRef?.nativeElement;
    if (!el || typeof window === "undefined") return;

    const scrollToOutput = () => {
      el.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    };

    requestAnimationFrame(scrollToOutput);
    window.setTimeout(scrollToOutput, 180);
  }

  private getDefaultForm(): VideoPromptForm {
    return {
      subject: "",
      goal: "Cinematic scene",
      platform: "General / Multi-platform",
      style: "Ultra realistic cinematic",
      duration: "15 seconds",
      aspectRatio: "9:16 vertical",
      audience: "",
      action: "",
      scene: "",
      environment: "Urban street",
      lighting: "Blue-hour cinematic glow",
      mood: "Inspirational",
      colorTone: "Warm cinematic",
      cameraAngle: "Wide establishing shot",
      cameraMovement: "Slow dolly-in",
      lens: "35mm cinematic lens",
      pacing: "Balanced cinematic rhythm",
      details: "",
      voice: "",
      sound: "",
      textOverlay: "",
      negative: "",
      directorNotes: "",
    };
  }
}
