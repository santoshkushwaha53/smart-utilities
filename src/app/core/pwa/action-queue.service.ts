import {
  Injectable,
  PLATFORM_ID,
  inject,
  OnDestroy,
  effect,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ConnectivityService } from './connectivity.service';

/**
 * ActionQueueService
 *
 * Queues failed write/POST/PUT/DELETE actions in IndexedDB when offline,
 * then replays them — in order — when connectivity is restored.
 *
 * Usage:
 *   // Instead of calling fetch() directly, wrap user writes:
 *   await this.actionQueue.enqueue({
 *     url: '/api/alerts',
 *     method: 'POST',
 *     body: JSON.stringify(payload),
 *     headers: { 'Content-Type': 'application/json' },
 *   });
 *
 * Design:
 *  - Raw IndexedDB (no library).
 *  - Max 3 attempts per action; failed-out actions are discarded.
 *  - Actions older than 7 days are purged on open.
 *  - Replay runs once per reconnect event (not on a timer).
 *  - No parallel replay — processes queue serially.
 */

export interface QueuedAction {
  id?: number;
  url: string;
  method: string;
  body?: string;
  headers?: Record<string, string>;
  enqueuedAt: number;
  attempts: number;
}

const DB_NAME    = 'suai-action-queue';
const DB_VERSION = 1;
const STORE_NAME = 'actions';
const MAX_ATTEMPTS = 3;
const MAX_AGE_MS   = 7 * 24 * 60 * 60 * 1000; // 7 days

@Injectable({ providedIn: 'root' })
export class ActionQueueService implements OnDestroy {
  private readonly platformId   = inject(PLATFORM_ID);
  private readonly connectivity = inject(ConnectivityService);

  private db: IDBDatabase | null = null;
  private replaying = false;

  constructor() {
    if (!isPlatformBrowser(this.platformId)) return;

    this.openDb().then(() => this.purgeStale());

    // Replay queue whenever we come back online.
    // effect() runs in injection context, re-runs when online signal changes.
    effect(() => {
      const online = this.connectivity.online();
      if (online && this.db) {
        this.replayQueue();
      }
    });
  }

  ngOnDestroy(): void {
    this.db?.close();
    this.db = null;
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  /**
   * Try the request immediately. If it fails (offline or server error 5xx),
   * save it to the queue and return null. Returns the Response on success.
   */
  async enqueue(action: Omit<QueuedAction, 'id' | 'enqueuedAt' | 'attempts'>): Promise<Response | null> {
    if (this.connectivity.online()) {
      try {
        const res = await this.execute(action);
        if (res.ok) return res;
        if (res.status < 500) return res; // 4xx — don't retry, caller handles it
      } catch {
        // Network error — fall through to queue
      }
    }

    // Save to queue for later
    await this.save({ ...action, enqueuedAt: Date.now(), attempts: 0 });
    return null;
  }

  /** How many actions are currently pending in the queue. */
  async pendingCount(): Promise<number> {
    if (!this.db) return 0;
    return new Promise(resolve => {
      const tx = this.db!.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).count();
      req.onsuccess = () => resolve(req.result);
      req.onerror   = () => resolve(0);
    });
  }

  // ── IndexedDB helpers ──────────────────────────────────────────────────────

  private openDb(): Promise<void> {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);

      req.onupgradeneeded = e => {
        const db = (e.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
        }
      };

      req.onsuccess = e => {
        this.db = (e.target as IDBOpenDBRequest).result;
        resolve();
      };

      req.onerror = () => reject(req.error);
    });
  }

  private save(action: Omit<QueuedAction, 'id'>): Promise<void> {
    if (!this.db) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const tx  = this.db!.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).add(action);
      req.onsuccess = () => resolve();
      req.onerror   = () => reject(req.error);
    });
  }

  private getAll(): Promise<QueuedAction[]> {
    if (!this.db) return Promise.resolve([]);
    return new Promise((resolve, reject) => {
      const tx  = this.db!.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result as QueuedAction[]);
      req.onerror   = () => reject(req.error);
    });
  }

  private remove(id: number): Promise<void> {
    if (!this.db) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const tx  = this.db!.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).delete(id);
      req.onsuccess = () => resolve();
      req.onerror   = () => reject(req.error);
    });
  }

  private update(action: QueuedAction): Promise<void> {
    if (!this.db) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const tx  = this.db!.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).put(action);
      req.onsuccess = () => resolve();
      req.onerror   = () => reject(req.error);
    });
  }

  private async purgeStale(): Promise<void> {
    const all   = await this.getAll();
    const cutoff = Date.now() - MAX_AGE_MS;
    for (const action of all) {
      if (action.enqueuedAt < cutoff && action.id != null) {
        await this.remove(action.id);
      }
    }
  }

  // ── Replay ─────────────────────────────────────────────────────────────────

  private async replayQueue(): Promise<void> {
    if (this.replaying) return;
    this.replaying = true;

    try {
      const actions = await this.getAll();

      for (const action of actions) {
        if (!this.connectivity.online()) break; // went offline mid-replay

        action.attempts++;

        try {
          const res = await this.execute(action);
          if (res.ok || res.status < 500) {
            // Success or permanent client error — remove from queue either way
            if (action.id != null) await this.remove(action.id);
          } else {
            // Server error — increment attempts, keep or discard
            if (action.attempts >= MAX_ATTEMPTS && action.id != null) {
              await this.remove(action.id);
            } else {
              await this.update(action);
            }
          }
        } catch {
          // Network failure during replay
          if (action.attempts >= MAX_ATTEMPTS && action.id != null) {
            await this.remove(action.id);
          } else {
            await this.update(action);
          }
          break; // Stop replay — we're probably offline again
        }
      }
    } finally {
      this.replaying = false;
    }
  }

  private execute(action: Pick<QueuedAction, 'url' | 'method' | 'body' | 'headers'>): Promise<Response> {
    return fetch(action.url, {
      method:  action.method,
      body:    action.body,
      headers: action.headers,
      signal:  AbortSignal.timeout(10_000),
    });
  }
}
