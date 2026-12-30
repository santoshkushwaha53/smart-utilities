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
type SeoSourceFilter = 'all' | 'api' | 'registry' | 'default';
type SeoIndexedFilter = 'all' | 'active' | 'hidden';
type SeoSortOption = 'module' | 'route-asc' | 'route-desc' | 'title-asc' | 'title-desc' | 'status';

const BLANK_RECORD: Omit<SeoRecord, 'id' | 'createdAt' | 'updatedAt'> = {
  routePath: '',
  title: '',
  description: '',
  canonicalPath: '',
  robots: 'index,follow',
  ogType: 'website',
  ogImage: 'https://www.smartutilitiesai.com/assets/og/default.png',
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

  readonly apiConnected = this.seoApi.isConnected;
  readonly apiLoaded    = this.seoApi.isLoaded;

  readonly loading  = signal(false);
  readonly saving   = signal(false);
  readonly seeding  = signal(false);

  readonly searchQuery   = signal('');
  readonly filterModule  = signal<SeoModule | 'all'>('all');
  readonly filterStatus  = signal<SeoStatus | 'all'>('all');
  readonly filterSource  = signal<SeoSourceFilter>('all');
  readonly filterIndexed = signal<SeoIndexedFilter>('all');
  readonly sortBy        = signal<SeoSortOption>('module');
  readonly pageSize      = signal(20);
  readonly currentPage   = signal(1);

  readonly activeTab    = signal<AdminTab>('basic');
  readonly editingEntry = signal<SeoPageEntry | null>(null);
  readonly panelOpen    = signal(false);
  readonly isNewEntry   = signal(false);
  readonly toastMsg     = signal('');
  readonly jsonLdError  = signal('');

  readonly sitemapXml   = signal('');
  readonly sitemapOpen  = signal(false);
  readonly sitemapCount = signal(0);

  form: Omit<SeoRecord, 'id' | 'createdAt' | 'updatedAt'> = { ...BLANK_RECORD };
  jsonLdRaw = '';

  readonly pageGroups = signal<SeoPageGroup[]>([]);

  readonly filteredGroups = computed(() => {
    const q        = this.searchQuery().trim().toLowerCase();
    const mod      = this.filterModule();
    const stat     = this.filterStatus();
    const source   = this.filterSource();
    const indexed  = this.filterIndexed();
    const sortBy   = this.sortBy();

    return this.pageGroups()
      .map((group) => {
        const pages = group.pages
          .filter((page) => this.matchesFilters(page, { q, mod, stat, source, indexed }))
          .sort((a, b) => this.comparePages(a, b, sortBy));

        return { ...group, pages };
      })
      .filter((group) => group.pages.length > 0);
  });

  readonly filteredCount = computed(() =>
    this.filteredGroups().reduce((total, group) => total + group.pages.length, 0)
  );

  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredCount() / this.pageSize()))
  );

  readonly safeCurrentPage = computed(() =>
    Math.min(Math.max(this.currentPage(), 1), this.totalPages())
  );

  readonly paginatedGroups = computed(() => {
    const start = (this.safeCurrentPage() - 1) * this.pageSize();
    const end   = start + this.pageSize();
    const pageItems = this.filteredGroups().flatMap((group) => group.pages).slice(start, end);

    const grouped = new Map<SeoModule, SeoPageEntry[]>();
    for (const page of pageItems) {
      if (!grouped.has(page.module)) grouped.set(page.module, []);
      grouped.get(page.module)!.push(page);
    }

    return Array.from(grouped.entries()).map(([module, pages]) => ({
      module,
      ...MODULE_META[module],
      pages,
    }));
  });

  readonly pageStart = computed(() =>
    this.filteredCount() === 0 ? 0 : (this.safeCurrentPage() - 1) * this.pageSize() + 1
  );

  readonly pageEnd = computed(() =>
    this.filteredCount() === 0
      ? 0
      : Math.min(this.safeCurrentPage() * this.pageSize(), this.filteredCount())
  );

  readonly pageNumbers = computed(() => {
    const total = this.totalPages();
    const current = this.safeCurrentPage();
    const spread = 2;
    const start = Math.max(1, current - spread);
    const end = Math.min(total, current + spread);
    const pages: number[] = [];

    for (let page = start; page <= end; page += 1) {
      pages.push(page);
    }

    return pages;
  });

  readonly stats = computed(() => {
    const all = this.pageGroups().flatMap((group) => group.pages);
    return {
      total:    all.length,
      complete: all.filter((page) => page.status === 'complete').length,
      partial:  all.filter((page) => page.status === 'partial').length,
      missing:  all.filter((page) => page.status === 'missing').length,
    };
  });

  get titleLen() { return this.form.title?.length ?? 0; }
  get descLen()  { return this.form.description?.length ?? 0; }
  get titleOk()  { return this.titleLen >= 40 && this.titleLen <= 65; }
  get descOk()   { return this.descLen  >= 120 && this.descLen  <= 160; }

  get previewTitle()      { return this.form.title || 'Page Title'; }
  get previewDesc()       { return this.form.description || 'Page description will appear here.'; }
  get previewUrl()        { return `smartutilitiesai.com${this.form.canonicalPath || this.form.routePath}`; }
  get previewBreadcrumb() {
    const parts = (this.form.canonicalPath || this.form.routePath || '/').split('/').filter(Boolean);
    return ['smartutilitiesai.com', ...parts].join(' › ');
  }

  readonly moduleOptions = Object.entries(MODULE_META).map(([key, meta]) => ({
    value: key as SeoModule,
    label: `${meta.icon} ${meta.label}`,
  }));

  readonly sourceOptions: Array<{ value: SeoSourceFilter; label: string }> = [
    { value: 'all', label: 'All sources' },
    { value: 'api', label: 'API only' },
    { value: 'registry', label: 'Registry only' },
    { value: 'default', label: 'Default only' },
  ];

  readonly sortOptions: Array<{ value: SeoSortOption; label: string }> = [
    { value: 'module', label: 'Module order' },
    { value: 'route-asc', label: 'Route A → Z' },
    { value: 'route-desc', label: 'Route Z → A' },
    { value: 'title-asc', label: 'Title A → Z' },
    { value: 'title-desc', label: 'Title Z → A' },
    { value: 'status', label: 'Status priority' },
  ];

  readonly pageSizeOptions = [20, 50, 100];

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
    this.goToPage(1);
  }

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

  get cacheDate() { return this.seoApi.cacheDate(); }

  clearBrowserCache(): void {
    this.seoApi.clearStorage();
    this.toast('Browser cache cleared — next page load will re-download from API');
  }

  refreshCache(): void {
    this.loading.set(true);
    this.seoApi.forceRefresh();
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
        url: `https://www.smartutilitiesai.com${this.form.routePath}`,
        description: this.form.description,
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'Any',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        isPartOf: { '@type': 'WebSite', name: 'SmartUtilitiesAI', url: 'https://www.smartutilitiesai.com' },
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
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.smartutilitiesai.com' },
          { '@type': 'ListItem', position: 2, name: this.form.title, item: `https://www.smartutilitiesai.com${this.form.routePath}` },
        ],
      },
    };
    this.jsonLdRaw = JSON.stringify(templates[type] ?? {}, null, 2);
    this.validateJsonLd();
  }

  updateSearchQuery(value: string): void {
    this.searchQuery.set(value);
    this.goToPage(1);
  }

  updateFilterModule(value: SeoModule | 'all'): void {
    this.filterModule.set(value);
    this.goToPage(1);
  }

  updateFilterStatus(value: SeoStatus | 'all'): void {
    this.filterStatus.set(value);
    this.goToPage(1);
  }

  updateFilterSource(value: SeoSourceFilter): void {
    this.filterSource.set(value);
    this.goToPage(1);
  }

  updateFilterIndexed(value: SeoIndexedFilter): void {
    this.filterIndexed.set(value);
    this.goToPage(1);
  }

  updateSortBy(value: SeoSortOption): void {
    this.sortBy.set(value);
    this.goToPage(1);
  }

  updatePageSize(value: number | string): void {
    const size = Number(value) || 20;
    this.pageSize.set(size);
    this.goToPage(1);
  }

  clearFilters(): void {
    this.searchQuery.set('');
    this.filterModule.set('all');
    this.filterStatus.set('all');
    this.filterSource.set('all');
    this.filterIndexed.set('all');
    this.sortBy.set('module');
    this.pageSize.set(20);
    this.goToPage(1);
  }

  goToPage(page: number): void {
    const total = this.totalPages();
    this.currentPage.set(Math.min(Math.max(page, 1), total));
  }

  prevPage(): void { this.goToPage(this.safeCurrentPage() - 1); }
  nextPage(): void { this.goToPage(this.safeCurrentPage() + 1); }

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

  private matchesFilters(
    page: SeoPageEntry,
    filters: {
      q: string;
      mod: SeoModule | 'all';
      stat: SeoStatus | 'all';
      source: SeoSourceFilter;
      indexed: SeoIndexedFilter;
    }
  ): boolean {
    const title = (page.record?.title || page.defaultTitle || '').toLowerCase();
    const description = (page.record?.description || '').toLowerCase();
    const route = page.routePath.toLowerCase();
    const isActive = page.record?.isActive ?? true;

    if (filters.mod !== 'all' && page.module !== filters.mod) return false;
    if (filters.stat !== 'all' && page.status !== filters.stat) return false;
    if (filters.source !== 'all' && page.source !== filters.source) return false;
    if (filters.indexed === 'active' && !isActive) return false;
    if (filters.indexed === 'hidden' && isActive) return false;

    if (
      filters.q &&
      !route.includes(filters.q) &&
      !title.includes(filters.q) &&
      !description.includes(filters.q)
    ) {
      return false;
    }

    return true;
  }

  private comparePages(a: SeoPageEntry, b: SeoPageEntry, sortBy: SeoSortOption): number {
    const titleA = (a.record?.title || a.defaultTitle || '').toLowerCase();
    const titleB = (b.record?.title || b.defaultTitle || '').toLowerCase();
    const routeA = a.routePath.toLowerCase();
    const routeB = b.routePath.toLowerCase();
    const statusRank: Record<SeoStatus, number> = { complete: 0, partial: 1, missing: 2 };

    switch (sortBy) {
      case 'route-desc':
        return routeB.localeCompare(routeA);
      case 'route-asc':
      case 'module':
        return routeA.localeCompare(routeB);
      case 'title-asc':
        return titleA.localeCompare(titleB);
      case 'title-desc':
        return titleB.localeCompare(titleA);
      case 'status': {
        const diff = statusRank[a.status] - statusRank[b.status];
        return diff !== 0 ? diff : routeA.localeCompare(routeB);
      }
      default:
        return routeA.localeCompare(routeB);
    }
  }

  private registryAsRecord(entry: SeoPageEntry): SeoRecord {
    const reg = SEO_REGISTRY[entry.routePath];
    return {
      routePath:     entry.routePath,
      title:         reg?.title ?? entry.defaultTitle,
      description:   reg?.description ?? '',
      canonicalPath: reg?.canonicalPath ?? entry.routePath,
      robots:        reg?.robots ?? 'index,follow',
      ogType:        reg?.ogType ?? 'website',
      ogImage:       reg?.ogImage ?? 'https://www.smartutilitiesai.com/assets/og/default.png',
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
