import { Component, signal, computed, inject } from '@angular/core';
import {
  IonContent, IonHeader, IonToolbar, IonTitle,
  IonButtons, IonBackButton, IonList, IonItem, IonLabel,
  IonAvatar, IonButton, IonIcon, IonTextarea
} from '@ionic/angular/standalone';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { DockComponent } from '../../../../shared/doc/dock.component';
import { HeaderComponent } from '../../../../shared/doc/header.component';
type AITool = {
  id: string;
  name: string;
  emoji?: string;
  color: string;
  description?: string;
};

@Component({
  standalone: true,
  selector: 'app-ai-home',
  templateUrl: './ai-home.page.html',
  styleUrls: ['./ai-home.page.scss'],
  imports: [
    CommonModule, ReactiveFormsModule,
    IonContent, IonHeader, IonToolbar, IonTitle,
    IonButtons, IonBackButton, IonList, IonItem, IonLabel,
    IonAvatar, IonButton, IonIcon, IonTextarea,
    DockComponent,HeaderComponent
  ]
})
export class AiHomePage {
  private fb = inject(FormBuilder);
  private router = inject(Router);

  // ---- Tools row ----
  tools = signal<AITool[]>([
    { id: 'oracle',   name: 'Oracle',   emoji: '🔮', color: '#7C59FF', description: 'Intuitive guidance' },
    { id: 'career',   name: 'Career',   emoji: '💼', color: '#14C9C9', description: 'Work & growth' },
    { id: 'love',     name: 'Love',     emoji: '💖', color: '#FF6DAA', description: 'Relationships' },
    { id: 'wellness', name: 'Wellness', emoji: '🌿', color: '#4DD26A', description: 'Mind & body' },
  ]);

  form = this.fb.group({
    prompt: ['', [Validators.minLength(2)]],
  });

  // which advisor is selected
  selectedTool = signal<AITool | null>(null);
  chooseTool(t: AITool) { this.selectedTool.set(t); }

  ngOnInit() {
    // default & visibly highlight first tool
    if (!this.selectedTool() && this.tools().length) {
      this.selectedTool.set(this.tools()[0]);
    }
  }

  // ---- Categories & quick questions ----
  categories = ['Future','Career','Health','Family','Relationships','Money'];
  activeCat = signal<string>('Future');
  private quick: Record<string,string[]> = {
    Future: [
      'Will I achieve my goals this year?',
      'Any big changes coming soon?'
    ],
    Career: [
      'Am I likely to get a promotion?',
      'Is it a good time to switch jobs?'
    ],
    Health: [
      'What should I focus on this month?',
      'How can I improve my energy?'
    ],
    Family: [
      'How do I bring more harmony at home?',
      'Best way to resolve a conflict peacefully?'
    ],
    Relationships: [
      'Is this a good time to start a new relationship?',
      'How can I strengthen my relationship?'
    ],
    Money: [
      'What’s my best financial focus this month?',
      'How do I manage expenses better right now?'
    ],
  };
  quickList = computed(() => this.quick[this.activeCat()] ?? []);

  // Navigate to chat
  goAsk(from: 'button'|'quick'|'tool', preset?: string) {
    // ensure a tool is selected (auto-pick first + optional notice)
    let tool = this.selectedTool();
    if (!tool) {
      const first = this.tools()[0];
      if (!first) return;
      this.selectedTool.set(first);
      tool = first;
      alert('Advisor selected automatically. You can change it from the top row.');
    }

    const q = (preset ?? this.form.value.prompt ?? '').toString().trim();
    this.router.navigate(['/ai-advice'], { queryParams: { tool: tool.id, q } });
  }
}
