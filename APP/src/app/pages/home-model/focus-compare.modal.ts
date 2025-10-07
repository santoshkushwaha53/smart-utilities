import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule, ModalController } from '@ionic/angular';

export type FocusBucket = 'career' | 'love' | 'health' | 'family';

@Component({
  selector: 'app-focus-compare-modal',
  standalone: true,
  imports: [CommonModule, IonicModule],
  templateUrl: './focus-compare.modal.html',
  styleUrls: ['./focus-compare.modal.scss'],
})
export class FocusCompareModalComponent {
  @Input() bucket!: FocusBucket;
  @Input() data!: { yesterday: number; today: number; tomorrow: number };

  constructor(private modalCtrl: ModalController) {}

  get title(): string {
    const cap = this.bucket?.charAt(0).toUpperCase() + this.bucket?.slice(1);
    return `${cap}: Compare`;
  }

  get series() {
    return [
      { label: 'Yesterday', value: this.data?.yesterday ?? 0 },
      { label: 'Today',     value: this.data?.today ?? 0 },
      { label: 'Tomorrow',  value: this.data?.tomorrow ?? 0 },
    ];
  }

  close() { this.modalCtrl.dismiss(); }
}
