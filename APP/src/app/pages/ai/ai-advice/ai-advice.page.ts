import { Component, ViewChild, effect, signal, computed } from '@angular/core';
import {
  IonContent, IonHeader, IonToolbar, IonTitle,
  IonButtons, IonBackButton, IonList, IonItem, IonLabel,
  IonAvatar, IonButton, IonIcon, IonTextarea, IonProgressBar
} from '@ionic/angular/standalone';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { AiHistoryService, ChatMessage } from '../../../services/ai-history.service';
import { HeaderComponent } from '../../../../shared/doc/header.component';
function uid() { return Math.random().toString(36).slice(2) + Date.now().toString(36); }

type ToolMeta = { id: string; name: string; emoji: string; color: string; defaultCat: string };

const TOOL_MAP: Record<string, ToolMeta> = {
  oracle:   { id:'oracle',   name:'Oracle',   emoji:'🔮', color:'#7C59FF', defaultCat:'Future' },
  career:   { id:'career',   name:'Career',   emoji:'💼', color:'#14C9C9', defaultCat:'Career' },
  love:     { id:'love',     name:'Love',     emoji:'💖', color:'#FF6DAA', defaultCat:'Relationships' },
  wellness: { id:'wellness', name:'Wellness', emoji:'🌿', color:'#4DD26A', defaultCat:'Health' },
};

@Component({
  standalone: true,
  selector: 'app-ai-advice',
  templateUrl: './ai-advice.page.html',
  styleUrls: ['./ai-advice.page.scss'],
  imports: [
    CommonModule, ReactiveFormsModule,
    IonContent, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton,
    IonTextarea, IonButton, IonList, IonItem, IonLabel, IonIcon, IonProgressBar,HeaderComponent
  ]
})
export class AiAdvicePage {
  @ViewChild(IonContent) content?: IonContent;

  loading = signal(false);
  messages = signal<ChatMessage[]>([]);
  form = this.fb.group({ prompt: ['', [Validators.required, Validators.minLength(2)]] });

  currentTool = signal<ToolMeta | null>(null);

  private quick: Record<string, string[]> = {
    Future: [
      'What does the next month look like for me?',
      'Any big opportunities I should prepare for?',
      'Is any big change coming soon?'
    ],
    Career: [
      'Should I switch jobs this year?',
      'How can I grow faster in my current role?',
      'Am I likely to get a promotion?'
    ],
    Health: [
      'What habits should I focus on for better energy?',
      'Anything I should avoid this week?',
      'How can I improve my sleep?'
    ],
    Family: [
      'How do I bring more harmony at home?',
      'Best way to resolve a conflict peacefully?'
    ],
    Relationships: [
      'How can I strengthen my relationship?',
      'Is this a good time to start a new relationship?'
    ],
    Money: [
      'What’s my best financial focus this month?',
      'How do I manage expenses better right now?'
    ],
  };
  selectedCategory = signal<string | null>(null);

  quickList = computed(() => {
    const cat = this.selectedCategory();
    return (cat && this.quick[cat]) ? this.quick[cat] : [];
  });
  username="Santosh";

  /** -------- AUTOSUGGEST STATE -------- */
  private promptText = signal<string>('');                 // what user is typing
  showSuggestions = signal(false);                         // visibility flag
  private allQuick: string[] = Object.keys(this.quick)     // dataset to filter
    .reduce((acc, k) => acc.concat(this.quick[k]), [] as string[]);

  suggestions = computed(() => {
    const q = (this.promptText() || '').toLowerCase().trim();
    if (!q) return [] as string[];
    return this.allQuick.filter(s => s.toLowerCase().includes(q)).slice(0, 6);
  });

  constructor(
    private fb: FormBuilder,
    private history: AiHistoryService,
    private route: ActivatedRoute
  ) {
    effect(() => {
      this.messages();
      queueMicrotask(() => this.scrollToBottom());
    });
  }

  async ngOnInit() {
    const old = await this.history.load();
    this.messages.set(old);
    setTimeout(() => this.scrollToBottom(), 0);

    this.route.queryParamMap.subscribe(params => {
      const toolId = (params.get('tool') || 'oracle').toLowerCase();
      const tool = TOOL_MAP[toolId] || TOOL_MAP['oracle'];
      this.currentTool.set(tool);
      this.selectedCategory.set(tool.defaultCat || null);

      const q = params.get('q');
      if (q) {
        this.form.controls.prompt.setValue(q);
        this.promptText.set(q);
        this.showSuggestions.set(false);
      }
    });

    // Drive autosuggest from the textarea’s reactive value
    this.form.controls.prompt.valueChanges.subscribe(v => {
      const text = (v || '').toString();
      this.promptText.set(text);
      // show when the user is typing and we have matches
      this.showSuggestions.set(!!text && this.suggestions().length > 0);
    });
  }

  /** User picked a suggestion */
  applySuggestion(text: string) {
    this.form.controls.prompt.setValue(text);
    this.promptText.set(text);
    this.showSuggestions.set(false);   // hide immediately after pick
    // want it to auto-send? uncomment: this.send();
  }

  clearPrompt() {
    this.form.controls.prompt.setValue('');
    this.promptText.set('');
    this.showSuggestions.set(false);
  }

  async send() {
    if (!this.form.valid || this.loading()) return;
    const text = (this.form.value.prompt || '').trim();
    if (!text) return;

    // hide suggestions as the message is committed
    this.showSuggestions.set(false);

    const userMsg: ChatMessage = { id: uid(), role: 'user', text, ts: Date.now() };
    await this.addMessage(userMsg);
    this.clearPrompt();

    this.loading.set(true);
    try {
      const replyText = `(demo) I hear: "${text}". (Wire this to your backend later.)`;
      const botMsg: ChatMessage = { id: uid(), role: 'assistant', text: replyText, ts: Date.now() };
      await this.addMessage(botMsg);
    } finally {
      this.loading.set(false);
    }
  }

  private async addMessage(msg: ChatMessage) {
    this.messages.update(arr => [...arr, msg]);
    await this.history.append(msg);
  }

  trackById = (_: number, m: ChatMessage) => m.id;

  private scrollToBottom() { this.content?.scrollToBottom(250); }
}
