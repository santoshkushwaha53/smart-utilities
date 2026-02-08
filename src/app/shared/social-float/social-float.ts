import { Component, OnInit, Inject } from "@angular/core";
import { CommonModule, DOCUMENT } from "@angular/common";
import { Router, NavigationEnd } from "@angular/router";
import { filter } from "rxjs/operators";

@Component({
  standalone: true,
  selector: "app-social-float",
  imports: [CommonModule],
  templateUrl: "./social-float.html",
  styleUrl: "./social-float.scss",
})
export class SocialFloatComponent implements OnInit {
  rawUrl = "";
  rawText = "";

  encUrl = "";
  encText = "";

  constructor(private router: Router, @Inject(DOCUMENT) private doc: Document) {}

  ngOnInit(): void {
    this.buildShareMessage();

    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(() => this.buildShareMessage());
  }

  private buildShareMessage(): void {
    this.rawUrl = this.doc.location.href;

    const metaDesc = this.doc
      .querySelector('meta[name="description"]')
      ?.getAttribute("content")
      ?.trim();

    const ogTitle = this.doc
      .querySelector('meta[property="og:title"]')
      ?.getAttribute("content")
      ?.trim();

    const h1 = this.doc.querySelector("h1")?.textContent?.trim();

    const message =
      metaDesc ||
      ogTitle ||
      (h1 ? `${h1} — SmartUtilitiesAI` : "SmartUtilitiesAI — Privacy-first online tools");

    this.rawText = `✨ ${message}`;

    this.encUrl = encodeURIComponent(this.rawUrl);
    this.encText = encodeURIComponent(this.rawText);
  }

  copyLink(): void {
    const text = `${this.rawText}\n${this.rawUrl}`;
    const win = this.doc.defaultView;
    const clipboard = win?.navigator?.clipboard;

    if (clipboard?.writeText) {
      clipboard.writeText(text);
      return;
    }

    const ta = this.doc.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    this.doc.body.appendChild(ta);
    ta.select();
    this.doc.execCommand("copy");
    this.doc.body.removeChild(ta);
  }
}
