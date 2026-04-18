import { Component, OnInit, inject } from "@angular/core";
import { RouterModule } from "@angular/router";
import { Title, Meta } from "@angular/platform-browser";

@Component({
  standalone: true,
  selector: "app-not-found-page",
  imports: [RouterModule],
  templateUrl: "./not-found.page.html",
  styleUrls: ["./not-found.page.scss"],
})
export class NotFoundPage implements OnInit {
  private title = inject(Title);
  private meta = inject(Meta);

  ngOnInit(): void {
    this.title.setTitle("404 — Page Not Found | SmartUtilitiesAI");
    this.meta.updateTag({ name: "description", content: "The page you are looking for does not exist. Browse our free online tools for PDF, images, QR codes, AI prompts, and more." });
    this.meta.updateTag({ name: "robots", content: "noindex,follow" });
  }
}
