import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { PrivateMessengerPage } from '../../../private-messenger/private-messenger.page';

@Component({
  selector: 'app-car-connect-signal-page',
  standalone: true,
  imports: [CommonModule, PrivateMessengerPage],
  templateUrl: './car-connect-signal.page.html',
  styleUrl: './car-connect-signal.page.scss'
})
export class CarConnectSignalPage {}
