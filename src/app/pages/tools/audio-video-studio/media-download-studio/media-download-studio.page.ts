import { CommonModule } from "@angular/common";
import {
  Component,
  OnDestroy,
  SecurityContext,
  computed,
  inject,
  signal,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { DomSanitizer, SafeResourceUrl } from "@angular/platform-browser";

type SourceType = "direct-file" | "platform-url" | "local-file";
type MediaKind = "video" | "audio" | "embed" | "unknown";
type PreviewMode = "video" | "audio" | "iframe" | "none";
type QueueStatus = "Loading" | "Ready" | "Error";

type QueueItem = {
  id: string;
  name: string;
  sourceLabel: string;
  kind: MediaKind;
  previewMode: PreviewMode;
  status: QueueStatus;
  url?: string;
  safeEmbedUrl?: SafeResourceUrl | null;
  file?: File;
  objectUrl?: string;
  mime?: string;
  sizeBytes?: number;
  sizeText?: string;
  durationText?: string;
  infoText?: string;
  error?: string;
  isDownloadable: boolean;
};

@Component({
  standalone: true,
  selector: "app-media-download-studio-page",
  imports: [CommonModule, FormsModule],
  templateUrl: "./media-download-studio.page.html",
  styleUrls: ["./media-download-studio.page.scss"],
})
export class MediaDownloadStudioPage implements OnDestroy {
  private sanitizer = inject(DomSanitizer);

  readonly sourceTypes = [
    {
      id: "direct-file" as SourceType,
      emoji: "📁",
      label: "Direct File",
      desc: "Paste direct MP4, WEBM, MP3, WAV, M4A and similar file URLs.",
    },
    {
      id: "platform-url" as SourceType,
      emoji: "🌐",
      label: "Platform URL",
      desc: "Paste YouTube, Vimeo, Instagram or Facebook page links for preview-only mode.",
    },
    {
      id: "local-file" as SourceType,
      emoji: "💻",
      label: "Local File",
      desc: "Upload your own audio or video files from this device.",
    },
  ];

  readonly workflowSteps = [
    {
      title: "Choose the correct mode",
      desc: "Direct File for real file URLs, Platform URL for preview-only links, or Local File for your own media.",
    },
    {
      title: "Preview the media",
      desc: "The page tries video, audio, or iframe preview depending on what the browser can actually support.",
    },
    {
      title: "See what works in browser-only mode",
      desc: "Real downloads work for local files and direct media URLs. Platform page links are preview-only.",
    },
    {
      title: "Save or open source",
      desc: "Download direct media, save your own files, or open the original page when browser-only download is not available.",
    },
  ];

  sourceMode = signal<SourceType>("direct-file");
  directFileUrl = "";
  platformPageUrl = "";

  items = signal<QueueItem[]>([]);
  activeItemId = signal<string | null>(null);
  stepsOpen = signal(false);

  readonly totalItems = computed(() => this.items().length);
  readonly hasItems = computed(() => this.totalItems() > 0);

  readonly activeItem = computed(() => {
    const id = this.activeItemId();
    return this.items().find((x) => x.id === id) ?? null;
  });

  setSource(type: SourceType): void {
    this.sourceMode.set(type);
  }

  openSteps(): void {
    this.stepsOpen.set(true);
  }

  closeSteps(): void {
    this.stepsOpen.set(false);
  }

  resetAll(): void {
    this.items().forEach((item) => {
      if (item.objectUrl) URL.revokeObjectURL(item.objectUrl);
    });

    this.items.set([]);
    this.activeItemId.set(null);
    this.directFileUrl = "";
    this.platformPageUrl = "";
  }

  async addDirectFileUrl(): Promise<void> {
    const raw = this.directFileUrl.trim();
    if (!raw) return;

    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      return;
    }

    const url = parsed.href;
    const isDirect = this.isDirectMediaUrl(url);
    const kind = this.detectUrlKind(url);
    const previewMode = this.detectPreviewMode(url, kind);

    const item: QueueItem = {
      id: this.makeId(),
      name: this.extractNameFromUrl(url),
      sourceLabel: "Direct file URL",
      kind,
      previewMode,
      status: "Loading",
      url,
      mime: this.guessMimeFromName(this.extractNameFromUrl(url)),
      isDownloadable: isDirect,
      infoText: isDirect
        ? "Direct media file detected. Browser download is available."
        : "This does not look like a direct media file URL.",
    };

    this.items.set([item, ...this.items()]);
    this.activeItemId.set(item.id);
    this.directFileUrl = "";

    await this.enrichDirectRemoteItem(item.id);
  }

  async addPlatformUrl(): Promise<void> {
    const raw = this.platformPageUrl.trim();
    if (!raw) return;

    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      return;
    }

    const url = parsed.href;
    const safeEmbedUrl = this.toSafeEmbedUrl(url);
    const supportedPlatform = this.isPlatformPageUrl(url);

    const item: QueueItem = {
      id: this.makeId(),
      name: this.extractNameFromUrl(url),
      sourceLabel: "Platform URL",
      kind: safeEmbedUrl ? "embed" : "unknown",
      previewMode: safeEmbedUrl ? "iframe" : "none",
      status: safeEmbedUrl || supportedPlatform ? "Ready" : "Error",
      url,
      safeEmbedUrl,
      isDownloadable: false,
      infoText: supportedPlatform
        ? "Browser-only mode can preview some platform URLs, but cannot extract real downloadable streams."
        : "This platform URL is not supported for browser-only extraction or preview.",
      error: supportedPlatform
        ? undefined
        : "This platform link cannot be previewed in browser-only mode.",
    };

    this.items.set([item, ...this.items()]);
    this.activeItemId.set(item.id);
    this.platformPageUrl = "";
  }

  onFilePicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = input.files;
    if (!files?.length) return;

    const next = [...this.items()];

    Array.from(files).forEach((file) => {
      const kind = this.detectFileKind(file);
      const previewMode: PreviewMode =
        kind === "video" ? "video" : kind === "audio" ? "audio" : "none";
      const objectUrl = URL.createObjectURL(file);

      const item: QueueItem = {
        id: this.makeId(),
        name: file.name,
        sourceLabel: "Local file",
        kind,
        previewMode,
        status: "Ready",
        file,
        objectUrl,
        mime: file.type,
        sizeBytes: file.size,
        sizeText: this.formatBytes(file.size),
        isDownloadable: true,
        infoText: "Local media file detected. Browser download is available.",
      };

      next.unshift(item);
      this.activeItemId.set(item.id);
    });

    this.items.set(next);
    input.value = "";
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    const files = event.dataTransfer?.files;
    if (!files?.length) return;

    const next = [...this.items()];

    Array.from(files).forEach((file) => {
      const kind = this.detectFileKind(file);
      const previewMode: PreviewMode =
        kind === "video" ? "video" : kind === "audio" ? "audio" : "none";
      const objectUrl = URL.createObjectURL(file);

      const item: QueueItem = {
        id: this.makeId(),
        name: file.name,
        sourceLabel: "Dropped file",
        kind,
        previewMode,
        status: "Ready",
        file,
        objectUrl,
        mime: file.type,
        sizeBytes: file.size,
        sizeText: this.formatBytes(file.size),
        isDownloadable: true,
        infoText: "Local media file detected. Browser download is available.",
      };

      next.unshift(item);
      this.activeItemId.set(item.id);
    });

    this.items.set(next);
  }

  removeItem(id: string): void {
    const target = this.items().find((x) => x.id === id);
    if (target?.objectUrl) URL.revokeObjectURL(target.objectUrl);

    const next = this.items().filter((x) => x.id !== id);
    this.items.set(next);

    if (this.activeItemId() === id) {
      this.activeItemId.set(next[0]?.id ?? null);
    }
  }

  selectItem(id: string): void {
    this.activeItemId.set(id);
  }

  downloadActive(): void {
  const item = this.activeItem();
  if (!item) return;

  if (!item.isDownloadable) {
    alert(
      "This item is preview-only in browser mode. Real download is available only for direct media file URLs and local files."
    );
    return;
  }

  if (item.file && item.objectUrl) {
    this.triggerDownload(item.objectUrl, item.file.name || item.name);
    return;
  }

  if (item.file) {
    const url = URL.createObjectURL(item.file);
    this.triggerDownload(url, item.file.name || item.name);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  if (item.url && this.isDirectMediaUrl(item.url)) {
    this.triggerDownload(item.url, item.name);
  }
}

  openSource(): void {
    const item = this.activeItem();
    if (!item?.url) return;
    window.open(item.url, "_blank", "noopener,noreferrer");
  }

  copySource(): void {
    const item = this.activeItem();
    if (!item?.url) return;
    navigator.clipboard.writeText(item.url).catch(() => {});
  }

  onMediaLoaded(event: Event): void {
    const item = this.activeItem();
    if (!item) return;

    const el = event.target as HTMLMediaElement;
    const durationText =
      Number.isFinite(el.duration) && el.duration > 0
        ? this.formatDuration(el.duration)
        : undefined;

    this.items.set(
      this.items().map((x) =>
        x.id === item.id
          ? {
              ...x,
              durationText,
              status: x.status === "Error" ? "Error" : "Ready",
            }
          : x
      )
    );
  }

  onMediaError(): void {
    const item = this.activeItem();
    if (!item) return;

    const fallbackPreviewMode =
      item.safeEmbedUrl && (item.previewMode === "video" || item.previewMode === "audio")
        ? "iframe"
        : item.previewMode;

    this.items.set(
      this.items().map((x) =>
        x.id === item.id
          ? {
              ...x,
              status: x.isDownloadable ? "Error" : "Ready",
              previewMode: fallbackPreviewMode,
              error: x.isDownloadable
                ? "Preview failed or the source blocked browser playback."
                : x.error,
            }
          : x
      )
    );
  }

  trackById(_: number, item: QueueItem): string {
    return item.id;
  }

  ngOnDestroy(): void {
    this.items().forEach((item) => {
      if (item.objectUrl) URL.revokeObjectURL(item.objectUrl);
    });
  }

  private async enrichDirectRemoteItem(itemId: string): Promise<void> {
    const current = this.items().find((x) => x.id === itemId);
    if (!current?.url) return;

    const isDirect = this.isDirectMediaUrl(current.url);

    if (!isDirect) {
      this.items.set(
        this.items().map((x) =>
          x.id === itemId
            ? {
                ...x,
                status: "Error",
                isDownloadable: false,
                error: "This does not appear to be a direct media file URL.",
                infoText:
                  "Use Direct File only for real file links like .mp4, .webm, .mp3 or .wav.",
              }
            : x
        )
      );
      return;
    }

    try {
      let sizeBytes: number | undefined;
      let mime = current.mime;

      try {
        const res = await fetch(current.url, { method: "HEAD" });
        const len = res.headers.get("content-length");
        const type = res.headers.get("content-type");

        if (len) sizeBytes = Number(len);
        if (type) mime = type;
      } catch {
        // ignore blocked HEAD/CORS
      }

      this.items.set(
        this.items().map((x) =>
          x.id === itemId
            ? {
                ...x,
                status: "Ready",
                sizeBytes,
                sizeText: sizeBytes ? this.formatBytes(sizeBytes) : undefined,
                mime,
                error: undefined,
                infoText: sizeBytes
                  ? "Direct media file detected. Ready to preview and download."
                  : "Direct media file detected. Preview and download should work, but file size is not exposed by the source.",
              }
            : x
        )
      );
    } catch {
      this.items.set(
        this.items().map((x) =>
          x.id === itemId
            ? {
                ...x,
                status: "Error",
                error: "Could not inspect the direct file URL.",
              }
            : x
        )
      );
    }
  }

  private detectFileKind(file: File): MediaKind {
    const lower = `${file.type} ${file.name}`.toLowerCase();

    if (
      lower.includes("video") ||
      /\.(mp4|webm|mov|mkv|avi|m4v)$/i.test(file.name)
    ) {
      return "video";
    }

    if (
      lower.includes("audio") ||
      /\.(mp3|wav|ogg|aac|m4a|flac)$/i.test(file.name)
    ) {
      return "audio";
    }

    return "unknown";
  }

  private detectUrlKind(url: string): MediaKind {
    if (this.isDirectVideoUrl(url)) return "video";
    if (this.isDirectAudioUrl(url)) return "audio";
    if (this.isPlatformPageUrl(url)) return "embed";
    return "unknown";
  }

  private detectPreviewMode(url: string, kind: MediaKind): PreviewMode {
    if (kind === "video") return "video";
    if (kind === "audio") return "audio";
    if (this.toSafeEmbedUrl(url)) return "iframe";
    return "none";
  }

  private isDirectMediaUrl(url: string): boolean {
    return this.isDirectVideoUrl(url) || this.isDirectAudioUrl(url);
  }

  private isDirectVideoUrl(url: string): boolean {
    return /\.(mp4|webm|mov|m4v|mkv)(\?|#|$)/i.test(url);
  }

  private isDirectAudioUrl(url: string): boolean {
    return /\.(mp3|wav|ogg|aac|m4a|flac)(\?|#|$)/i.test(url);
  }

  private isYoutubeUrl(url: string): boolean {
    try {
      const u = new URL(url);
      return u.hostname.includes("youtube.com") || u.hostname === "youtu.be";
    } catch {
      return false;
    }
  }

  private isVimeoUrl(url: string): boolean {
    try {
      const u = new URL(url);
      return u.hostname.includes("vimeo.com");
    } catch {
      return false;
    }
  }

  private isInstagramUrl(url: string): boolean {
    try {
      const u = new URL(url);
      return u.hostname.includes("instagram.com");
    } catch {
      return false;
    }
  }

  private isFacebookUrl(url: string): boolean {
    try {
      const u = new URL(url);
      return u.hostname.includes("facebook.com") || u.hostname.includes("fb.watch");
    } catch {
      return false;
    }
  }

  private isPlatformPageUrl(url: string): boolean {
    return (
      this.isYoutubeUrl(url) ||
      this.isVimeoUrl(url) ||
      this.isInstagramUrl(url) ||
      this.isFacebookUrl(url)
    );
  }

  private toSafeEmbedUrl(raw: string): SafeResourceUrl | null {
    try {
      const url = new URL(raw);

      if (url.hostname.includes("youtube.com")) {
        const id = url.searchParams.get("v");
        if (!id) return null;
        return this.sanitizer.bypassSecurityTrustResourceUrl(
          `https://www.youtube.com/embed/${id}`
        );
      }

      if (url.hostname === "youtu.be") {
        const id = url.pathname.replace("/", "").trim();
        if (!id) return null;
        return this.sanitizer.bypassSecurityTrustResourceUrl(
          `https://www.youtube.com/embed/${id}`
        );
      }

      if (url.hostname.includes("vimeo.com")) {
        const id = url.pathname.split("/").filter(Boolean).pop();
        if (!id) return null;
        return this.sanitizer.bypassSecurityTrustResourceUrl(
          `https://player.vimeo.com/video/${id}`
        );
      }

      const cleaned = this.sanitizer.sanitize(SecurityContext.RESOURCE_URL, raw);
      if (!cleaned) return null;

      return this.sanitizer.bypassSecurityTrustResourceUrl(raw);
    } catch {
      return null;
    }
  }

  private extractNameFromUrl(url: string): string {
    try {
      const parsed = new URL(url);

      if (this.isYoutubeUrl(url)) return "YouTube video";
      if (this.isVimeoUrl(url)) return "Vimeo video";
      if (this.isInstagramUrl(url)) return "Instagram media";
      if (this.isFacebookUrl(url)) return "Facebook video";

      const last = parsed.pathname.split("/").filter(Boolean).pop();
      return last ? decodeURIComponent(last) : parsed.hostname;
    } catch {
      return "media-file";
    }
  }

  private guessMimeFromName(name: string): string | undefined {
    const lower = name.toLowerCase();
    if (/\.(mp4|m4v)$/i.test(lower)) return "video/mp4";
    if (/\.webm$/i.test(lower)) return "video/webm";
    if (/\.mov$/i.test(lower)) return "video/quicktime";
    if (/\.mp3$/i.test(lower)) return "audio/mpeg";
    if (/\.wav$/i.test(lower)) return "audio/wav";
    if (/\.ogg$/i.test(lower)) return "audio/ogg";
    if (/\.m4a$/i.test(lower)) return "audio/mp4";
    return undefined;
  }

  private triggerDownload(url: string, name: string): void {
    const a = document.createElement("a");
    a.href = url;
    a.download = name || "media-file";
    a.rel = "noopener noreferrer";
    a.target = "_blank";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  private formatBytes(bytes: number): string {
    if (!bytes) return "0 B";

    const units = ["B", "KB", "MB", "GB", "TB"];
    let value = bytes;
    let idx = 0;

    while (value >= 1024 && idx < units.length - 1) {
      value /= 1024;
      idx++;
    }

    return `${value.toFixed(value >= 10 || idx === 0 ? 0 : 1)} ${units[idx]}`;
  }

  private formatDuration(totalSeconds: number): string {
    const sec = Math.floor(totalSeconds);
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;

    if (h > 0) {
      return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    }

    return `${m}:${String(s).padStart(2, "0")}`;
  }

  private makeId(): string {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }
}