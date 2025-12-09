import { Component, Input, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-admin-header',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './admin-header.component.html',
  styleUrls: ['./admin-header.component.scss'],
})
export class AdminHeaderComponent {
  @Input() pageTitle = '';
  @Input() pageSubtitle = '';
  @Input() showDashboardButton = true;

  private router = inject(Router);
  private auth = inject(AuthService);

  get adminName(): string {
    // you only store email + role, so use email as display name
    return localStorage.getItem('user_email') || 'Admin';
  }

  goDashboard() {
    this.router.navigate(['/dashboard']);
  }

  logout() {
    this.auth.logout();
    this.router.navigate(['/signin']);
  }


get adminRole(): string {
  return (localStorage.getItem('user_role') || 'Admin').toString();
}

get adminInitial(): string {
  const email = this.adminName || '';
  const firstChar = email.trim().charAt(0);
  return firstChar ? firstChar.toUpperCase() : 'A';
}

}
