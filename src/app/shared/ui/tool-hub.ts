import { Component, input } from "@angular/core";
import { RouterLink } from "@angular/router";
import { IconComponent } from "./icon";

export type HubTool = { title: string; desc: string; link: string; icon: string; words?: string };
export type HubGroup = { title: string; tab?: string; tools: HubTool[] };
export type Hub = {
  title: string;
  tone: string;
  search: string;
  groups: HubGroup[];
  /** found by searching but not listed on the page */
  extra?: HubTool[];
  faqs?: { q: string; a: string }[];
  note?: string;
};

export const tool = (title: string, desc: string, link: string, icon: string, words = ""): HubTool => ({ title, desc, link, icon, words });

/** Same home page as PDF and Audio/video: title, search, category tabs, then the grouped list. */
@Component({
  standalone: true,
  selector: "app-tool-hub",
  imports: [RouterLink, IconComponent],
  templateUrl: "./tool-hub.html",
  styleUrls: ["./tool-hub.scss"],
})
export class ToolHubComponent {
  readonly hub = input.required<Hub>();
  query = "";
  /** title of the chosen tab, empty for All */
  active = "";

  shown(): HubGroup[] {
    const groups = this.hub().groups;
    return this.active ? groups.filter((g) => g.title === this.active) : groups;
  }

  results(): HubTool[] {
    const terms = this.query.toLowerCase().split(/\s+/).filter(Boolean);
    const h = this.hub();
    const all = [...h.groups.flatMap((g) => g.tools), ...(h.extra ?? [])];
    const seen = new Set<string>();
    return all.filter((x) => {
      if (seen.has(x.link)) return false;
      const text = `${x.title} ${x.desc} ${x.words}`.toLowerCase();
      if (!terms.every((w) => text.includes(w))) return false;
      seen.add(x.link);
      return true;
    }).slice(0, 60);
  }
}
