import { Injectable } from '@angular/core';
import { Preferences } from '@capacitor/preferences';

export type ChatRole = 'user' | 'assistant' | 'system';
export type ChatMessage = {
  id: string;       // uuid-ish
  role: ChatRole;
  text: string;
  ts: number;       // epoch millis
};

const KEY = 'ai_chat_history_v1';

@Injectable({ providedIn: 'root' })
export class AiHistoryService {
  async load(): Promise<ChatMessage[]> {
    const raw = (await Preferences.get({ key: KEY })).value;
    return raw ? JSON.parse(raw) as ChatMessage[] : [];
  }

  async saveAll(list: ChatMessage[]): Promise<void> {
    await Preferences.set({ key: KEY, value: JSON.stringify(list) });
  }

  async append(msg: ChatMessage): Promise<void> {
    const cur = await this.load();
    cur.push(msg);
    await this.saveAll(cur);
  }

  async clear(): Promise<void> {
    await Preferences.remove({ key: KEY });
  }
}
