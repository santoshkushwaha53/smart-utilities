import { CommonModule } from "@angular/common";
import { Component, computed, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";

type PromptUseCase =
  | "poster"
  | "thumbnail"
  | "portrait"
  | "logo"
  | "social"
  | "festival"
  | "product"
  | "cinematic"
  | "branding"
  | "fantasy";

type PromptTool =
  | "midjourney"
  | "dalle"
  | "flux"
  | "stable-diffusion"
  | "leonardo"
  | "ideogram"
  | "firefly"
  | "generic";

@Component({
  selector: "app-image-prompt-generator-page",
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./image-prompt-generator.page.html",
  styleUrls: ["./image-prompt-generator.page.scss"],
})
export class ImagePromptGeneratorPage {
  readonly tools = [
    { id: "generic", label: "Generic AI", emoji: "✨" },
    { id: "midjourney", label: "Midjourney", emoji: "🎨" },
    { id: "dalle", label: "DALL·E", emoji: "🧠" },
    { id: "flux", label: "FLUX", emoji: "⚡" },
    { id: "stable-diffusion", label: "Stable Diffusion", emoji: "🖌️" },
    { id: "leonardo", label: "Leonardo", emoji: "🚀" },
    { id: "ideogram", label: "Ideogram", emoji: "🔤" },
    { id: "firefly", label: "Firefly", emoji: "🔥" },
  ] as const;

  readonly useCases: { id: PromptUseCase; label: string; emoji: string }[] = [
    { id: "poster", label: "Poster", emoji: "🪧" },
    { id: "thumbnail", label: "Thumbnail", emoji: "▶️" },
    { id: "portrait", label: "Portrait", emoji: "🧑" },
    { id: "logo", label: "Logo", emoji: "🔰" },
    { id: "social", label: "Social", emoji: "📱" },
    { id: "festival", label: "Festival", emoji: "🎉" },
    { id: "product", label: "Product", emoji: "📦" },
    { id: "cinematic", label: "Cinematic", emoji: "🎬" },
    { id: "branding", label: "Branding", emoji: "🏷️" },
    { id: "fantasy", label: "Fantasy", emoji: "🐉" },
  ];

  readonly artStyles = [
    "Photorealistic",
    "Cinematic",
    "3D Render",
    "Minimalist",
    "Flat Illustration",
    "Luxury Editorial",
    "Anime",
    "Fantasy",
    "Watercolor",
    "Oil Painting",
    "Vector Art",
    "Paper Cut",
    "Isometric",
    "Neon Futuristic",
    "Indian Festive",
  ];

  readonly lightingStyles = [
    "Soft studio light",
    "Golden hour",
    "Dramatic rim light",
    "Moody low light",
    "Bright daylight",
    "Neon glow",
    "Volumetric light rays",
    "Warm festive lights",
    "Cinematic backlight",
  ];

  readonly cameraStyles = [
    "Close-up",
    "Wide angle",
    "Eye-level shot",
    "Top-down shot",
    "Macro detail shot",
    "Portrait lens",
    "Ultra-detailed product shot",
    "Front-facing composition",
    "Hero shot",
  ];

  readonly moods = [
    "Elegant",
    "Bold",
    "Premium",
    "Vibrant",
    "Dreamy",
    "Luxurious",
    "Festive",
    "Modern",
    "Minimal",
    "Epic",
    "Warm",
    "Playful",
  ];

  readonly aspectRatios = ["1:1", "16:9", "9:16", "4:5", "3:2", "2:3", "21:9"];
  readonly qualityLevels = ["Standard", "High", "Ultra"];
  readonly detailLevels = ["Clean", "Detailed", "Highly detailed", "Extreme detail"];

  selectedTool = signal<PromptTool>("generic");
  selectedUseCase = signal<PromptUseCase>("poster");

  subject = signal("");
  concept = signal("");
  background = signal("");
  colorPalette = signal("");
  textOverlay = signal("");
  brandKeywords = signal("");
  composition = signal("");
  extraDetails = signal("");

  artStyle = signal("Photorealistic");
  lighting = signal("Soft studio light");
  camera = signal("Hero shot");
  mood = signal("Premium");
  aspectRatio = signal("1:1");
  quality = signal("High");
  detailLevel = signal("Highly detailed");

  includeNegative = signal(true);
  copiedState = signal<"main" | "negative" | null>(null);

  negativeItems = signal<string[]>([
    "blurry",
    "low quality",
    "extra fingers",
    "deformed hands",
    "bad anatomy",
    "cropped subject",
    "distorted face",
    "watermark",
    "text artifacts",
    "logo distortion",
  ]);

  quickStyles = [
    "luxury gold accents",
    "clean premium layout",
    "ultra sharp details",
    "soft shadows",
    "high contrast",
    "studio composition",
    "rich textures",
    "Indian festive vibe",
    "minimal background",
    "professional advertising look",
  ];

  promptText = computed(() => {
    const parts = [
      this.subject()?.trim(),
      this.concept()?.trim(),
      this.buildUseCaseLine(),
      this.artStyle()?.trim(),
      this.lighting()?.trim(),
      this.camera()?.trim(),
      this.mood()?.trim(),
      this.composition()?.trim(),
      this.background()?.trim() ? `background: ${this.background().trim()}` : "",
      this.colorPalette()?.trim() ? `color palette: ${this.colorPalette().trim()}` : "",
      this.textOverlay()?.trim() ? `text area reserved for: ${this.textOverlay().trim()}` : "",
      this.brandKeywords()?.trim() ? `brand feel: ${this.brandKeywords().trim()}` : "",
      this.extraDetails()?.trim(),
      `${this.detailLevel()}, ${this.quality().toLowerCase()} quality, aspect ratio ${this.aspectRatio()}`,
      this.getToolHint(),
    ].filter(Boolean);

    return parts.join(", ");
  });

  negativePrompt = computed(() => {
    if (!this.includeNegative()) return "";
    return this.negativeItems().join(", ");
  });

  toolTips = computed(() => {
    switch (this.selectedTool()) {
      case "midjourney":
        return "Best for cinematic, artistic, stylized scenes with strong composition and visual drama.";
      case "dalle":
        return "Best with clear natural language prompts, strong subject clarity, and direct descriptions.";
      case "flux":
        return "Great for realism, clean details, and high prompt accuracy.";
      case "stable-diffusion":
        return "Usually works better with detailed structured prompts and a strong negative prompt.";
      case "leonardo":
        return "Good for premium renders, stylized artwork, product scenes, and creative visuals.";
      case "ideogram":
        return "Useful for poster-like, typography-friendly, and branding visuals.";
      case "firefly":
        return "Good for commercial-style artwork, marketing visuals, and brand-safe creative output.";
      default:
        return "Use clear subject + style + mood + composition for the best image result.";
    }
  });

  private buildUseCaseLine(): string {
    const map: Record<PromptUseCase, string> = {
      poster: "professional poster design",
      thumbnail: "high-click thumbnail visual",
      portrait: "premium portrait composition",
      logo: "clean logo concept design",
      social: "social media creative visual",
      festival: "Indian festival themed creative artwork",
      product: "commercial product advertising visual",
      cinematic: "cinematic storytelling frame",
      branding: "premium branded marketing visual",
      fantasy: "fantasy concept art scene",
    };
    return map[this.selectedUseCase()];
  }

  private getToolHint(): string {
    switch (this.selectedTool()) {
      case "midjourney":
        return "stylized composition, visually striking, artistic framing";
      case "dalle":
        return "clear subject separation, clean visual storytelling";
      case "flux":
        return "high realism, crisp details, excellent prompt adherence";
      case "stable-diffusion":
        return "well-defined subject, detailed environment, clean render";
      case "leonardo":
        return "polished creative output, premium rendering";
      case "ideogram":
        return "text-friendly composition, poster-ready layout";
      case "firefly":
        return "brand-ready commercial aesthetic, professional balance";
      default:
        return "studio-quality result, clean professional output";
    }
  }

  applyQuickStyle(value: string): void {
    const current = this.extraDetails().trim();
    this.extraDetails.set(current ? `${current}, ${value}` : value);
  }

  removeNegative(item: string): void {
    this.negativeItems.set(this.negativeItems().filter(x => x !== item));
  }

  addNegative(input: HTMLInputElement): void {
    const value = input.value.trim();
    if (!value) return;
    if (!this.negativeItems().includes(value)) {
      this.negativeItems.set([...this.negativeItems(), value]);
    }
    input.value = "";
  }

  async copyPrompt(type: "main" | "negative"): Promise<void> {
    const value = type === "main" ? this.promptText() : this.negativePrompt();
    if (!value?.trim()) return;

    try {
      await navigator.clipboard.writeText(value);
      this.copiedState.set(type);
      window.setTimeout(() => this.copiedState.set(null), 1600);
    } catch {
      this.copiedState.set(null);
    }
  }

  fillDemo(useCase: PromptUseCase): void {
    this.selectedUseCase.set(useCase);

    if (useCase === "festival") {
      this.subject.set("grand Diwali greeting visual with elegant diyas and festive decor");
      this.concept.set("premium Indian festive social media artwork for modern audiences");
      this.background.set("soft bokeh lights, rangoli floor details, glowing lamps");
      this.colorPalette.set("deep navy, saffron, gold, warm amber");
      this.textOverlay.set("Happy Diwali");
      this.brandKeywords.set("premium, elegant, festive, trustworthy");
      this.composition.set("centered hero composition with strong focal glow");
      this.extraDetails.set("ornamental details, festive sparkle, luxury celebration atmosphere");
      this.artStyle.set("Indian Festive");
      this.lighting.set("Warm festive lights");
      this.camera.set("Front-facing composition");
      this.mood.set("Festive");
      this.aspectRatio.set("1:1");
      return;
    }

    if (useCase === "thumbnail") {
      this.subject.set("bold tech creator thumbnail with expressive face and glowing UI elements");
      this.concept.set("high CTR YouTube cover visual for AI tools content");
      this.background.set("blurred futuristic studio with subtle neon panels");
      this.colorPalette.set("electric blue, violet, white, black");
      this.textOverlay.set("Top AI Tools");
      this.brandKeywords.set("bold, modern, high-energy");
      this.composition.set("large face on one side, strong empty text space on the other");
      this.extraDetails.set("sharp contrast, thumbnail readability, engaging visual tension");
      this.artStyle.set("Cinematic");
      this.lighting.set("Neon glow");
      this.camera.set("Close-up");
      this.mood.set("Bold");
      this.aspectRatio.set("16:9");
      return;
    }

    this.subject.set("luxury product poster for a premium skincare bottle");
    this.concept.set("commercial advertising image with refined design language");
    this.background.set("soft gradient studio backdrop with subtle reflections");
    this.colorPalette.set("ivory, gold, champagne beige");
    this.textOverlay.set("Glow Serum");
    this.brandKeywords.set("luxury, clean, premium, elegant");
    this.composition.set("center hero product shot with balanced whitespace");
    this.extraDetails.set("soft reflections, premium packaging texture, ad-ready composition");
    this.artStyle.set("Photorealistic");
    this.lighting.set("Soft studio light");
    this.camera.set("Ultra-detailed product shot");
    this.mood.set("Luxurious");
    this.aspectRatio.set("4:5");
  }
}