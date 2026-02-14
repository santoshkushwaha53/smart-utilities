import { CommonModule } from '@angular/common';
import { Component, Input, ViewEncapsulation } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { filter, startWith, switchMap, of, Observable } from 'rxjs';
import { WidgetService, WidgetVM } from '../../core/widget/widget.service';

@Component({
  standalone: true,
  selector: 'app-tool-widgets',
  imports: [CommonModule],
  templateUrl: './tool-widgets.component.html',
  styleUrl: './tool-widgets.component.scss',
  encapsulation: ViewEncapsulation.None,
})
export class ToolWidgetsComponent {
  @Input() routeOverride = '';

  /** ✅ Strongly typed */
  vm$: Observable<WidgetVM | null>;

  constructor(private router: Router, private widget: WidgetService) {
    this.vm$ = this.router.events.pipe(
      filter(e => e instanceof NavigationEnd),
      startWith(null),
      switchMap(() => {
        const url = (this.routeOverride || this.router.url || '/')
          .split('?')[0]
          .split('#')[0];

        const isToolRoute =
          url === '/tools' ||
          url.startsWith('/tools/') ||
          url.startsWith('/dev-tools') ||
          url.startsWith('/social-tools') ||
          url.startsWith('/pdf-tools');

        if (!isToolRoute) return of(null);

        return this.widget.getForUrl(url);
      })
    );
  }
}
