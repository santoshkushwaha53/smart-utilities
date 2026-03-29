import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AdminAuthService } from '../../../core/services/admin-auth.service';
import { BlogStore, BlogPost, BlogTopic, Accent } from '../../blog/blog.store';

const API  = `${environment.apiBase}/api/blog`;
const SITE = 'smartutilitiesai';

type AdminView = 'list' | 'edit' | 'topics';

const BLANK_POST: Omit<BlogPost, 'id'> = {
  slug: '', topicId: '', featured: false, published: true,
  title: '', subtitle: '', author: 'SmartUtilitiesAI',
  coverEmoji: '📝', accent: 'blue',
  publishedAt: new Date().toISOString().slice(0, 10),
  readingMinutes: 5,
  seoTitle: '', seoDescription: '', keywords: [],
  quickSummary: '',
  sections: [{ h2: '', p: [''], bullets: [] }],
  faq: [{ q: '', a: '' }],
};

@Component({
  selector: 'app-blog-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './blog-admin.page.html',
  styleUrl: './blog-admin.page.scss',
})
export class BlogAdminPage implements OnInit {
  private http    = inject(HttpClient);
  private router  = inject(Router);
  private auth    = inject(AdminAuthService);
  private store   = inject(BlogStore);

  view     = signal<AdminView>('list');
  loading  = signal(false);
  saving   = signal(false);
  toast    = signal('');

  // --- lists ---
  posts    = signal<BlogPost[]>([]);
  topics   = signal<BlogTopic[]>([]);

  // --- editing ---
  editPost    = signal<BlogPost | null>(null);
  isNewPost   = signal(false);

  // --- topic editing ---
  editTopic   = signal<BlogTopic | null>(null);
  isNewTopic  = signal(false);

  // --- search/filter ---
  searchQ     = signal('');
  filterTopic = signal('all');

  filtered = computed(() => {
    const q = this.searchQ().toLowerCase();
    const t = this.filterTopic();
    return this.posts().filter(p => {
      const matchTopic = t === 'all' || p.topicId === t;
      const matchQ = !q || `${p.title} ${p.subtitle}`.toLowerCase().includes(q);
      return matchTopic && matchQ;
    });
  });

  // accent options
  accents: Accent[] = ['blue', 'pink', 'orange', 'cyan', 'purple', 'green'];

  // expose JSON to template
  readonly JSON = JSON;

  async ngOnInit() {
    if (!this.auth.isLoggedIn()) {
      this.router.navigate(['/admin/login']);
      return;
    }
    await this.loadAll();
  }

  async loadAll() {
    this.loading.set(true);
    try {
      const [posts, topics] = await Promise.all([
        firstValueFrom(this.http.get<BlogPost[]>(`${API}/posts/admin?siteId=${SITE}`)),
        firstValueFrom(this.http.get<BlogTopic[]>(`${API}/topics?siteId=${SITE}`)),
      ]);
      this.posts.set(posts || []);
      this.topics.set(topics || []);
    } catch {
      this.showToast('Failed to load blog data');
    } finally {
      this.loading.set(false);
    }
  }

  // ─── NAVIGATION ───────────────────────────────────────────────────────────

  openNewPost() {
    this.editPost.set({ ...BLANK_POST } as BlogPost);
    this.isNewPost.set(true);
    this.view.set('edit');
  }

  openEditPost(post: BlogPost) {
    this.editPost.set(JSON.parse(JSON.stringify(post))); // deep clone
    this.isNewPost.set(false);
    this.view.set('edit');
  }

  cancelEdit() {
    this.editPost.set(null);
    this.view.set('list');
  }

  openTopics() {
    this.editTopic.set(null);
    this.isNewTopic.set(false);
    this.view.set('topics');
  }

  // ─── KEYWORDS helpers ─────────────────────────────────────────────────────

  get keywordsStr(): string {
    const p = this.editPost();
    return (p?.keywords || []).join(', ');
  }

  set keywordsStr(val: string) {
    const p = this.editPost();
    if (!p) return;
    this.editPost.set({ ...p, keywords: val.split(',').map(k => k.trim()).filter(Boolean) });
  }

  // ─── SECTIONS helpers ─────────────────────────────────────────────────────

  getSections() { return (this.editPost()?.sections || []) as BlogPost['sections']; }

  addSection() {
    const p = this.editPost();
    if (!p) return;
    this.editPost.set({ ...p, sections: [...(p.sections || []), { h2: '', p: [''], bullets: [] }] });
  }

  removeSection(i: number) {
    const p = this.editPost();
    if (!p) return;
    const s = [...(p.sections || [])];
    s.splice(i, 1);
    this.editPost.set({ ...p, sections: s });
  }

  updateSectionH2(i: number, val: string) {
    const p = this.editPost();
    if (!p) return;
    const s = JSON.parse(JSON.stringify(p.sections || []));
    s[i].h2 = val;
    this.editPost.set({ ...p, sections: s });
  }

  getSectionParas(i: number): string { return (this.editPost()?.sections?.[i]?.p || []).join('\n\n'); }

  updateSectionParas(i: number, val: string) {
    const p = this.editPost();
    if (!p) return;
    const s = JSON.parse(JSON.stringify(p.sections || []));
    s[i].p = val.split('\n\n').map((x: string) => x.trim()).filter(Boolean);
    this.editPost.set({ ...p, sections: s });
  }

  getSectionBullets(i: number): string { return (this.editPost()?.sections?.[i]?.bullets || []).join('\n'); }

  updateSectionBullets(i: number, val: string) {
    const p = this.editPost();
    if (!p) return;
    const s = JSON.parse(JSON.stringify(p.sections || []));
    s[i].bullets = val.split('\n').map((x: string) => x.trim()).filter(Boolean);
    this.editPost.set({ ...p, sections: s });
  }

  // ─── FAQ helpers ──────────────────────────────────────────────────────────

  getFaqs() { return (this.editPost()?.faq || []) as NonNullable<BlogPost['faq']>; }

  addFaq() {
    const p = this.editPost();
    if (!p) return;
    this.editPost.set({ ...p, faq: [...(p.faq || []), { q: '', a: '' }] });
  }

  removeFaq(i: number) {
    const p = this.editPost();
    if (!p) return;
    const f = [...(p.faq || [])];
    f.splice(i, 1);
    this.editPost.set({ ...p, faq: f });
  }

  updateFaqQ(i: number, val: string) {
    const p = this.editPost();
    if (!p) return;
    const f = JSON.parse(JSON.stringify(p.faq || []));
    f[i].q = val;
    this.editPost.set({ ...p, faq: f });
  }

  updateFaqA(i: number, val: string) {
    const p = this.editPost();
    if (!p) return;
    const f = JSON.parse(JSON.stringify(p.faq || []));
    f[i].a = val;
    this.editPost.set({ ...p, faq: f });
  }

  // ─── SAVE POST ────────────────────────────────────────────────────────────

  async savePost() {
    const p = this.editPost();
    if (!p) return;
    if (!p.slug || !p.topicId || !p.title) {
      this.showToast('Slug, topic and title are required');
      return;
    }
    this.saving.set(true);
    try {
      if (this.isNewPost()) {
        const created = await firstValueFrom(
          this.http.post<BlogPost>(`${API}/posts?siteId=${SITE}`, p)
        );
        this.posts.set([created, ...this.posts()]);
        this.showToast('Post created ✓');
      } else {
        const updated = await firstValueFrom(
          this.http.put<BlogPost>(`${API}/posts/${p.id}?siteId=${SITE}`, p)
        );
        this.posts.set(this.posts().map(x => x.id === updated.id ? updated : x));
        this.showToast('Post saved ✓');
      }
      await this.store.refresh();
      this.view.set('list');
      this.editPost.set(null);
    } catch {
      this.showToast('Save failed');
    } finally {
      this.saving.set(false);
    }
  }

  async deletePost(post: BlogPost) {
    if (!confirm(`Delete "${post.title}"?`)) return;
    try {
      await firstValueFrom(this.http.delete(`${API}/posts/${post.id}?siteId=${SITE}`));
      this.posts.set(this.posts().filter(p => p.id !== post.id));
      await this.store.refresh();
      this.showToast('Deleted ✓');
    } catch {
      this.showToast('Delete failed');
    }
  }

  async togglePublished(post: BlogPost) {
    const updated = { ...post, published: !post.published };
    try {
      const saved = await firstValueFrom(
        this.http.put<BlogPost>(`${API}/posts/${post.id}?siteId=${SITE}`, updated)
      );
      this.posts.set(this.posts().map(p => p.id === saved.id ? saved : p));
      await this.store.refresh();
    } catch { this.showToast('Update failed'); }
  }

  // ─── TOPICS ───────────────────────────────────────────────────────────────

  // Default topics from the home page tool categories
  private readonly DEFAULT_TOPICS: Omit<BlogTopic, 'siteId'>[] = [
    { id: 'pdf',            title: 'PDF Tools',               icon: '📄', accent: 'orange', order: 0  },
    { id: 'image-tools',    title: 'Image Tools',             icon: '🖼️', accent: 'pink',   order: 1  },
    { id: 'qr-code',        title: 'QR Code Studio',          icon: '🔳', accent: 'cyan',   order: 2  },
    { id: 'security',       title: 'Security & Hash Tools',   icon: '🔐', accent: 'blue',   order: 3  },
    { id: 'calculators',    title: 'Smart Calculators',       icon: '🧮', accent: 'orange', order: 4  },
    { id: 'file-tools',     title: 'File Tools',              icon: '🔁', accent: 'purple', order: 5  },
    { id: 'dev-tools',      title: 'Developer Tools',         icon: '🧩', accent: 'green',  order: 6  },
    { id: 'social',         title: 'Social Media Studio',     icon: '💬', accent: 'pink',   order: 7  },
    { id: 'office-tools',   title: 'Office Productivity',     icon: '📊', accent: 'cyan',   order: 8  },
    { id: 'audio-video',    title: 'Audio + Video Studio',    icon: '🎬', accent: 'purple', order: 9  },
    { id: 'web-trust',      title: 'Web Trust & Network',     icon: '🛡️', accent: 'blue',   order: 10 },
    { id: 'private-messenger', title: 'Private Messenger',    icon: '💬', accent: 'cyan',   order: 11 },
    { id: 'local-share',    title: 'Direct Device Share',     icon: '📲', accent: 'cyan',   order: 12 },
    { id: 'live-camera',    title: 'Live Camera Monitor',     icon: '📷', accent: 'cyan',   order: 13 },
    { id: 'screen-share',   title: 'Screen Share',            icon: '🖥️', accent: 'cyan',   order: 14 },
    { id: 'guides',         title: 'Guides & Tips',           icon: '📖', accent: 'green',  order: 15 },
  ];

  seedingTopics = signal(false);

  async seedDefaultTopics() {
    if (!confirm('This will add all default tool topics. Existing topics with the same ID will be updated.')) return;
    this.seedingTopics.set(true);
    try {
      const result = await firstValueFrom(
        this.http.post<any>(`${API}/import?siteId=${SITE}`, { topics: this.DEFAULT_TOPICS, posts: [] })
      );
      this.showToast(`Seeded ${result.topicsUpserted} topics ✓`);
      await this.loadAll();
    } catch {
      this.showToast('Seed failed');
    } finally {
      this.seedingTopics.set(false);
    }
  }

  openNewTopic() {
    this.editTopic.set({ id: '', title: '', icon: '📝', accent: 'blue', order: this.topics().length });
    this.isNewTopic.set(true);
  }

  cancelTopic() { this.editTopic.set(null); this.isNewTopic.set(false); }

  async saveTopic() {
    const t = this.editTopic();
    if (!t?.id || !t.title) { this.showToast('ID and title required'); return; }
    try {
      const saved = await firstValueFrom(
        this.http.post<BlogTopic>(`${API}/topics?siteId=${SITE}`, t)
      );
      const list = this.topics().filter(x => x.id !== saved.id);
      this.topics.set([...list, saved].sort((a, b) => a.order - b.order));
      this.showToast('Topic saved ✓');
      this.editTopic.set(null);
      this.isNewTopic.set(false);
    } catch { this.showToast('Save failed'); }
  }

  async deleteTopic(topic: BlogTopic) {
    if (!confirm(`Delete topic "${topic.title}"? Posts won't be deleted.`)) return;
    try {
      await firstValueFrom(this.http.delete(`${API}/topics/${topic.id}?siteId=${SITE}`));
      this.topics.set(this.topics().filter(t => t.id !== topic.id));
      this.showToast('Topic deleted ✓');
    } catch { this.showToast('Delete failed'); }
  }

  // ─── IMPORT JSON ──────────────────────────────────────────────────────────

  triggerImport() { document.getElementById('blogImportInput')?.click(); }

  async importJson(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const body = Array.isArray(data) ? { posts: data } : data;
      const result = await firstValueFrom(
        this.http.post<any>(`${API}/import?siteId=${SITE}`, body)
      );
      this.showToast(`Imported: ${result.postsUpserted} posts, ${result.topicsUpserted} topics`);
      await this.loadAll();
      await this.store.refresh();
    } catch { this.showToast('Import failed — check JSON format'); }
    (event.target as HTMLInputElement).value = '';
  }

  exportJson() {
    const blob = new Blob([JSON.stringify({ topics: this.topics(), posts: this.posts() }, null, 2)],
      { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `blog-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  }

  navToSeo() { this.router.navigate(['/admin/seo']); }

  // ─── TOPIC field helpers (avoids spread-object issues in templates) ───────
  updateTopicField(field: keyof BlogTopic, val: any) {
    const t = this.editTopic();
    if (!t) return;
    this.editTopic.set({ ...t, [field]: val });
  }

  cloneAndEditTopic(t: BlogTopic) {
    this.editTopic.set(JSON.parse(JSON.stringify(t)));
    this.isNewTopic.set(false);
  }

  signOut() { this.auth.logout(); this.router.navigate(['/admin/login']); }

  topicLabel(id: string) { return this.topics().find(t => t.id === id)?.title || id; }
  topicIcon(id: string)  { return this.topics().find(t => t.id === id)?.icon  || '📝'; }

  private showToast(msg: string) {
    this.toast.set(msg);
    setTimeout(() => this.toast.set(''), 3000);
  }

  updateField(field: keyof BlogPost, val: any) {
    const p = this.editPost();
    if (!p) return;
    this.editPost.set({ ...p, [field]: val });
  }
}
