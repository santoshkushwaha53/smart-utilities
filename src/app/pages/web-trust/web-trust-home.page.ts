import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WEB_TRUST_TOOLS, WebTrustToolItem } from './web-trust.data';

@Component({
  selector: 'app-web-trust-home-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './web-trust-home.page.html',
  styleUrls: ['./web-trust-home.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WebTrustHomePage {
  protected readonly q = signal('');
  protected readonly activeCategory = signal<
    'All' | 'Website Safety' | 'Website Intelligence' | 'Network & Speed'
  >('All');

  protected readonly tools = WEB_TRUST_TOOLS;

  protected readonly filtered = computed(() => {
    const query = this.q().trim().toLowerCase();
    const category = this.activeCategory();

    return this.tools.filter((item) => {
      const matchesCategory = category === 'All' || item.category === category;
      const hay =
        `${item.title} ${item.short} ${item.description} ${item.category}`.toLowerCase();
      const matchesQuery = !query || hay.includes(query);
      return matchesCategory && matchesQuery;
    });
  });

  protected setCategory(
    category: 'All' | 'Website Safety' | 'Website Intelligence' | 'Network & Speed'
  ): void {
    this.activeCategory.set(category);
  }

  protected getToolRoute(item: WebTrustToolItem): string | any[] {
    return item.route || ['/tools/web-trust', item.slug];
  }
}