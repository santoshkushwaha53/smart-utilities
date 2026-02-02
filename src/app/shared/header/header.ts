import { Component, HostListener, HostBinding, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { ThemeService } from '../../core/theme.service'; // ✅ adjust path if needed

type Accent = 'purple' | 'blue' | 'pink' | 'orange' | 'cyan' | 'green';
type MenuItem = { label: string; path: string; accent?: Accent };
type MenuGroup = { title: string; items: MenuItem[] };

@Component({
  standalone: true,
  selector: 'app-header',
  imports: [CommonModule, RouterLink, RouterLinkActive],
  templateUrl: './header.html',
  styleUrl: './header.scss',
})
export class HeaderComponent {
  theme = inject(ThemeService);         // ✅ global theme service
  theme$ = this.theme.theme$;           // if you want to show label with async

  menuOpen = false;

  // ✅ lock scroll WITHOUT document: add class on <html> wrapper? Not possible without DOM.
  // So we lock scroll by using fixed backdrop + drawer and preventing page interaction.
  // Also: we add a class on the component host; if your app shell is the scroll container,
  // you can move overflow lock there later.
  @HostBinding('class.menu-open') get hostMenuOpen() { return this.menuOpen; }

  groups: MenuGroup[] = [
    { title: 'HASHING & SECURITY', items: [{ label: 'Hash Generator', path: '/tools/hash-generator', accent: 'purple' }] },
    {
      title: 'IMAGE TOOLS',
      items: [
        { label: 'Image Editor', path: '/tools/image-editor', accent: 'pink' },
        { label: 'Image Converter', path: '/tools/image-converter', accent: 'blue' },
        { label: 'Image Compressor', path: '/tools/image-compressor', accent: 'cyan' },
      ],
    },
    {
      title: 'FILE CONVERSION',
      items: [
        { label: 'Image to PDF', path: '/tools/image-to-pdf', accent: 'orange' },
        { label: 'PDF Tools', path: '/tools/pdf-tools', accent: 'purple' },
        { label: 'Office Converter', path: '/tools/office-converter', accent: 'green' },
      ],
    },
    { title: 'DEVELOPER TOOLS', items: [{ label: 'Dev Tools', path: '/dev-tools', accent: 'green' }] },
  ];

  openMenu() { this.menuOpen = true; }
  closeMenu() { this.menuOpen = false; }

  @HostListener('window:keydown', ['$event'])
 onKeydown(e: any) {
    if (e?.key === 'Escape' && this.menuOpen) this.closeMenu();
  }
}
