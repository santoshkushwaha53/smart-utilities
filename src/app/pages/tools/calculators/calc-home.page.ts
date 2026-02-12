import { Component, computed, signal } from "@angular/core";
import { CommonModule } from "@angular/common";
import { RouterLink } from "@angular/router";
import { FormsModule } from "@angular/forms";

import {
  CALC_CARDS,
  CALC_CATEGORIES,
  SEGMENT_PAGES,
  groupByCategory,
  type CalcCategory,
  type CalcCard,
} from "./calc-catalog";

type SegmentId = "finance" | "work" | "shopping" | "combo";

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: "./calc-home.page.html",
  styleUrls: ["./calc-home.page.scss"],
})
export class CalcHomePage {
  q = signal<string>("");
  activeCat = signal<CalcCategory | "All">("All");

  // ✅ selected quick page
  activeSeg = signal<SegmentId>("finance");

  cats = CALC_CATEGORIES;
  segments = SEGMENT_PAGES;

  // Map quick page -> category focus
  private segToCat(seg: SegmentId): CalcCategory | "All" {
    if (seg === "finance") return "Finance";
    if (seg === "work") return "Work";
    if (seg === "shopping") return "Shopping";
    if (seg === "combo") return "Combo";
    return "All";
  }

  // ✅ Cards filtered by quick page + optional category dropdown + search
  filtered = computed(() => {
    const query = this.q().trim().toLowerCase();
    const cat = this.activeCat();
    const segCat = this.segToCat(this.activeSeg());

    return CALC_CARDS.filter((c) => {
      // Quick page filter (dominant)
      if (segCat !== "All" && c.category !== segCat) return false;

      // Category dropdown (optional extra filter)
      if (cat !== "All" && c.category !== cat) return false;

      if (!query) return true;
      const hay = `${c.title} ${c.desc} ${c.keywords.join(" ")}`.toLowerCase();
      return hay.includes(query);
    });
  });

  groups = computed(() => groupByCategory(this.filtered()));

  setCat(v: any) {
    this.activeCat.set(v);
  }

  // ✅ when quick page clicked, auto-set category dropdown
  setSegment(seg: SegmentId) {
    this.activeSeg.set(seg);
    const autoCat = this.segToCat(seg);
    this.activeCat.set(autoCat);
  }

  // ✅ cards go to segment calculator page (NOT calc-detail)
  linkFor(x: CalcCard) {
    switch (x.category) {
      case "Finance":
        return ["/tools/calculators/finance", x.slug];
      case "Work":
        return ["/tools/calculators/work", x.slug];
      case "Shopping":
        return ["/tools/calculators/shopping", x.slug];
      case "Combo":
      default:
        return ["/tools/calculators/combo", x.slug];
    }
  }
}
