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
type DownloadState = "idle" | "preparing" | "downloading" | "done" | "error";
type DownloadFormat = "video" | "audio";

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

  private readonly apiBase =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1")
      ? "http://localhost:4000/api"
      : "/api";

  private downloadTimer: number | null = null;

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
      desc: "Use Direct File for real file URLs, Platform URL for preview-only links, or Local File for your own media.",
    },
    {
      title: "Preview the media",
      desc: "The page switches between video, audio, iframe, or blocked preview depending on what the browser can truly support.",
    },
    {
      title: "Download what is actually supported",
      desc: "Real downloads work for local files and direct media URLs. Platform page links stay preview-only here.",
    },
    {
      title: "Save or open source",
      desc: "Download the file, open the source page, or copy the link when a source is not directly downloadable.",
    },
  ];

  sourceMode = signal<SourceType>("direct-file");
  directFileUrl = "";
  platformPageUrl = "";
  downloadFormat = signal<DownloadFormat>("video");

  items = signal<QueueItem[]>([]);
  activeItemId = signal<string | null>(null);

  stepsOpen = signal(false);

  downloadModalOpen = signal(false);
  downloadStatus = signal<DownloadState>("idle");
  downloadPercent = signal(0);
  downloadMessage = signal("");
  downloadFileName = signal("");

  readonly totalItems = computed(() => this.items().length);
  readonly hasItems = computed(() => this.totalItems() > 0);

  readonly activeItem = computed(() => {
    const id = this.activeItemId();
    return this.items().find((x) => x.id === id) ?? null;
  });

  readonly isDownloadBusy = computed(() => {
    const state = this.downloadStatus();
    return state === "preparing" || state === "downloading";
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

  closeDownloadModal(): void {
    if (this.isDownloadBusy()) return;
    this.resetDownloadUi();
  }

  resetAll(): void {
    this.items().forEach((item) => {
      if (item.objectUrl) URL.revokeObjectURL(item.objectUrl);
    });

    this.items.set([]);
    this.activeItemId.set(null);
    this.directFileUrl = "";
    this.platformPageUrl = "";
    this.resetDownloadUi();
  }

  async addDirectFileUrl(): Promise<void> {
    const raw = this.directFileUrl.trim();
    if (!raw) return;

    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      alert("Please paste a valid URL.");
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
        ? "Direct media file detected. Preview and download are available."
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
      alert("Please paste a valid URL.");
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
      isDownloadable: supportedPlatform,
      infoText: supportedPlatform
        ? "Platform media detected. Download as video or audio via the server."
        : "This platform URL is not supported for download.",
      error: supportedPlatform
        ? undefined
        : "This platform link cannot be downloaded or previewed here.",
    };

    this.items.set([item, ...this.items()]);
    this.activeItemId.set(item.id);
    this.platformPageUrl = "";
  }

  onFilePicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = input.files;
    if (!files?.length) return;

    this.addLocalFiles(Array.from(files), "Local file");
    input.value = "";
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    const files = event.dataTransfer?.files;
    if (!files?.length) return;

    this.addLocalFiles(Array.from(files), "Dropped file");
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

  async downloadActive(): Promise<void> {
    const item = this.activeItem();
    if (!item) return;

    if (!item.isDownloadable) {
      alert(
        "This item is preview-only. Real download works only for local files and direct media file URLs."
      );
      return;
    }

    const fallbackName =
      item.file?.name ||
      item.name ||
      this.getDownloadName(item.url || "", item.mime);

    this.beginDownloadUi(fallbackName);

    try {
      if (item.file) {
        await this.downloadLocalFile(item, fallbackName);
        return;
      }

      if (item.url && this.isDirectMediaUrl(item.url)) {
        await this.downloadRemoteDirectFile(item);
        return;
      }

      if (item.url && this.isPlatformPageUrl(item.url)) {
        await this.downloadPlatformUrl(item);
        return;
      }

      throw new Error("No downloadable source was found.");
    } catch (error) {
      console.error("downloadActive failed:", error);
      await this.failDownloadUi(
        error instanceof Error
          ? error.message
          : "The media could not be downloaded."
      );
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
      item.safeEmbedUrl &&
      (item.previewMode === "video" || item.previewMode === "audio")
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
    this.clearDownloadTimer();
  }

  private addLocalFiles(files: File[], sourceLabel: string): void {
    const next = [...this.items()];

    files.forEach((file) => {
      const kind = this.detectFileKind(file);
      const previewMode: PreviewMode =
        kind === "video" ? "video" : kind === "audio" ? "audio" : "none";
      const objectUrl = URL.createObjectURL(file);

      const item: QueueItem = {
        id: this.makeId(),
        name: file.name,
        sourceLabel,
        kind,
        previewMode,
        status: "Ready",
        file,
        objectUrl,
        mime: file.type,
        sizeBytes: file.size,
        sizeText: this.formatBytes(file.size),
        isDownloadable: true,
        infoText: "Local media file detected. Preview and download are available.",
      };

      next.unshift(item);
      this.activeItemId.set(item.id);
    });

    this.items.set(next);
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
                  "Use Direct File only for real file links like .mp4, .webm, .mp3, or .wav.",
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
        // Source may block HEAD or CORS, so keep going.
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
                  : "Direct media file detected. Preview and download should work, but the source did not expose file size.",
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

  private async downloadLocalFile(
    item: QueueItem,
    fileName: string
  ): Promise<void> {
    this.downloadStatus.set("preparing");
    this.downloadMessage.set(`Preparing ${fileName}...`);
    this.startProgressTimer(55, 6, 90);

    await this.sleep(650);

    const localUrl = item.objectUrl || URL.createObjectURL(item.file as File);

    this.clearDownloadTimer();
    this.downloadStatus.set("downloading");
    this.downloadMessage.set(`Downloading ${fileName}...`);
    this.downloadPercent.set(100);

    this.triggerDownload(localUrl, fileName);

    if (!item.objectUrl) {
      setTimeout(() => URL.revokeObjectURL(localUrl), 1200);
    }

    await this.finishDownloadUi();
  }

  private async downloadRemoteDirectFile(item: QueueItem): Promise<void> {
    const fileName = this.getDownloadName(item.url || "", item.mime);

    this.downloadStatus.set("preparing");
    this.downloadMessage.set(`Preparing ${fileName}...`);
    this.startProgressTimer(24, 4, 120);

    const apiUrl = `${this.apiBase}/media/download?url=${encodeURIComponent(
      item.url || ""
    )}&filename=${encodeURIComponent(fileName)}`;

    let response: Response;
    try {
      response = await fetch(apiUrl);
    } catch {
      throw new Error(
        `Cannot reach the download server at ${this.apiBase}. ` +
        `Make sure the API server is running (cd smartutilitesaiapi && node src/server.js).`
      );
    }

    if (!response.ok) {
      const msg = await response.text().catch(() => "");
      throw new Error(
        msg || "The direct file could not be downloaded through the API."
      );
    }

    const blob = await this.responseToBlob(response, fileName, item.mime);
    const blobUrl = URL.createObjectURL(blob);

    this.triggerDownload(blobUrl, fileName);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);

    await this.finishDownloadUi();
  }

  setDownloadFormat(fmt: DownloadFormat): void {
    this.downloadFormat.set(fmt);
  }

  private async downloadPlatformUrl(item: QueueItem): Promise<void> {
    const fmt = this.downloadFormat();
    const ext = fmt === "audio" ? "m4a" : "mp4";
    const baseName = item.name || "media";
    const fileName = `${baseName}.${ext}`;

    // Update UI (beginDownloadUi already called by downloadActive)
    this.downloadFileName.set(fileName);
    this.downloadMessage.set(`Connecting to download server…`);
    this.startProgressTimer(60, 3, 800);

    const apiUrl =
      `${this.apiBase}/media/download` +
      `?url=${encodeURIComponent(item.url || "")}` +
      `&filename=${encodeURIComponent(fileName)}` +
      `&format=${encodeURIComponent(fmt)}`;

    let response: Response;
    try {
      response = await fetch(apiUrl);
    } catch {
      throw new Error(
        `Cannot reach the download server at ${this.apiBase}. ` +
        `Make sure the API server is running (cd smartutilitesaiapi && node src/server.js).`
      );
    }

    if (!response.ok) {
      const msg = await response.text().catch(() => "");
      let detail = "";
      try {
        const parsed = JSON.parse(msg);
        detail = parsed?.error || parsed?.message || msg;
      } catch { detail = msg; }
      throw new Error(detail || "The server could not download this media.");
    }

    const mime = fmt === "audio" ? "audio/mp4" : "video/mp4";
    const blob = await this.responseToBlob(response, fileName, mime);
    const blobUrl = URL.createObjectURL(blob);
    this.triggerDownload(blobUrl, fileName);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);

    await this.finishDownloadUi();
  }

  private async responseToBlob(
    response: Response,
    fileName: string,
    fallbackMime?: string
  ): Promise<Blob> {
    const contentType =
      response.headers.get("content-type") ||
      fallbackMime ||
      "application/octet-stream";

    if (!response.body) {
      this.downloadStatus.set("downloading");
      this.downloadMessage.set(`Downloading ${fileName}...`);
      this.startProgressTimer(90, 5, 110);

      const blob = await response.blob();
      this.clearDownloadTimer();
      this.downloadPercent.set(100);
      return blob;
    }

    const totalHeader = response.headers.get("content-length");
    const total = totalHeader ? Number(totalHeader) : 0;

    this.downloadStatus.set("downloading");
    this.downloadMessage.set(`Downloading ${fileName}...`);

    if (total > 0) {
      this.clearDownloadTimer();
      this.downloadPercent.set(Math.max(this.downloadPercent(), 18));
    } else {
      this.startProgressTimer(92, 3, 120);
    }

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      if (value) {
        chunks.push(value);
        received += value.byteLength;

        if (total > 0) {
          const pct = Math.round((received / total) * 100);
          this.downloadPercent.set(
            Math.min(98, Math.max(this.downloadPercent(), pct))
          );
        } else {
          this.downloadPercent.update((v) => Math.min(92, v + 2));
        }
      }
    }

    this.clearDownloadTimer();
    this.downloadPercent.set(100);

    return new Blob(chunks, { type: contentType });
  }

  private beginDownloadUi(fileName: string): void {
    this.clearDownloadTimer();
    this.downloadModalOpen.set(true);
    this.downloadStatus.set("preparing");
    this.downloadFileName.set(fileName);
    this.downloadMessage.set(`Preparing ${fileName}...`);
    this.downloadPercent.set(8);
  }

  private async finishDownloadUi(): Promise<void> {
    this.clearDownloadTimer();
    this.downloadStatus.set("done");
    this.downloadMessage.set(
      `${this.downloadFileName() || "Your file"} is ready.`
    );
    this.downloadPercent.set(100);
    await this.sleep(1100);
    this.resetDownloadUi();
  }

  private async failDownloadUi(message: string): Promise<void> {
    this.clearDownloadTimer();
    this.downloadStatus.set("error");
    this.downloadMessage.set(message);
    if (this.downloadPercent() < 12) {
      this.downloadPercent.set(12);
    }
  }

  private resetDownloadUi(): void {
    this.clearDownloadTimer();
    this.downloadModalOpen.set(false);
    this.downloadStatus.set("idle");
    this.downloadPercent.set(0);
    this.downloadMessage.set("");
    this.downloadFileName.set("");
  }

  private startProgressTimer(
    limit: number,
    step = 4,
    intervalMs = 120
  ): void {
    this.clearDownloadTimer();
    this.downloadTimer = window.setInterval(() => {
      this.downloadPercent.update((v) => Math.min(limit, v + step));
    }, intervalMs);
  }

  private clearDownloadTimer(): void {
    if (this.downloadTimer !== null) {
      window.clearInterval(this.downloadTimer);
      this.downloadTimer = null;
    }
  }

  private async sleep(ms: number): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, ms));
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
      return (
        u.hostname.includes("facebook.com") || u.hostname.includes("fb.watch")
      );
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
    if (/\.mkv$/i.test(lower)) return "video/x-matroska";
    if (/\.mp3$/i.test(lower)) return "audio/mpeg";
    if (/\.wav$/i.test(lower)) return "audio/wav";
    if (/\.ogg$/i.test(lower)) return "audio/ogg";
    if (/\.m4a$/i.test(lower)) return "audio/mp4";
    if (/\.aac$/i.test(lower)) return "audio/aac";
    if (/\.flac$/i.test(lower)) return "audio/flac";
    return undefined;
  }

  private getDownloadName(url: string, mime?: string | null): string {
    try {
      if (url) {
        const parsed = new URL(url);
        const last = parsed.pathname.split("/").filter(Boolean).pop();
        if (last) return decodeURIComponent(last);
      }
    } catch {
      // keep fallback below
    }

    if (mime?.startsWith("video/")) return "video-file.mp4";
    if (mime?.startsWith("audio/")) return "audio-file.mp3";
    return "media-file";
  }

  private triggerDownload(url: string, name: string): void {
    const a = document.createElement("a");
    a.href = url;
    a.download = name || "media-file";
    a.rel = "noopener noreferrer";
    a.style.display = "none";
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