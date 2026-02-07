import { Component, OnInit, inject } from "@angular/core";
import { SeoService } from "../../shared/seo/seo.service";
import { RouterLink } from '@angular/router';
@Component({
  selector: "app-learn-more-page",
  standalone: true,
  templateUrl: "./learn-more.page.html",
    imports: [ RouterLink],
  styleUrls: ["./learn-more.page.scss"],
})
export class LearnMorePage implements OnInit {
  private seo = inject(SeoService);

  ngOnInit(): void {
    this.seo.apply({
  title: "About SmartUtilities | Learn More",
  description:
    "SmartUtilities is a privacy-first online toolbox to format data, beautify code, generate QR codes, and process images — directly in your browser.",
  canonicalPath: "/learn-more",
  robots: "index,follow",
  ogType: "website",
  twitterCard: "summary_large_image",
  jsonLd: {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    name: "About SmartUtilities",
    url: "https://smartutilities.dev/learn-more",
    description:
      "Privacy-first online toolbox to format data, beautify code, generate QR codes, and process images.",
    isPartOf: { "@type": "WebSite", name: "SmartUtilities", url: "https://smartutilities.dev" }
  }
});

  }
}
