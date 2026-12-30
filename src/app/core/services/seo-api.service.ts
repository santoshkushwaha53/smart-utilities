import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { SeoConfig } from '../../shared/seo/seo.service';
import {
  SeoRecord,
  SeoListResponse,
  SeoUpsertResult,
  ROUTE_CATALOG,
} from '../../shared/models/seo.model';

/**
 * SeoApiService — SmartUtilitiesAI
 *
 * All SEO records are fetched ONCE from the API and stored in localStorage
 * (24 h TTL).  Subsequent page navigations read from the in-memory Map with
 * zero network overhead — fulfilling the "100 % browser-based" promise.
 *
 * Flow on first visit:
 *   preload() → API call → populate memory cache → write localStorage
 *
 * Flow on return visits (< 24 h):
 *   preload() → read localStorage → populate memory cache → no API call
 *
 * Admin mutations (upsert / delete) update both the memory cache and
 * localStorage so the user sees fresh data immediately.
 */
@Injectable({ providedIn: 'root' })
export class SeoApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBase}/api/seo`;

  /** Site namespace — every request carries this so the shared API
   *  never leaks India-holidays or other projects' records. */
  private readonly siteParams = new HttpParams().set('siteId', 'smartutilitiesai');

  // localStorage key & TTL
  private readonly STORAGE_KEY = 'smai_seo_v1';
  private readonly TTL_MS      = 24 * 60 * 60 * 1000; // 24 hours

  /** true once the initial load has resolved (from storage or API) */
  readonly isLoaded    = signal(false);
  /** true if the API responded successfully at least once this session */
  readonly isConnected = signal(false);
  /** ISO timestamp of the localStorage snapshot, '' when none */
  readonly cacheDate   = signal('');

  /** In-memory cache: routePath → SeoRecord */
  private mem = new Map<string, SeoRecord>();

  // ─── Bootstrap ───────────────────────────────────────────────────────────

  /**
   * Called once from ShellComponent.ngOnInit().
   * Reads localStorage first; only hits the API when storage is empty or stale.
   */
  preload(): void {
    const stored = this.readStorage();
    if (stored.length) {
      // Cache hit — zero network cost
      stored.forEach(r => this.mem.set(r.routePath, r));
      this.isConnected.set(true);
      this.isLoaded.set(true);
      return;
    }
    // Cache miss — fetch from API and persist
    this.fetchAndPersist();
  }

  /**
   * Force a fresh download from the API, ignoring the localStorage snapshot.
   * Used by the admin panel's "Refresh cache" button.
   */
  forceRefresh(): void {
    this.clearStorage();
    this.fetchAndPersist();
  }

  /** Expose the stored-at timestamp (empty string = no localStorage snapshot). */
  get storedAt(): string { return this.cacheDate(); }

  // ─── Sync look-ups (used by ShellComponent on every route change) ─────────

  getSeoForPath(routePath: string): SeoConfig | null {
    const r = this.mem.get(routePath);
    return r ? this.recordToConfig(r) : null;
  }

  getCachedRecord(routePath: string): SeoRecord | undefined {
    return this.mem.get(routePath);
  }

  getCachedAll(): SeoRecord[] {
    return Array.from(this.mem.values());
  }

  // ─── Admin: full list from API (always fresh, also refreshes storage) ─────

  getAll(): Observable<SeoRecord[]> {
    return this.http
      .get<SeoListResponse>(`${this.base}/pages`, { params: this.siteParams })
      .pipe(
        tap((res) => {
          this.mem.clear();
          res.data.forEach(r => this.mem.set(r.routePath, r));
          this.isConnected.set(true);
          this.isLoaded.set(true);
          if (res.data.length) this.writeStorage(res.data);
        }),
        map((res) => res.data),
        catchError(() => {
          this.isConnected.set(false);
          this.isLoaded.set(true);
          return of([] as SeoRecord[]);
        })
      );
  }

  getByPath(routePath: string): Observable<SeoRecord | null> {
    const params = this.siteParams.set('path', routePath);
    return this.http
      .get<SeoRecord>(`${this.base}/pages`, { params })
      .pipe(catchError(() => of(null)));
  }

  // ─── CREATE / UPDATE / UPSERT ─────────────────────────────────────────────

  create(record: Omit<SeoRecord, 'id' | 'createdAt' | 'updatedAt'>): Observable<SeoRecord | null> {
    return this.http
      .post<SeoRecord>(`${this.base}/pages`, record, { params: this.siteParams })
      .pipe(
        tap(r => { this.mem.set(r.routePath, r); this.persistMemory(); }),
        catchError(() => of(null))
      );
  }

  update(id: string, patch: Partial<SeoRecord>): Observable<SeoRecord | null> {
    return this.http
      .put<SeoRecord>(`${this.base}/pages/${id}`, patch, { params: this.siteParams })
      .pipe(
        tap(r => { this.mem.set(r.routePath, r); this.persistMemory(); }),
        catchError(() => of(null))
      );
  }

  upsert(record: Omit<SeoRecord, 'id' | 'createdAt' | 'updatedAt'>): Observable<SeoRecord | null> {
    const existing = this.mem.get(record.routePath);
    return existing?.id ? this.update(existing.id, record) : this.create(record);
  }

  // ─── BULK UPSERT ─────────────────────────────────────────────────────────

  bulkUpsert(records: Omit<SeoRecord, 'id' | 'createdAt' | 'updatedAt'>[]): Observable<SeoUpsertResult> {
    return this.http
      .post<SeoUpsertResult>(
        `${this.base}/pages/bulk-upsert`,
        { records },
        { params: this.siteParams }
      )
      .pipe(
        tap(() => this.getAll().subscribe()),   // refresh memory + storage after bulk op
        catchError(() =>
          of({ inserted: 0, updated: 0, errors: ['Bulk upsert failed — API unreachable'] })
        )
      );
  }

  // ─── DELETE ───────────────────────────────────────────────────────────────

  delete(id: string, routePath: string): Observable<boolean> {
    return this.http
      .delete<{ success: boolean }>(`${this.base}/pages/${id}`, { params: this.siteParams })
      .pipe(
        tap(() => { this.mem.delete(routePath); this.persistMemory(); }),
        map(r => r.success),
        catchError(() => of(false))
      );
  }

  // ─── SEED ─────────────────────────────────────────────────────────────────

  seedFromCatalog(registryFallback: (path: string) => SeoConfig | null): Observable<SeoUpsertResult> {
    const records = ROUTE_CATALOG.map((entry) => {
      const reg = registryFallback(entry.routePath) ?? {};
      return {
        routePath:     entry.routePath,
        title:         reg.title ?? entry.defaultTitle,
        description:   reg.description ?? '',
        canonicalPath: reg.canonicalPath ?? entry.routePath,
        robots:        (reg.robots ?? 'index,follow') as SeoRecord['robots'],
        ogType:        reg.ogType ?? 'website',
        ogImage:       reg.ogImage ?? 'https://www.smartutilitiesai.com/assets/og/default.png',
        ogImageWidth:  reg.ogImageWidth ?? 1200,
        ogImageHeight: reg.ogImageHeight ?? 630,
        twitterCard:   (reg.twitterCard ?? 'summary_large_image') as SeoRecord['twitterCard'],
        twitterSite:   reg.twitterSite,
        ogSiteName:    reg.ogSiteName ?? 'SmartUtilitiesAI',
        jsonLd:        reg.jsonLd ?? null,
        isActive:      true,
      } satisfies Omit<SeoRecord, 'id' | 'createdAt' | 'updatedAt'>;
    });
    return this.bulkUpsert(records);
  }

  // ─── SITEMAP ──────────────────────────────────────────────────────────────

  regenerateSitemap(): Observable<{ url: string } | null> {
    return this.http
      .post<{ url: string }>(`${this.base}/sitemap/regenerate`, {}, { params: this.siteParams })
      .pipe(catchError(() => of(null)));
  }

  // ─── localStorage helpers ─────────────────────────────────────────────────

  private fetchAndPersist(): void {
    this.http
      .get<SeoListResponse>(`${this.base}/pages`, { params: this.siteParams })
      .pipe(catchError(() => of({ data: [], total: 0 } as SeoListResponse)))
      .subscribe((res) => {
        this.mem.clear();
        res.data.forEach(r => this.mem.set(r.routePath, r));
        this.isConnected.set(res.total >= 0 && res.data.length > 0);
        this.isLoaded.set(true);
        if (res.data.length) this.writeStorage(res.data);
      });
  }

  /** Write current in-memory cache to localStorage (called after mutations). */
  private persistMemory(): void {
    this.writeStorage(Array.from(this.mem.values()));
  }

  private writeStorage(data: SeoRecord[]): void {
    try {
      const ts = Date.now();
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify({ ts, data }));
      this.cacheDate.set(new Date(ts).toLocaleString());
    } catch {
      // localStorage full or unavailable — silent fail
    }
  }

  private readStorage(): SeoRecord[] {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      if (!raw) return [];
      const { ts, data } = JSON.parse(raw) as { ts: number; data: SeoRecord[] };
      if (Date.now() - ts > this.TTL_MS) {
        localStorage.removeItem(this.STORAGE_KEY);
        return [];
      }
      this.cacheDate.set(new Date(ts).toLocaleString());
      return data ?? [];
    } catch {
      return [];
    }
  }

  clearStorage(): void {
    try { localStorage.removeItem(this.STORAGE_KEY); } catch { /* ignore */ }
    this.cacheDate.set('');
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  private recordToConfig(r: SeoRecord): SeoConfig {
    return {
      title:         r.title,
      description:   r.description,
      canonicalPath: r.canonicalPath,
      robots:        r.robots,
      ogType:        r.ogType,
      ogImage:       r.ogImage,
      ogImageWidth:  r.ogImageWidth,
      ogImageHeight: r.ogImageHeight,
      twitterCard:   r.twitterCard,
      twitterSite:   r.twitterSite,
      ogSiteName:    r.ogSiteName,
      jsonLd:        r.jsonLd ?? undefined,
    };
  }

  static computeStatus(r?: SeoRecord): 'complete' | 'partial' | 'missing' {
    if (!r) return 'missing';
    const has = (v?: string | null) => !!v?.trim();
    const titleOk = has(r.title) && (r.title?.length ?? 0) >= 30;
    const descOk  = has(r.description) && (r.description?.length ?? 0) >= 80;
    const imageOk = has(r.ogImage);
    if (titleOk && descOk && imageOk) return 'complete';
    if (titleOk && descOk)           return 'partial';
    return 'missing';
  }
}
