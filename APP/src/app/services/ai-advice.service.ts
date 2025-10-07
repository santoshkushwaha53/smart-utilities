import { Injectable } from '@angular/core';
import { delay, of } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class AiAdviceService {
  // Mock typeahead suggestions
  getSuggestions(q: string) {
    if (!q.trim()) return of<string[]>([]);
    const base = [
      'What is my lucky color today?',
      'Give me relationship advice',
      'What career should I focus on?',
      'How will my week go?',
      'What should I avoid today?',
      'How to improve my productivity?',
      'Tips for better communication',
    ];
    const filtered = base.filter(s => s.toLowerCase().includes(q.toLowerCase())).slice(0, 5);
    return of(filtered).pipe(delay(150)); // simulate latency
  }

  // Mock AI answer
  askAI(question: string) {
    const answer =
      `Here’s a thoughtful take:\n\n` +
      `• Stay patient and consistent.\n` +
      `• Focus on one meaningful action today.\n` +
      `• Be kind to yourself — progress compounds.`;
    return of(answer).pipe(delay(400)); // simulate API delay
  }
}
