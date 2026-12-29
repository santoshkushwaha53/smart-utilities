import { Component } from "@angular/core";
import { RouterLink } from "@angular/router";
import { IconComponent } from "../../shared/ui/icon";

type Tool = { title: string; desc: string; link: string; icon: string; words?: string };

const t = (title: string, path: string, icon: string, desc = "", words = ""): Tool =>
  ({ title, desc, icon, words, link: "/tools/image-tools/" + path });

@Component({
  standalone: true,
  selector: "app-image-tools",
  imports: [RouterLink, IconComponent],
  templateUrl: "./image-tools.page.html",
  styleUrl: "./image-tools.page.scss",
})
export class ImageToolsPage {
  query = "";

  readonly main: Tool[] = [
    t("Compress", "image-compressor", "compress", "Make a picture file smaller", "reduce size kb"),
    t("Resize", "resize-image/custom", "image", "Set an exact width and height", "dimensions instagram a4"),
    t("Remove background", "remove-background/remove-bg", "layers", "Cut out the person or product", "bg transparent"),
    t("Crop", "crop", "crop", "Keep only the part you need", "cut trim"),
    t("Passport photo", "passport-photo", "image", "Passport and ID photo sizes", "visa id"),
    t("Enhance photo", "enhance", "edit", "Sharpen, denoise and brighten", "sharpen denoise brightness contrast colors"),
  ];

  readonly more: Tool[] = [
    t("Filters and effects", "filters/grayscale", "edit", "Black and white, sepia, pixelate", "grayscale sepia invert duotone vignette"),
    t("Add text", "add-text", "edit", "Write on a photo", "caption meme"),
    t("Rotate", "rotate-image", "rotate", "Fix the direction of a picture", "turn"),
    t("Flip", "flip-image", "split", "Mirror left to right or top to bottom", "mirror"),
    t("Blur", "blur-image", "image", "Blur a picture", "hide"),
    t("Blur background", "remove-background/blur-bg", "layers", "Keep the person sharp", "portrait bokeh"),
    t("Photo to painting", "photo-to-painting", "edit", "Turn a photo into art", "oil watercolor sketch portrait"),
    t("Batch convert", "batch-convert", "layers", "Convert many images at once", "bulk zip"),
    t("Create GIF", "create-gif", "video", "Make a GIF from pictures", "animation"),
    t("RAW files", "raw-processor", "image", "Open and convert camera RAW", "cr2 nef arw dng"),
  ];

  readonly targets = ["JPG", "PNG", "WebP", "AVIF", "GIF", "BMP", "ICO"].map((f) =>
    t(f, "to-" + f.toLowerCase(), "image", "Convert a picture to " + f, "convert favicon")
  );

  readonly pairs = [
    "JPG PNG", "PNG JPG", "JPG WebP", "PNG WebP", "WebP JPG", "WebP PNG", "HEIC JPG",
    "AVIF JPG", "AVIF PNG", "JPG AVIF", "PNG AVIF", "GIF PNG",
  ].map((p) => {
    const [a, b] = p.split(" ");
    return t(`${a} to ${b}`, `${a}-to-${b}`.toLowerCase(), "image", `Convert ${a} to ${b}`, "convert");
  });

  results(): Tool[] {
    const terms = this.query.toLowerCase().split(/\s+/).filter(Boolean);
    return [...this.main, ...this.more, ...this.targets, ...this.pairs]
      .map((x) => (x.title.length <= 4 ? { ...x, title: "Convert to " + x.title } : x))
      .filter((x) => terms.every((w) => `${x.title} ${x.desc} ${x.words}`.toLowerCase().includes(w)));
  }
}
