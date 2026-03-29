import {
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { SeoApiService } from '../../../core/services/seo-api.service';
import { AdminAuthService } from '../../../core/services/admin-auth.service';
import { SEO_REGISTRY } from '../../../shared/seo/seo-registry';
import {
  SeoRecord,
  SeoPageEntry,
  SeoPageGroup,
  SeoModule,
  SeoStatus,
  MODULE_META,
  ROUTE_CATALOG,
} from '../../../shared/models/seo.model';

type AdminTab = 'basic' | 'social' | 'jsonld' | 'preview';

const BLANK_RECORD: Omit<SeoRecord, 'id' | 'createdAt' | 'updatedAt'> = {
  routePath: '',
  title: '',
  description: '',
  canonicalPath: '',
  robots: 'index,follow',
  ogType: 'website',
  ogImage: 'https://smartutilitiesai.com/assets/og/default.png',
  ogImageWidth: 1200,
  ogImageHeight: 630,
  twitterCard: 'summary_large_image',
  twitterSite: '@SmartUtilitiesAI',
  ogSiteName: 'SmartUtilitiesAI',
  jsonLd: null,
  isActive: true,
};

@Component({
  selector: 'app-seo-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './seo-admin.page.html',
  styleUrl: './seo-admin.page.scss',
})
export class SeoAdminPage implements OnInit {
  private readonly seoApi    = inject(SeoApiService);
  private readonly adminAuth = inject(AdminAuthService);
  private readonly router    = inject(Router);

  // ─── State signals ──────────────────────────────────────────────────

  readonly apiConnected = this.seoApi.isConnected;
  readonly apiLoaded    = this.seoApi.isLoaded;

  readonly loading  = signal(false);
  readonly saving   = signal(false);
  readonly seeding  = signal(false);

  readonly searchQuery  = signal('');
  readonly filterModule = signal<SeoModule | 'all'>('all');
  readonly filterStatus = signal<SeoStatus | 'all'>('all');
  readonly activeTab    = signal<AdminTab>('basic');
  readonly editingEntry = signal<SeoPageEntry | null>(null);
  readonly panelOpen    = signal(false);
  readonly isNewEntry   = signal(false);
  readonly toastMsg     = signal('');
  readonly jsonLdError  = signal('');

  // Sitemap preview modal
  readonly sitemapXml   = signal('');
  readonly sitemapOpen  = signal(false);
  readonly sitemapCount = signal(0);

  // ─── Edit form (two-way bound in template) ──────────────────────────

  form: Omit<SeoRecord, 'id' | 'createdAt' | 'updatedAt'> = { ...BLANK_RECORD };
  jsonLdRaw = '';

  // ─── Page groups (computed from catalogue + API cache) ──────────────

  readonly pageGroups = signal<SeoPageGroup[]>([]);

  readonly filteredGroups = computed(() => {
    const q    = this.searchQuery().toLowerCase();
    const mod  = this.filterModule();
    const stat = this.filterStatus();

    return this.pageGroups().map((g) => ({
      ...g,
      pages: g.pages.filter((p) => {
        if (mod  !== 'all' && p.module !== mod)  return false;
        if (stat !== 'all' && p.status !== stat) return false;
        if (q && !p.routePath.includes(q) && !p.defaultTitle.toLowerCase().includes(q)) return false;
        return true;
      }),
    })).filter((g) => g.pages.length > 0);
  });

  readonly stats = computed(() => {
    const all = this.pageGroups().flatMap((g) => g.pages);
    return {
      total:    all.length,
      complete: all.filter((p) => p.status === 'complete').length,
      partial:  all.filter((p) => p.status === 'partial').length,
      missing:  all.filter((p) => p.status === 'missing').length,
    };
  });

  // ─── Length helpers ─────────────────────────────────────────────────

  get titleLen() { return this.form.title?.length ?? 0; }
  get descLen()  { return this.form.description?.length ?? 0; }
  get titleOk()  { return this.titleLen >= 40 && this.titleLen <= 65; }
  get descOk()   { return this.descLen  >= 120 && this.descLen  <= 160; }

  // ─── SERP preview helpers ────────────────────────────────────────────

  get previewTitle()      { return this.form.title || 'Page Title'; }
  get previewDesc()       { return this.form.description || 'Page description will appear here.'; }
  get previewUrl()        { return `smartutilitiesai.com${this.form.canonicalPath || this.form.routePath}`; }
  get previewBreadcrumb() {
    const parts = (this.form.canonicalPath || this.form.routePath || '/').split('/').filter(Boolean);
    return ['smartutilitiesai.com', ...parts].join(' › ');
  }

  // ─── Module filter options ───────────────────────────────────────────

  readonly moduleOptions = Object.entries(MODULE_META).map(([key, meta]) => ({
    value: key as SeoModule,
    label: `${meta.icon} ${meta.label}`,
  }));

  // ─── Lifecycle ──────────────────────────────────────────────────────

  ngOnInit(): void { this.loadAll(); }

  loadAll(): void {
    this.loading.set(true);
    this.seoApi.getAll().subscribe({
      next:  () => { this.buildGroups(); this.loading.set(false); },
      error: () => { this.buildGroups(); this.loading.set(false); },
    });
  }

  private buildGroups(): void {
    const groups = new Map<SeoModule, SeoPageEntry[]>();

    for (const cat of ROUTE_CATALOG) {
      const record = this.seoApi.getCachedRecord(cat.routePath);
      const regCfg = SEO_REGISTRY[cat.routePath];
      const source = record ? 'api' : regCfg ? 'registry' : 'default';

      const entry: SeoPageEntry = {
        ...cat,
        record,
        source,
        status: SeoApiService.computeStatus(
          record ??
          (regCfg
            ? {
                routePath:     cat.routePath,
                title:         regCfg.title ?? '',
                description:   regCfg.description ?? '',
                canonicalPath: regCfg.canonicalPath ?? cat.routePath,
                robots:        regCfg.robots ?? 'index,follow',
                ogType:        regCfg.ogType ?? 'website',
                ogImage:       regCfg.ogImage ?? '',
                ogImageWidth:  regCfg.ogImageWidth ?? 1200,
                ogImageHeight: regCfg.ogImageHeight ?? 630,
                twitterCard:   regCfg.twitterCard ?? 'summary_large_image',
                ogSiteName:    regCfg.ogSiteName ?? 'SmartUtilitiesAI',
                jsonLd:        regCfg.jsonLd ?? null,
                isActive:      true,
              }
            : undefined)
        ),
      };

      if (!groups.has(cat.module)) groups.set(cat.module, []);
      groups.get(cat.module)!.push(entry);
    }

    const result: SeoPageGroup[] = [];
    for (const [mod, pages] of groups) {
      result.push({ module: mod, ...MODULE_META[mod], pages });
    }
    this.pageGroups.set(result);
  }

  // ─── Edit panel ──────────────────────────────────────────────────────

  openEdit(entry: SeoPageEntry): void {
    this.isNewEntry.set(false);
    this.editingEntry.set(entry);

    const src = entry.record ?? this.registryAsRecord(entry);
    this.form = {
      routePath:     src.routePath,
      title:         src.title,
      description:   src.description,
      canonicalPath: src.canonicalPath || entry.routePath,
      robots:        src.robots,
      ogType:        src.ogType,
      ogImage:       src.ogImage,
      ogImageWidth:  src.ogImageWidth,
      ogImageHeight: src.ogImageHeight,
      twitterCard:   src.twitterCard,
      twitterSite:   src.twitterSite ?? '@SmartUtilitiesAI',
      ogSiteName:    src.ogSiteName,
      jsonLd:        src.jsonLd,
      isActive:      src.isActive,
    };

    this.jsonLdRaw = src.jsonLd ? JSON.stringify(src.jsonLd, null, 2) : '';
    this.jsonLdError.set('');
    this.activeTab.set('basic');
    this.panelOpen.set(true);
  }

  openNewEntry(): void {
    this.isNewEntry.set(true);
    this.editingEntry.set(null);
    this.form = { ...BLANK_RECORD };
    this.jsonLdRaw = '';
    this.jsonLdError.set('');
    this.activeTab.set('basic');
    this.panelOpen.set(true);
  }

  closePanel(): void {
    this.panelOpen.set(false);
    this.editingEntry.set(null);
    this.isNewEntry.set(false);
  }

  saveRecord(): void {
    if (this.isNewEntry() && !this.form.routePath.trim()) {
      this.toast('Route path is required', true);
      return;
    }
    if (!this.validateJsonLd()) return;

    if (!this.form.canonicalPath) {
      this.form.canonicalPath = this.form.routePath;
    }

    this.saving.set(true);
    this.seoApi.upsert(this.form).subscribe({
      next: (saved) => {
        this.saving.set(false);
        if (saved) {
          this.toast('Saved successfully');
          this.buildGroups();
          this.closePanel();
        } else {
          this.toast('Save failed — check API connection', true);
        }
      },
      error: () => {
        this.saving.set(false);
        this.toast('Save failed — check API connection', true);
      },
    });
  }

  deleteRecord(entry: SeoPageEntry): void {
    if (!entry.record?.id) return;
    if (!confirm(`Delete SEO override for ${entry.routePath}? The registry default will be used.`)) return;

    this.seoApi.delete(entry.record.id, entry.routePath).subscribe((ok) => {
      if (ok) {
        this.toast('Deleted — registry default restored');
        this.buildGroups();
        if (this.editingEntry()?.routePath === entry.routePath) this.closePanel();
      } else {
        this.toast('Delete failed', true);
      }
    });
  }

  // ─── Seed ────────────────────────────────────────────────────────────

  get cacheDate() { return this.seoApi.cacheDate(); }

  clearBrowserCache(): void {
    this.seoApi.clearStorage();
    this.toast('Browser cache cleared — next page load will re-download from API');
  }

  refreshCache(): void {
    this.loading.set(true);
    this.seoApi.forceRefresh();
    // forceRefresh triggers fetchAndPersist which sets isLoaded; watch for it
    const poll = setInterval(() => {
      if (this.seoApi.isLoaded()) {
        clearInterval(poll);
        this.buildGroups();
        this.loading.set(false);
        this.toast(`Cache refreshed — ${this.seoApi.getCachedAll().length} records saved locally`);
      }
    }, 100);
  }

  seedDatabase(): void {
    if (!confirm('This will upsert all routes into the API database. Continue?')) return;
    this.seeding.set(true);
    this.seoApi
      .seedFromCatalog((path) => SEO_REGISTRY[path] ?? null)
      .subscribe((result) => {
        this.seeding.set(false);
        this.toast(
          `Seeded: ${result.inserted} inserted, ${result.updated} updated${result.errors.length ? `, ${result.errors.length} errors` : ''}`
        );
        this.loadAll();
      });
  }

  // ─── Sitemap ──────────────────────────────────────────────────────────

  regenerateSitemap(): void {
    this.seoApi.regenerateSitemap().subscribe((res: any) => {
      if (!res) { this.toast('Sitemap generation failed', true); return; }
      if (res.xml) {
        this.sitemapXml.set(res.xml);
        this.sitemapCount.set(res.count ?? 0);
        this.sitemapOpen.set(true);
      } else {
        this.toast(`Sitemap: ${res.url}`);
      }
    });
  }

  downloadSitemap(): void {
    const xml = this.sitemapXml();
    if (!xml) return;
    const blob = new Blob([xml], { type: 'application/xml' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = 'sitemap.xml';
    a.click();
    URL.revokeObjectURL(url);
    this.sitemapOpen.set(false);
    this.toast(`Downloaded sitemap.xml (${this.sitemapCount()} URLs)`);
  }

  closeSitemap(): void { this.sitemapOpen.set(false); }

  // ─── Import / Export ──────────────────────────────────────────────────

  triggerImport(): void {
    (document.getElementById('seoImportInput') as HTMLInputElement)?.click();
  }

  importJson(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data    = JSON.parse(e.target?.result as string);
        const records: any[] = Array.isArray(data) ? data : (data.records ?? []);
        if (!records.length) { this.toast('No records found in file', true); return; }

        const clean = records.map(({ id, createdAt, updatedAt, ...r }: any) => r);
        this.seeding.set(true);
        this.seoApi.bulkUpsert(clean).subscribe((result) => {
          this.seeding.set(false);
          this.toast(
            `Imported: ${result.inserted} new, ${result.updated} updated${result.errors.length ? `, ${result.errors.length} errors` : ''}`
          );
          this.loadAll();
        });
      } catch {
        this.toast('Invalid JSON file', true);
      }
      (event.target as HTMLInputElement).value = '';
    };
    reader.readAsText(file);
  }

  exportToJson(): void {
    const records = this.seoApi.getCachedAll();
    if (!records.length) { this.toast('No API records to export', true); return; }
    const blob = new Blob([JSON.stringify(records, null, 2)], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `seo-export-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    this.toast(`Exported ${records.length} records`);
  }

  // ─── JSON-LD helpers ─────────────────────────────────────────────────

  onJsonLdChange(): void { this.validateJsonLd(); }

  private validateJsonLd(): boolean {
    if (!this.jsonLdRaw.trim()) {
      this.form.jsonLd = null;
      this.jsonLdError.set('');
      return true;
    }
    try {
      this.form.jsonLd = JSON.parse(this.jsonLdRaw);
      this.jsonLdError.set('');
      return true;
    } catch (e: any) {
      this.jsonLdError.set(`JSON error: ${e.message}`);
      return false;
    }
  }

  insertJsonLdTemplate(type: string): void {
    const templates: Record<string, object> = {
      WebApplication: {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: this.form.title || 'Tool Name',
        url: `https://smartutilitiesai.com${this.form.routePath}`,
        description: this.form.description,
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'Any',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        isPartOf: { '@type': 'WebSite', name: 'SmartUtilitiesAI', url: 'https://smartutilitiesai.com' },
      },
      FAQPage: {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: [
          { '@type': 'Question', name: 'Question 1?', acceptedAnswer: { '@type': 'Answer', text: 'Answer 1.' } },
        ],
      },
      SoftwareApplication: {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: this.form.title || 'Tool Name',
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'Any',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      },
      BreadcrumbList: {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://smartutilitiesai.com' },
          { '@type': 'ListItem', position: 2, name: this.form.title, item: `https://smartutilitiesai.com${this.form.routePath}` },
        ],
      },
    };
    this.jsonLdRaw = JSON.stringify(templates[type] ?? {}, null, 2);
    this.validateJsonLd();
  }

  // ─── Utilities ───────────────────────────────────────────────────────

  setTab(tab: AdminTab): void { this.activeTab.set(tab); }

  statusClass(status: SeoStatus): string {
    return { complete: 'st-complete', partial: 'st-partial', missing: 'st-missing' }[status];
  }

  sourceClass(source: string): string {
    return { api: 'src-api', registry: 'src-registry', default: 'src-default' }[source] ?? '';
  }

  truncate(s: string, max = 52): string {
    return s.length > max ? s.slice(0, max) + '…' : s;
  }

  trackGroup(_: number, g: SeoPageGroup) { return g.module; }
  trackPage (_: number, p: SeoPageEntry) { return p.routePath; }

  private registryAsRecord(entry: SeoPageEntry): SeoRecord {
    const reg = SEO_REGISTRY[entry.routePath];
    return {
      routePath:     entry.routePath,
      title:         reg?.title ?? entry.defaultTitle,
      description:   reg?.description ?? '',
      canonicalPath: reg?.canonicalPath ?? entry.routePath,
      robots:        reg?.robots ?? 'index,follow',
      ogType:        reg?.ogType ?? 'website',
      ogImage:       reg?.ogImage ?? 'https://smartutilitiesai.com/assets/og/default.png',
      ogImageWidth:  reg?.ogImageWidth ?? 1200,
      ogImageHeight: reg?.ogImageHeight ?? 630,
      twitterCard:   reg?.twitterCard ?? 'summary_large_image',
      twitterSite:   reg?.twitterSite,
      ogSiteName:    reg?.ogSiteName ?? 'SmartUtilitiesAI',
      jsonLd:        reg?.jsonLd ?? null,
      isActive:      true,
    };
  }

  navToBlog(): void { this.router.navigate(['/admin/blog']); }

  logout(): void {
    this.adminAuth.logout();
    this.router.navigate(['/admin/login']);
  }

  private toastTimer?: ReturnType<typeof setTimeout>;
  private toast(msg: string, isError = false): void {
    this.toastMsg.set(isError ? `⚠️ ${msg}` : `✓ ${msg}`);
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastMsg.set(''), 4000);
  }
}
