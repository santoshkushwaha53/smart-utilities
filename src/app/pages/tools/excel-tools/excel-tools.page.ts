import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { RouterModule } from '@angular/router';

@Component({
  standalone: true,
  selector: 'app-excel-tools-page',
  imports: [CommonModule, RouterModule],
  templateUrl: './excel-tools.page.html',
  styleUrl: './excel-tools.page.scss',
})
export class ExcelToolsPage {}
