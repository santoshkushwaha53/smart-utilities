import { bootstrapApplication } from '@angular/platform-browser';
import { provideAnimations } from '@angular/platform-browser/animations';
import { AppComponent } from './app/app.component';
import { provideRouter } from '@angular/router';
import 'zone.js';
import { provideIonicAngular } from '@ionic/angular/standalone';
bootstrapApplication(AppComponent, {
  providers: [
    provideAnimations(),
    provideRouter([]),
    provideIonicAngular({})
  ]
});