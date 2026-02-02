import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ToolShellComponent } from '../shared/tool-shell.component';

type Card = {
  title: string;
  desc: string;
  href: string;
  badge: string;
  icon: 'format' | 'beautify' | 'db' | 'convert' | 'validate' | 'handy';
};

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, ToolShellComponent],
  templateUrl: './dev-tools-home.page.html',
  styleUrl: './dev-tools-home.page.scss',
})
export class DevToolsHomePage {
  q = '';

  cards: readonly Card[] = [
    { title: 'Data Formatters', badge: 'Popular', href: '/dev-tools/data-formatters', desc: 'JSON, XML, YAML, CSV table viewer, Markdown preview, and text cleaner.', icon: 'format' },
    { title: 'Code Beautifiers', badge: 'Daily', href: '/dev-tools/code-beautifiers', desc: 'Beautify JS, TS, HTML, CSS, C#, Java, Python, and SQL styles.', icon: 'beautify' },
    { 
  title: 'Database & Query Tools',
  badge: 'Pro',
  href: '/dev-tools/db-query/sql-beautifier',   // ✅ open default tool directly
  desc: 'SQL readability helpers, indentation, EXPLAIN helper and keyword highlighting.',
  icon: 'db'
},
// { title: 'Convert Between Formats', badge: 'High value', href: '/dev-tools/convert', desc: 'JSON↔XML, JSON↔YAML, CSV↔JSON conversions (no backend).', icon: 'convert' },
//     { title: 'Validation + Lint', badge: 'Smart', href: '/dev-tools/validate', desc: 'Validate JSON, XML, YAML with exact errors and quick fixes.', icon: 'validate' },
//     { title: 'Handy Tools', badge: 'Must-have', href: '/dev-tools/handy-tools', desc: 'Base64, URL encode, JWT decode, UUID, Hash, Regex tester, Diff checker.', icon: 'handy' },
  ];

  get filtered(): readonly Card[] {
    const q = this.q.trim().toLowerCase();
    if (!q) return this.cards;
    return this.cards.filter(c =>
      (c.title + ' ' + c.desc + ' ' + c.badge).toLowerCase().includes(q)
    );
  }
}
