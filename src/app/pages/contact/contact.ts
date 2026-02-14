import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

@Component({
  standalone: true,
  selector: 'app-contact',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './contact.html',
  styleUrl: './contact.scss',
})
export class ContactPage {
  // change this later to your real email
  supportEmail = 'support@smartutilitiesai.com';

  name = '';
  email = '';
  message = '';

  submit() {
    // mailto works without backend (good for MVP + AdSense trust)
    const subject = encodeURIComponent('SmartUtilities Contact Request');
    const body = encodeURIComponent(
      `Name: ${this.name}\nEmail: ${this.email}\n\nMessage:\n${this.message}\n`
    );

   (globalThis as any).location.href =
  `mailto:${this.supportEmail}?subject=${subject}&body=${body}`;

  }
}
