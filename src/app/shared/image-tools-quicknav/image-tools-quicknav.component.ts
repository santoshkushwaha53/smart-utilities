import { CommonModule } from '@angular/common';
import { Component, Input, ViewEncapsulation } from '@angular/core';
import { RouterModule } from '@angular/router';

type ImgQuickLink = { title: string; path: string; icon: 'home'|'compress'|'resize'|'crop'|'convert'|'id' };

@Component({
  standalone: true,
  selector: 'app-image-tools-quicknav',
  imports: [CommonModule, RouterModule],
  templateUrl: './image-tools-quicknav.component.html',
  styleUrl: './image-tools-quicknav.component.scss',
  encapsulation: ViewEncapsulation.None,
})
export class ImageToolsQuicknavComponent {
  /** Current tool route (used to highlight active) */
  @Input() activePath: string = '';

  /** Show sticky bottom bar on mobile */
  @Input() stickyMobile: boolean = true;

  links: ImgQuickLink[] = [
    { title: 'Image Tools', path: '/tools/image-tools', icon: 'home' },
    { title: 'Compress',    path: '/tools/image-tools/compress', icon: 'compress' },
    { title: 'Resize',      path: '/tools/image-tools/resize',   icon: 'resize' },
    { title: 'Crop',        path: '/tools/image-tools/crop',     icon: 'crop' },
    { title: 'Convert',     path: '/tools/image-tools/convert',  icon: 'convert' },
    { title: 'Passport',    path: '/tools/image-tools/passport-photo', icon: 'id' },
  ];

  isActive(path: string) {
    return !!this.activePath && this.activePath.startsWith(path);
  }
}
