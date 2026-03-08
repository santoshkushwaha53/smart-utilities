import { HttpClient } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { Observable, throwError } from "rxjs";
import { map, shareReplay, switchMap } from "rxjs/operators";

export type EmojiCategoryKey =
  | "smileys"
  | "people"
  | "animals"
  | "food"
  | "travel"
  | "objects"
  | "symbols"
  | "flags"
  | "extras-1"
  | "extras-2";

export type EmojiItem = {
  emoji: string;
  name: string;
  keywords: string[];
  category: string;
  group?: string;
  subgroup?: string;
  aliases?: string[];
  unicode?: string;
  version?: string;
};

export type EmojiManifestItem = {
  key: EmojiCategoryKey;
  label: string;
  file: string;
  count: number;
};

export type EmojiSearchRecord = {
  id: string;
  emoji: string;
  name: string;
  category: string;
  variantType:
    | "base"
    | "spaced"
    | "compact"
    | "dotted"
    | "decor"
    | "repeat"
    | "headline";
  searchableText: string;
  output: string;
};

@Injectable({
  providedIn: "root",
})
export class EmojiDataService {
  private readonly http = inject(HttpClient);

  private manifest$?: Observable<EmojiManifestItem[]>;
  private searchIndex$?: Observable<EmojiSearchRecord[]>;
  private readonly categoryCache = new Map<string, Observable<EmojiItem[]>>();

  getManifest(): Observable<EmojiManifestItem[]> {
    if (!this.manifest$) {
      this.manifest$ = this.http
        .get<EmojiManifestItem[]>("/assets/data/emojis/manifest.json")
        .pipe(shareReplay(1));
    }
    return this.manifest$;
  }

  getCategory(category: EmojiCategoryKey | string): Observable<EmojiItem[]> {
    const cached = this.categoryCache.get(category);
    if (cached) return cached;

    const request$ = this.getManifest().pipe(
      map((items) => items.find((x) => x.key === category)),
      switchMap((entry) => {
        if (!entry?.file) {
          return throwError(() => new Error(`Emoji category file not found: ${category}`));
        }
        return this.http.get<EmojiItem[]>(`/assets/data/emojis/${entry.file}`);
      }),
      shareReplay(1)
    );

    this.categoryCache.set(category, request$);
    return request$;
  }

  getSearchIndex(): Observable<EmojiSearchRecord[]> {
    if (!this.searchIndex$) {
      this.searchIndex$ = this.http
        .get<EmojiSearchRecord[]>("/assets/data/emojis/emoji-search-index.json")
        .pipe(shareReplay(1));
    }
    return this.searchIndex$;
  }

  searchEmojis(query: string, limit = 24): Observable<EmojiSearchRecord[]> {
    const q = query.trim().toLowerCase();

    return this.getSearchIndex().pipe(
      map((items) => {
        if (!q) return [];

        const tokens = q.split(/\s+/).filter(Boolean);

        const scored = items
          .map((item) => {
            const hay = item.searchableText.toLowerCase();
            let score = 0;

            for (const token of tokens) {
              if (!hay.includes(token)) return null;

              if (item.name.toLowerCase().startsWith(token)) score += 50;
              else if (item.name.toLowerCase().includes(token)) score += 30;
              else score += 10;

              if (item.variantType === "base") score += 8;
              if (item.category === "flags") score += q.includes("flag") || q.includes("country") ? 8 : 0;
            }

            return { ...item, score };
          })
          .filter((x): x is EmojiSearchRecord & { score: number } => !!x)
          .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
          .slice(0, limit);

        return scored;
      })
    );
  }
}