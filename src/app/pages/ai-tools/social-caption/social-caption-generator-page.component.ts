import { CommonModule, ViewportScroller } from "@angular/common";
import { Component, inject,ViewEncapsulation } from "@angular/core";
import { FormsModule } from "@angular/forms";

@Component({
  selector: "app-social-caption-generator-page",
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: "./social-caption-generator-page.component.html",
  styleUrls: ["./social-caption-generator-page.component.scss"],
  encapsulation: ViewEncapsulation.None
})
export class SocialCaptionGeneratorPageComponent {
  private scroller = inject(ViewportScroller);

  platforms = [
    "Instagram",
    "LinkedIn",
    "X / Twitter",
    "Facebook",
    "TikTok",
    "YouTube",
    "Pinterest",
    "Threads",
  ];

  tones = [
    "Professional",
    "Friendly",
    "Bold",
    "Luxury",
    "Casual",
    "Motivational",
    "Witty",
    "Educational",
  ];

  goals = [
    "Engagement",
    "Awareness",
    "Clicks",
    "Sales",
    "Leads",
    "Shares",
    "Community",
  ];

  lengths = ["Short", "Medium", "Long"];

  selectedPlatform = "Instagram";
  selectedTone = "Professional";
  selectedGoal = "Engagement";
  selectedLength = "Medium";

  audience = "";
  topic = "";
  keywords = "";
  cta = "";

  generatedCaption = `Your generated social caption will appear here.

Choose a platform, tone, goal, and add your topic to generate a polished caption.`;

  generatedHooks: string[] = [
    "Want better content results without wasting hours?",
    "Most people overcomplicate social media — here’s a smarter way.",
    "This small change can improve your post performance fast.",
  ];

  generatedCtas: string[] = [
    "Try it now",
    "Save this post for later",
    "Comment your thoughts below",
  ];

  generatedHashtags: string[] = [
    "#SocialMedia",
    "#ContentCreation",
    "#AITools",
    "#CaptionIdeas",
    "#MarketingTips",
    "#SmartUtilitiesAI",
  ];

  copiedGenerated = false;
  copiedHooks = false;
  copiedCtas = false;
  copiedHashtags = false;

  scrollToGenerator(): void {
    this.scroller.scrollToAnchor("generatorSection");
  }

  loadDemo(): void {
    this.selectedPlatform = "LinkedIn";
    this.selectedTone = "Professional";
    this.selectedGoal = "Leads";
    this.selectedLength = "Medium";
    this.audience = "creators, founders, marketers";
    this.topic =
      "Introducing SmartUtilitiesAI, a premium collection of AI-powered productivity tools that help people create faster, work smarter, and stay privacy-first.";
    this.keywords = "AI tools, productivity, privacy-first, creators, marketing";
    this.cta = "Explore SmartUtilitiesAI today";
    this.generateContent();
  }

  generateContent(): void {
    const topic = this.topic?.trim() || "your content idea";
    const audience = this.audience?.trim() || "your audience";
    const keywords = this.keywords?.trim() || "your main keywords";
    const cta = this.cta?.trim() || "Try it now";

    const intro = this.getIntro();
    const body = this.getBody(topic, audience, keywords);
    const ending = this.getEnding(cta);

    this.generatedCaption = `${intro}

${body}

${ending}`;

    this.generatedHooks = this.getHooks(topic);
    this.generatedCtas = this.getCtas(cta);
    this.generatedHashtags = this.getHashtags(keywords);

    this.resetCopyStates();
  }

  resetForm(): void {
    this.selectedPlatform = "Instagram";
    this.selectedTone = "Professional";
    this.selectedGoal = "Engagement";
    this.selectedLength = "Medium";
    this.audience = "";
    this.topic = "";
    this.keywords = "";
    this.cta = "";

    this.generatedCaption = `Your generated social caption will appear here.

Choose a platform, tone, goal, and add your topic to generate a polished caption.`;

    this.generatedHooks = [
      "Want better content results without wasting hours?",
      "Most people overcomplicate social media — here’s a smarter way.",
      "This small change can improve your post performance fast.",
    ];

    this.generatedCtas = [
      "Try it now",
      "Save this post for later",
      "Comment your thoughts below",
    ];

    this.generatedHashtags = [
      "#SocialMedia",
      "#ContentCreation",
      "#AITools",
      "#CaptionIdeas",
      "#MarketingTips",
      "#SmartUtilitiesAI",
    ];

    this.resetCopyStates();
  }

  private getIntro(): string {
    const platformMap: Record<string, string> = {
      "Instagram": `✨ ${this.topic || "Here’s something worth sharing"} that can help people create smarter and stand out online.`,
      "LinkedIn": `In a crowded digital space, smart content wins attention — and that’s exactly why ${this.topic || "this idea"} matters.`,
      "X / Twitter": `${this.topic || "This"} is more useful than most people realize.`,
      "Facebook": `Here’s something practical, helpful, and worth sharing with your community.`,
      "TikTok": `Stop scrolling — this can seriously level up your content game.`,
      "YouTube": `If you're building better content, this is something you should know.`,
      "Pinterest": `Save this idea for later — it can make content creation much easier.`,
      "Threads": `Honestly, more people should be talking about this.`,
    };

    return platformMap[this.selectedPlatform] || platformMap["Instagram"];
  }

  private getBody(topic: string, audience: string, keywords: string): string {
    const tonePrefixMap: Record<string, string> = {
      "Professional": `Designed for ${audience}, this helps simplify the process and create stronger content outcomes.`,
      "Friendly": `If you're part of ${audience}, this can make your work much easier and faster.`,
      "Bold": `Most people are still doing this the hard way. ${topic} changes that.`,
      "Luxury": `A refined way to create more polished, high-impact content with less friction.`,
      "Casual": `Super useful, easy to use, and actually saves time.`,
      "Motivational": `The right tools can turn simple ideas into real momentum.`,
      "Witty": `Because spending hours on captions is not the dream.`,
      "Educational": `This is especially useful for understanding how better structure improves post performance.`,
    };

    const goalLineMap: Record<string, string> = {
      "Engagement": `It is built to spark conversation, reactions, and meaningful interaction.`,
      "Awareness": `It helps present your message clearly so more people notice and remember it.`,
      "Clicks": `It is structured to make people curious enough to tap and explore more.`,
      "Sales": `It helps position the value clearly so the next step feels natural.`,
      "Leads": `It supports trust-building and encourages the right audience to take action.`,
      "Shares": `It is crafted to feel useful, relatable, and easy to share.`,
      "Community": `It helps start genuine conversations and build stronger audience connection.`,
    };

    const lengthMap: Record<string, string> = {
      "Short": `Main focus: ${topic}. Keywords: ${keywords}.`,
      "Medium": `Main focus: ${topic}. Key themes include ${keywords}. This makes the content more relevant, discoverable, and useful for the intended audience.`,
      "Long": `Main focus: ${topic}. Key themes include ${keywords}. A strong post should combine clarity, emotion, relevance, and a simple next step. This format helps creators, brands, and professionals communicate with more confidence while keeping the message clear and action-oriented.`,
    };

    return `${tonePrefixMap[this.selectedTone] || ""}
${goalLineMap[this.selectedGoal] || ""}
${lengthMap[this.selectedLength] || ""}`.trim();
  }

  private getEnding(cta: string): string {
    return `${cta} 🚀

What do you think — would you use something like this?

#SmartUtilitiesAI`;
  }

  private getHooks(topic: string): string[] {
    return [
      `Still struggling to write the perfect caption for ${topic}?`,
      `This might be the easiest way to create better social posts.`,
      `Want content that feels smarter, faster, and more polished?`,
      `Most captions get ignored. Here’s how to stand out.`,
      `One good post can create big momentum — start here.`,
    ];
  }

  private getCtas(cta: string): string[] {
    return [
      cta,
      "Save this for your next post",
      "Share this with someone who creates content",
      "Comment your favorite platform below",
      "Try this in your next campaign",
    ];
  }

  private getHashtags(keywords: string): string[] {
    const cleaned = keywords
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, 6)
      .map((x) => "#" + x.replace(/\s+/g, ""));

    return [
      "#SmartUtilitiesAI",
      "#SocialMediaTips",
      "#ContentCreator",
      "#CaptionGenerator",
      "#AITools",
      "#DigitalMarketing",
      ...cleaned,
    ].slice(0, 12);
  }

  async copyGenerated(): Promise<void> {
    await navigator.clipboard.writeText(this.generatedCaption);
    this.copiedGenerated = true;
    setTimeout(() => (this.copiedGenerated = false), 1800);
  }

  async copyHooks(): Promise<void> {
    await navigator.clipboard.writeText(this.generatedHooks.join("\n"));
    this.copiedHooks = true;
    setTimeout(() => (this.copiedHooks = false), 1800);
  }

  async copyCtas(): Promise<void> {
    await navigator.clipboard.writeText(this.generatedCtas.join("\n"));
    this.copiedCtas = true;
    setTimeout(() => (this.copiedCtas = false), 1800);
  }

  async copyHashtags(): Promise<void> {
    await navigator.clipboard.writeText(this.generatedHashtags.join(" "));
    this.copiedHashtags = true;
    setTimeout(() => (this.copiedHashtags = false), 1800);
  }

  private resetCopyStates(): void {
    this.copiedGenerated = false;
    this.copiedHooks = false;
    this.copiedCtas = false;
    this.copiedHashtags = false;
  }
}