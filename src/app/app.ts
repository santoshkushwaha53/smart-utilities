import { Component, signal, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AsyncPipe } from '@angular/common';
import { ThemeService } from './core/theme.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, AsyncPipe],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly title = signal('smart-utilities');

  // ✅ no "used before init" issue
  private readonly themeSvc = inject(ThemeService);
  theme$ = this.themeSvc.theme$;

  // optional: expose service if you want to call themeSvc.toggle() in template
  theme = this.themeSvc;
}
