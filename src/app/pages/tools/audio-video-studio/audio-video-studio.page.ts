import { Component } from "@angular/core";
import { RouterLink } from "@angular/router";
import { IconComponent } from "../../../shared/ui/icon";
import { AUDIO_VIDEO_TOOLS, AvCategory } from "./audio-video-studio.registry";

type Row = { slug: string; title: string; desc: string; icon: string };
type Group = { key: AvCategory; title: string; rows: Row[] };

const r = (slug: string, title: string, desc: string, icon: string): Row => ({ slug, title, desc, icon });

@Component({
  standalone: true,
  selector: "app-audio-video-studio",
  imports: [RouterLink, IconComponent],
  templateUrl: "./audio-video-studio.page.html",
  styleUrls: ["./audio-video-studio.page.scss"],
})
export class AudioVideoStudioPage {
  query = "";
  active: AvCategory | "all" = "all";

  readonly chips: { key: AvCategory | "all"; label: string }[] = [
    { key: "all", label: "All" }, { key: "video", label: "Video" }, { key: "audio", label: "Audio" }, { key: "creator", label: "Create" },
  ];

  private readonly groups: Group[] = [
    { key: "video", title: "Video", rows: [
      r("video-trim-split", "Trim or split video", "Cut the start, end or middle", "scissors"),
      r("video-editor", "Video editor", "Rotate, speed, mute, flip", "video"),
      r("video-converter", "Convert video", "MP4, WebM, social sizes", "video"),
      r("gif-maker", "GIF maker", "Video to GIF", "image"),
      r("thumbnail", "Thumbnail maker", "Save a frame as a picture", "image"),
      r("merge-media", "Merge", "Join videos or audio", "merge"),
    ] },
    { key: "audio", title: "Audio", rows: [
      r("text-to-voice", "Text to voice", "Indian and world languages, on your device", "mic"),
      r("extract-audio", "Extract audio", "Video to MP3, M4A or WAV", "music"),
      r("trim-audio", "Trim or split audio", "Trim, fade, remove silence", "scissors"),
      r("convert-audio", "Convert audio", "MP3, WAV, AAC, OGG", "music"),
      r("audio-booster", "Audio booster", "Louder and clearer", "music"),
    ] },
    { key: "creator", title: "Create and record", rows: [
      r("screen-recorder", "Screen recorder", "Screen, mic and webcam", "screen"),
      r("creative-video-maker", "Creative video maker", "Photos and music to video", "video"),
      r("animation-video", "Animation video", "Motion effects and captions", "video"),
      r("ai-voice-story-studio", "AI voice story", "Text to narration", "mic"),
      r("story-audio-reader", "Story audio reader", "Listen to any text", "mic"),
      r("media-download-studio", "Media downloads", "Your own and public files", "download"),
    ] },
  ];

  link(slug: string): string {
    return AUDIO_VIDEO_TOOLS.find((x) => x.slug === slug)!.route;
  }

  /** The Reel Maker banner steps aside when the visitor is looking for something else. */
  showReel(): boolean {
    return !this.query.trim() && (this.active === "all" || this.active === "creator");
  }

  shown(): Group[] {
    const terms = this.query.toLowerCase().split(/\s+/).filter(Boolean);
    const reel = r("resize-aspect", "Reel Maker", "Clips and photos to a 9:16 video", "video");
    return this.groups
      .filter((g) => this.active === "all" || g.key === this.active)
      .map((g) => ({
        ...g,
        rows: (terms.length && g.key === "creator" ? [reel, ...g.rows] : g.rows).filter((x) => {
          const extra = AUDIO_VIDEO_TOOLS.find((a) => a.slug === x.slug)!;
          const text = `${x.title} ${x.desc} ${extra.title} ${extra.desc} ${(extra.badges ?? []).join(" ")}`.toLowerCase();
          return terms.every((w) => text.includes(w));
        }),
      }))
      .filter((g) => g.rows.length);
  }
}
