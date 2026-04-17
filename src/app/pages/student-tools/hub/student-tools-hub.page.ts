// ============================================================
// FILE: src/app/pages/student-tools/hub/student-tools-hub.page.ts
// ============================================================
import { CommonModule } from "@angular/common";
import { Component, computed, inject, OnDestroy, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";
import { TrustHeroService } from "../../../shared/trust-hero/trust-hero.service";
import {
  STUDENT_SECTIONS,
  MOST_USEFUL,
  HUB_FAQS,
  StudentSection,
  StudentTool,
} from "../student-tools.data";

@Component({
  standalone: true,
  selector: "app-student-tools-hub",
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: "./student-tools-hub.page.html",
  styleUrls: ["./student-tools-hub.page.scss"],
})
export class StudentToolsHubPage implements OnDestroy {
  private trustHero = inject(TrustHeroService);

  sections: StudentSection[] = STUDENT_SECTIONS;
  mostUseful: StudentTool[] = MOST_USEFUL;
  faqs = HUB_FAQS;

  searchQuery = signal("");
  openFaq = signal<number | null>(0);

  readonly filteredSections = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    if (!q) return this.sections;
    return this.sections.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.desc.toLowerCase().includes(q)
    );
  });

  readonly filteredTools = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    if (!q) return [];
    return this.mostUseful.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.desc.toLowerCase().includes(q)
    );
  });

  readonly hasSearchResults = computed(
    () => this.searchQuery().trim().length > 0
  );

  readonly trustChips = [
    "100% Free",
    "No Sign-up",
    "Privacy-first",
    "Works on Mobile",
    "No Upload to Server",
  ];

  constructor() {
    this.trustHero.set({
      enabled: true,
      title: "Student Success Toolkit",
      subtitle:
        "Everything students need — exam prep, assignments, applications, quick submit, and academic calculators. Powered by browser-based tools. No uploads. No tracking.",
      showFeatures: true,
      features: [
        { accent: "green", icon: "shield", title: "100% Private", desc: "Files stay on your device" },
        { accent: "purple", icon: "wand", title: "No Sign-up", desc: "Open any tool instantly" },
        { accent: "cyan", icon: "clock", title: "Works on Mobile", desc: "Optimised for phones & tablets" },
      ],
    });
  }

  ngOnDestroy() {
    this.trustHero.clear();
  }

  toggleFaq(i: number) {
    this.openFaq.update((v) => (v === i ? null : i));
  }

  onSearch(val: string) {
    this.searchQuery.set(val);
  }

  trackByRoute(_: number, item: StudentTool | StudentSection) {
    return item.route;
  }
}
