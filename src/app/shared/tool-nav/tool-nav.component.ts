import { Location } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs/operators';
import { DEFAULT_GROUP, NAV_GROUPS } from './tool-nav.data';

/** Back button and breadcrumb above a tool; "Go" links to related tools below it. */
@Component({
  selector: 'app-tool-nav',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './tool-nav.component.html',
  styleUrls: ['./tool-nav.component.scss'],
})
export class ToolNavComponent {
  readonly place = input<'top' | 'bottom'>('top');

  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly url = signal(this.clean(this.router.url));
  /** pages opened inside the app, so Back never leaves the site */
  private visits = 0;

  readonly show = computed(() => this.url().startsWith('/tools'));
  readonly group = computed(() => NAV_GROUPS.find((g) => this.url() === g.path || this.url().startsWith(g.path + '/')) ?? DEFAULT_GROUP);
  readonly isHub = computed(() => this.url() === this.group().path);
  readonly related = computed(() => this.group().links.filter((l) => l.path !== this.url()).slice(0, 4));

  constructor() {
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe((e) => {
        this.visits++;
        this.url.set(this.clean(e.urlAfterRedirects));
      });
  }

  back(): void {
    if (this.visits > 1) {
      this.location.back();
      return;
    }
    // opened directly from a link: go one level up
    this.router.navigateByUrl(this.isHub() ? '/' : this.group().path);
  }

  private clean(url: string): string {
    return url.split(/[?#]/)[0];
  }
}
