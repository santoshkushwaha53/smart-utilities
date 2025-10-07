import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { RouterLink } from '@angular/router';
import { DockComponent } from '../../../shared/doc/dock.component';
import { HeaderComponent } from '../../../shared/doc/header.component';
import { BackgroundEffectsComponent } from 'src/shared/background-effects/background-effects.component';

type Context = 'Horoscope' | 'Birth Chart' | 'Moon & Venus';

@Component({
  selector: 'app-compatibility',
  standalone: true,
  imports: [CommonModule, IonicModule, RouterLink, HeaderComponent, DockComponent, BackgroundEffectsComponent],
  templateUrl: './compatibility.page.html',
  styleUrls: ['./compatibility.page.scss'],
})
export class CompatibilityPage {
  isModalOpen = false;
  modalTitle: Context = 'Horoscope';
  modalSymbol = 'Leo';

  readonly zodiac = ['♈','♉','♊','♋','♌','♍','♎','♏','♐','♑','♒','♓'];
  readonly planets = ['☉','☽','☿','♀','♂','♃','♄','♅','♆','♇','☊','☋'];
  readonly phasesHearts = ['🌑','🌒','🌓','🌔','🌕','🌖','🌗','🌘','💖','💕','💗','💝'];

  openWheelModal(context: Context, symbol?: string, ev?: Event) {
    ev?.stopPropagation(); // don’t trigger routerLink
    this.modalTitle = context;
    if (symbol) this.modalSymbol = this.prettyName(symbol);
    this.isModalOpen = true;
  }
  closeWheelModal() { this.isModalOpen = false; }

  private prettyName(sym: string): string {
    const z: Record<string,string> = {
      '♈':'Aries','♉':'Taurus','♊':'Gemini','♋':'Cancer','♌':'Leo','♍':'Virgo',
      '♎':'Libra','♏':'Scorpio','♐':'Sagittarius','♑':'Capricorn','♒':'Aquarius','♓':'Pisces'
    };
    const p: Record<string,string> = {
      '☉':'Sun','☽':'Moon','☿':'Mercury','♀':'Venus','♂':'Mars','♃':'Jupiter','♄':'Saturn',
      '♅':'Uranus','♆':'Neptune','♇':'Pluto','☊':'North Node','☋':'South Node'
    };
    const f: Record<string,string> = {
      '🌑':'New Moon','🌒':'Waxing Crescent','🌓':'First Quarter','🌔':'Waxing Gibbous',
      '🌕':'Full Moon','🌖':'Waning Gibbous','🌗':'Last Quarter','🌘':'Waning Crescent',
      '💖':'Romance','💕':'Affection','💗':'Attraction','💝':'Devotion'
    };
    return z[sym] ?? p[sym] ?? f[sym] ?? sym;
  }
}
