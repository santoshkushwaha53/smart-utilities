import { CommonModule, DOCUMENT } from '@angular/common';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  Inject,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

type AiCategory =
  | 'writing'
  | 'coding'
  | 'images'
  | 'video'
  | 'research'
  | 'presentations'
  | 'study'
  | 'resume'
  | 'marketing'
  | 'business'
  | 'audio'
  | 'automation';

type UserType =
  | 'student'
  | 'developer'
  | 'creator'
  | 'freelancer'
  | 'business'
  | 'jobseeker'
  | 'casual';

type Priority =
  | 'quality'
  | 'affordable'
  | 'free'
  | 'beginner'
  | 'speed'
  | 'privacy'
  | 'professional';

type OutputType =
  | 'text'
  | 'image'
  | 'video'
  | 'code'
  | 'slides'
  | 'spreadsheet'
  | 'voice'
  | 'mixed';

type Budget = 'free' | 'low' | 'premium';

type CompareTab = 'all' | 'writing' | 'coding' | 'design' | 'research' | 'business';

interface AiTool {
  id: string;
  name: string;
  emoji: string;
  tagline: string;
  badge?: string;
  website?: string;
  categories: string[];
  userTypes: string[];
  priorities: string[];
  outputs?: string[];
  bestFor: string[];
  useCases: string[];
  freePlan: boolean;
  beginnerFriendly: boolean;
  privacyFriendly: boolean;
  priceLabel: string;
  qualityScore: number;
  easeScore: number;
  speedScore: number;
  valueScore: number;
  description: string;
}

interface AiToolMatch extends AiTool {
  matchScore: number;
  reasons: string[];
}

@Component({
  selector: 'app-ai-tool-finder-page',
  standalone: true,
  imports: [CommonModule, HttpClientModule],
  templateUrl: './ai-tool-finder.page.html',
  styleUrls: ['./ai-tool-finder.page.scss'],
})
export class AiToolFinderPageComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);

  constructor(@Inject(DOCUMENT) private document: Document) {}

  readonly categories = [
    { key: 'writing', label: 'Write Content', emoji: '✍️' },
    { key: 'images', label: 'Generate Images', emoji: '🎨' },
    { key: 'video', label: 'Make Videos', emoji: '🎬' },
    { key: 'coding', label: 'Coding / Debugging', emoji: '💻' },
    { key: 'research', label: 'Research / Summaries', emoji: '🔎' },
    { key: 'presentations', label: 'Presentations', emoji: '📊' },
    { key: 'study', label: 'Study / Homework', emoji: '📚' },
    { key: 'resume', label: 'Resume / Job Help', emoji: '🧾' },
    { key: 'marketing', label: 'Marketing / Social', emoji: '📣' },
    { key: 'business', label: 'Business Productivity', emoji: '🏢' },
    { key: 'audio', label: 'Voice / Audio', emoji: '🎙️' },
    { key: 'automation', label: 'Automation', emoji: '⚙️' },
  ] as const;

  readonly userTypes = [
    { key: 'student', label: 'Student', emoji: '🎓' },
    { key: 'developer', label: 'Developer', emoji: '🧑‍💻' },
    { key: 'creator', label: 'Creator', emoji: '✨' },
    { key: 'freelancer', label: 'Freelancer', emoji: '💼' },
    { key: 'business', label: 'Business User', emoji: '📈' },
    { key: 'jobseeker', label: 'Job Seeker', emoji: '🧾' },
    { key: 'casual', label: 'Casual User', emoji: '🙂' },
  ] as const;

  readonly priorities = [
    { key: 'quality', label: 'Best Quality', emoji: '🏆' },
    { key: 'affordable', label: 'Most Affordable', emoji: '💸' },
    { key: 'free', label: 'Free Tools', emoji: '🆓' },
    { key: 'beginner', label: 'Easy for Beginners', emoji: '🌱' },
    { key: 'speed', label: 'Fast Results', emoji: '⚡' },
    { key: 'privacy', label: 'Privacy', emoji: '🔒' },
    { key: 'professional', label: 'Best for Professionals', emoji: '🧠' },
  ] as const;

  readonly outputTypes = [
    { key: 'text', label: 'Text', emoji: '📝' },
    { key: 'image', label: 'Image', emoji: '🖼️' },
    { key: 'video', label: 'Video', emoji: '🎥' },
    { key: 'code', label: 'Code', emoji: '⌨️' },
    { key: 'slides', label: 'Slides', emoji: '📊' },
    { key: 'spreadsheet', label: 'Spreadsheet', emoji: '📈' },
    { key: 'voice', label: 'Voice', emoji: '🎤' },
    { key: 'mixed', label: 'Mixed Workflow', emoji: '🧩' },
  ] as const;

  readonly budgets = [
    { key: 'free', label: 'Free Only', emoji: '🪙' },
    { key: 'low', label: 'Low-Cost', emoji: '💵' },
    { key: 'premium', label: 'Premium is OK', emoji: '💎' },
  ] as const;

  readonly useCaseCards = [
    { key: 'student', title: 'Best AI for students', emoji: '🎓', category: 'study' as AiCategory, userType: 'student' as UserType },
    { key: 'coding', title: 'Best AI for coding', emoji: '💻', category: 'coding' as AiCategory, userType: 'developer' as UserType },
    { key: 'writing', title: 'Best AI for content writing', emoji: '✍️', category: 'writing' as AiCategory, userType: 'casual' as UserType },
    { key: 'image', title: 'Best AI for image generation', emoji: '🎨', category: 'images' as AiCategory, userType: 'creator' as UserType },
    { key: 'marketing', title: 'Best AI for marketing', emoji: '📣', category: 'marketing' as AiCategory, userType: 'business' as UserType },
    { key: 'resume', title: 'Best AI for resumes', emoji: '🧾', category: 'resume' as AiCategory, userType: 'jobseeker' as UserType },
    { key: 'slides', title: 'Best AI for presentations', emoji: '📊', category: 'presentations' as AiCategory, userType: 'business' as UserType },
    { key: 'small-business', title: 'Best AI for small business', emoji: '🏢', category: 'business' as AiCategory, userType: 'business' as UserType },
    { key: 'youtube', title: 'Best AI for YouTube creators', emoji: '🎬', category: 'video' as AiCategory, userType: 'creator' as UserType },
    { key: 'spreadsheet', title: 'Best AI for spreadsheets', emoji: '📈', category: 'business' as AiCategory, userType: 'business' as UserType },
    { key: 'support', title: 'Best AI for customer support', emoji: '💬', category: 'business' as AiCategory, userType: 'business' as UserType },
    { key: 'research', title: 'Best AI for research', emoji: '🔎', category: 'research' as AiCategory, userType: 'student' as UserType },
  ];

  readonly selectedCategory = signal<AiCategory>('writing');
  readonly selectedUserType = signal<UserType>('casual');
  readonly selectedPriority = signal<Priority>('beginner');
  readonly selectedOutput = signal<OutputType>('text');
  readonly selectedBudget = signal<Budget>('free');
  readonly compareTab = signal<CompareTab>('all');
  readonly searchText = signal('');
  readonly loading = signal(true);
  readonly tools = signal<AiTool[]>([]);

  readonly filteredTools = computed(() => {
    const q = this.searchText().trim().toLowerCase();
    let items = this.tools();

    if (this.compareTab() !== 'all') {
      const map: Record<CompareTab, string[]> = {
        all: [],
        writing: ['writing', 'resume', 'study'],
        coding: ['coding', 'automation'],
        design: ['images', 'video', 'marketing', 'presentations'],
        research: ['research', 'study'],
        business: ['business', 'presentations', 'resume', 'marketing'],
      };

      const allowed = map[this.compareTab()];
      items = items.filter(tool => tool.categories.some(cat => allowed.includes(cat)));
    }

    if (!q) return items;

    return items.filter(tool => {
      const haystack = [
        tool.name,
        tool.tagline,
        tool.badge ?? '',
        tool.description,
        ...tool.bestFor,
        ...tool.useCases,
        ...tool.categories,
        ...tool.userTypes,
        ...tool.priorities,
        ...(tool.outputs ?? []),
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });
  });

  readonly rankedTools = computed<AiToolMatch[]>(() => {
    const category = this.selectedCategory();
    const userType = this.selectedUserType();
    const priority = this.selectedPriority();
    const output = this.selectedOutput();
    const budget = this.selectedBudget();

    return this.filteredTools()
      .map(tool => {
        let score = 0;
        const reasons: string[] = [];

        if (tool.categories.includes(category)) {
          score += 30;
          reasons.push(`Matches your "${category}" goal`);
        }

        if (tool.userTypes.includes(userType)) {
          score += 16;
          reasons.push(`Good fit for ${userType} users`);
        }

        if (tool.priorities.includes(priority)) {
          score += 16;
          reasons.push(`Strong for "${priority}"`);
        }

        if ((tool.outputs ?? []).includes(output)) {
          score += 14;
          reasons.push(`Good for ${output} output`);
        } else if (output === 'mixed') {
          score += 8;
        }

        if (budget === 'free' && tool.freePlan) {
          score += 18;
          reasons.push('Has a free plan');
        }

        if (budget === 'low' && (tool.freePlan || tool.priceLabel.toLowerCase().includes('free'))) {
          score += 12;
        }

        if (budget === 'premium') {
          score += 6;
        }

        if (priority === 'beginner' && tool.beginnerFriendly) {
          score += 10;
          reasons.push('Easy for beginners');
        }

        if (priority === 'privacy' && tool.privacyFriendly) {
          score += 14;
        }

        if (priority === 'quality') {
          score += Math.round(tool.qualityScore / 10);
        }

        if (priority === 'speed') {
          score += Math.round(tool.speedScore / 10);
        }

        if (priority === 'affordable' && tool.freePlan) {
          score += 10;
        }

        if (priority === 'free' && tool.freePlan) {
          score += 14;
        }

        if (priority === 'professional' && tool.qualityScore >= 90) {
          score += 8;
        }

        if (reasons.length === 0) {
          reasons.push('Useful as a general AI recommendation');
        }

        return {
          ...tool,
          matchScore: Math.min(score, 100),
          reasons: reasons.slice(0, 3),
        };
      })
      .sort((a, b) => b.matchScore - a.matchScore);
  });

  readonly bestMatch = computed(() => this.rankedTools()[0] ?? null);
  readonly topThree = computed(() => this.rankedTools().slice(0, 3));
  readonly compareList = computed(() => this.rankedTools().slice(0, 8));

  readonly honestCards = computed(() => [
    {
      title: 'Best all-purpose AI',
      emoji: '🌍',
      tool: 'ChatGPT',
      desc: 'A flexible all-rounder for writing, brainstorming, summaries, planning, and daily productivity.',
    },
    {
      title: 'Best AI for creators',
      emoji: '🎨',
      tool: 'Midjourney / Runway / Canva AI',
      desc: 'Creators often need strong visuals, polished outputs, and fast idea-to-content workflows.',
    },
    {
      title: 'Best AI for developers',
      emoji: '💻',
      tool: 'GitHub Copilot + ChatGPT',
      desc: 'One helps with code completion, while the other helps with debugging, reasoning, and explanation.',
    },
    {
      title: 'Best free AI option',
      emoji: '🆓',
      tool: 'ChatGPT / Gemini / Perplexity',
      desc: 'Free plans are often enough for learning, writing, research, and light everyday use.',
    },
  ]);

  readonly decisionHelper = computed(() => [
    'Need help with many tasks → ChatGPT',
    'Need long document analysis → Claude',
    'Need fast research answers → Perplexity',
    'Need coding inside editor → GitHub Copilot',
    'Need beautiful AI art → Midjourney',
    'Need Google workflow support → Gemini',
  ]);

  ngOnInit(): void {
    this.loadTools();
    this.injectFaqSchema();
  }

  loadTools(): void {
    this.loading.set(true);

    this.http
      .get<AiTool[]>('assets/data/ai-tools/ai-tools.json')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: data => {
          const enriched = (Array.isArray(data) ? data : []).map(tool => ({
            ...tool,
            outputs: this.inferOutputs(tool),
          }));
          this.tools.set(enriched);
          this.loading.set(false);
        },
        error: () => {
          this.tools.set([]);
          this.loading.set(false);
        },
      });
  }

  private inferOutputs(tool: AiTool): string[] {
    const outputs = new Set<string>();

    if (
      tool.categories.includes('writing') ||
      tool.categories.includes('study') ||
      tool.categories.includes('research') ||
      tool.categories.includes('resume') ||
      tool.categories.includes('business')
    ) {
      outputs.add('text');
    }
    if (tool.categories.includes('images') || tool.categories.includes('marketing')) {
      outputs.add('image');
    }
    if (tool.categories.includes('video')) {
      outputs.add('video');
    }
    if (tool.categories.includes('coding') || tool.categories.includes('automation')) {
      outputs.add('code');
    }
    if (tool.categories.includes('presentations')) {
      outputs.add('slides');
    }
    if (tool.categories.includes('audio')) {
      outputs.add('voice');
    }
    if (outputs.size > 1) {
      outputs.add('mixed');
    }

    return Array.from(outputs);
  }

  setCategory(value: AiCategory): void {
    this.selectedCategory.set(value);
  }

  setUserType(value: UserType): void {
    this.selectedUserType.set(value);
  }

  setPriority(value: Priority): void {
    this.selectedPriority.set(value);
  }

  setOutput(value: OutputType): void {
    this.selectedOutput.set(value);
  }

  setBudget(value: Budget): void {
    this.selectedBudget.set(value);
  }

  setCompareTab(value: CompareTab): void {
    this.compareTab.set(value);
  }

  onSearch(value: string): void {
    this.searchText.set(value ?? '');
  }

  applyUseCase(card: { category: AiCategory; userType: UserType }): void {
    this.selectedCategory.set(card.category);
    this.selectedUserType.set(card.userType);
  }

  trackById(_: number, item: AiTool | AiToolMatch): string {
    return item.id;
  }

  private injectFaqSchema(): void {
    const existing = this.document.getElementById('ai-tool-finder-faq-schema');
    if (existing) existing.remove();

    const schema = {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: 'Which AI is best for beginners?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Beginner users usually do best with flexible AI tools that are easy to use and useful across multiple everyday tasks.',
          },
        },
        {
          '@type': 'Question',
          name: 'Which AI is best for coding?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'For coding, users often choose between a general AI assistant for explanation and debugging, or a code-focused tool for faster completion inside the editor.',
          },
        },
        {
          '@type': 'Question',
          name: 'Which AI is best for writing?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Writing users often prefer all-purpose AI tools for flexibility, while document-focused tools are better for long reports and structured writing.',
          },
        },
        {
          '@type': 'Question',
          name: 'Which AI is best for students?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Students usually benefit most from AI tools that explain clearly, summarize well, and are easy to use without much setup.',
          },
        },
        {
          '@type': 'Question',
          name: 'Which AI has a free plan?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Many popular AI tools offer free plans, especially for writing, research, and light productivity use.',
          },
        },
        {
          '@type': 'Question',
          name: 'Which AI is best for business work?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Business users often choose AI tools that help with writing, summaries, presentation support, productivity, and day-to-day workflow efficiency.',
          },
        },
        {
          '@type': 'Question',
          name: 'Should I use one AI or multiple AI tools?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Many users start with one strong all-rounder and later add specialized tools for coding, visuals, research, or video when needed.',
          },
        },
        {
          '@type': 'Question',
          name: 'How do I choose the right AI tool?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Choose based on your task, budget, skill level, and desired output rather than general hype around a specific AI brand.',
          },
        },
      ],
    };

    const script = this.document.createElement('script');
    script.id = 'ai-tool-finder-faq-schema';
    script.type = 'application/ld+json';
    script.text = JSON.stringify(schema);
    this.document.head.appendChild(script);
  }
  promoteTool(tool: AiTool | AiToolMatch): void {
  const firstCategory = tool.categories?.[0];

  if (this.isAiCategory(firstCategory)) {
    this.selectedCategory.set(firstCategory);
  }
}

private isAiCategory(value: string | undefined): value is AiCategory {
  return [
    'writing',
    'coding',
    'images',
    'video',
    'research',
    'presentations',
    'study',
    'resume',
    'marketing',
    'business',
    'audio',
    'automation',
  ].includes(value ?? '');
}
}