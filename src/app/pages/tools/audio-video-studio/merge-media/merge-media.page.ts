import { CommonModule } from "@angular/common";
import { Component, ElementRef, OnDestroy, ViewChild } from "@angular/core";
import { FormsModule } from "@angular/forms";
import {
  AudioMergeLocalService,
  LocalMergeResult,
} from "../../../../services/media/audio-merge-local.service";
import { VideoMergeLocalService } from "../../../../services/media/video-merge-local.service";

type MergeTab = "video" | "audio";

interface MergeItem {
  id: string;
  file: File;
  name: string;
  size: number;
  duration: number;
  url: string;
}

@Component({
  selector: "app-merge-media-page",
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: "./merge-media.page.html",
  styleUrls: ["./merge-media.page.scss"],
})
export class MergeMediaPage implements OnDestroy {
  @ViewChild("videoPicker") videoPicker?: ElementRef<HTMLInputElement>;
  @ViewChild("audioPicker") audioPicker?: ElementRef<HTMLInputElement>;

  activeTab: MergeTab = "video";

  readonly maxTotalSeconds = 21 * 60;

  videoItems: MergeItem[] = [];
  audioItems: MergeItem[] = [];

  videoTransitionEnabled = true;
  audioTransitionEnabled = true;

  videoTransitionDuration = 0.5;
  audioTransitionDuration = 0.8;

  isDragging = false;

  showModal = false;
  isBusy = false;
  isDone = false;
  hasError = false;

  progressValue = 0;
  progressLabel = "Ready";
  statusText = "Waiting for files...";
  errorText = "";

  outputUrl: string | null = null;
  outputName = "";
  outputMime = "";
  outputType: MergeTab | null = null;

  readonly acceptedVideo =
    "video/mp4,video/webm,video/quicktime,video/x-matroska,video/avi,.mp4,.webm,.mov,.mkv,.avi";
  readonly acceptedAudio =
    "audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/aac,audio/ogg,.mp3,.wav,.m4a,.aac,.ogg";

  constructor(
    private audioMergeService: AudioMergeLocalService,
    private videoMergeService: VideoMergeLocalService
  ) {}

  ngOnDestroy(): void {
    this.videoItems.forEach((x) => this.revokeUrl(x.url));
    this.audioItems.forEach((x) => this.revokeUrl(x.url));
    this.revokeUrl(this.outputUrl);
  }

  openVideoPicker(): void {
    this.videoPicker?.nativeElement.click();
  }

  openAudioPicker(): void {
    this.audioPicker?.nativeElement.click();
  }

  get currentItems(): MergeItem[] {
    return this.activeTab === "video" ? this.videoItems : this.audioItems;
  }

  get currentCount(): number {
    return this.currentItems.length;
  }

  get currentTotalDuration(): number {
    return this.currentItems.reduce((sum, item) => sum + item.duration, 0);
  }

  get overLimit(): boolean {
    return this.currentTotalDuration > this.maxTotalSeconds;
  }

  get hasUnknownDuration(): boolean {
    return this.currentItems.some((item) => !item.duration || item.duration <= 0);
  }

  get canMerge(): boolean {
    return (
      this.currentItems.length >= 2 &&
      !this.overLimit &&
      !this.hasUnknownDuration &&
      !this.isBusy
    );
  }

  get activeTransitionEnabled(): boolean {
    return this.activeTab === "video"
      ? this.videoTransitionEnabled
      : this.audioTransitionEnabled;
  }

  get activeTransitionDuration(): number {
    return this.activeTab === "video"
      ? this.videoTransitionDuration
      : this.audioTransitionDuration;
  }

  setTab(tab: MergeTab): void {
    if (this.isBusy) return;
    this.activeTab = tab;
    this.clearOutputOnly();
    this.clearError();
  }

  trackById = (_index: number, item: MergeItem): string => item.id;

  async onFilesSelected(event: Event, type: MergeTab): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = input.files ? Array.from(input.files) : [];
    if (!files.length) return;

    await this.addFiles(files, type);
    input.value = "";
  }

  async onDropFiles(event: DragEvent, type: MergeTab): Promise<void> {
    event.preventDefault();
    this.isDragging = false;
    const files = event.dataTransfer?.files ? Array.from(event.dataTransfer.files) : [];
    if (!files.length) return;
    await this.addFiles(files, type);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.isDragging = true;
  }

  onDragLeave(): void {
    this.isDragging = false;
  }

  async addFiles(files: File[], type: MergeTab): Promise<void> {
    this.clearError();
    const target = type === "video" ? this.videoItems : this.audioItems;

    for (const file of files) {
      if (!this.isAllowedFile(file, type)) {
        this.setError(`Unsupported ${type} file: ${file.name}`);
        continue;
      }

      try {
        const duration = await this.readMediaDuration(file, type);
        const url = URL.createObjectURL(file);

        target.push({
          id: this.makeId(),
          file,
          name: file.name,
          size: file.size,
          duration,
          url,
        });
      } catch {
        const url = URL.createObjectURL(file);

        target.push({
          id: this.makeId(),
          file,
          name: file.name,
          size: file.size,
          duration: 0,
          url,
        });

        this.setError(
          `${file.name} was added, but its duration could not be detected. Please use files with readable metadata before merging.`
        );
      }
    }

    this.clearOutputOnly();
  }

  removeItem(type: MergeTab, id: string): void {
    const target = type === "video" ? this.videoItems : this.audioItems;
    const index = target.findIndex((x) => x.id === id);
    if (index < 0) return;

    this.revokeUrl(target[index].url);
    target.splice(index, 1);
    this.clearOutputOnly();
  }

  moveItem(type: MergeTab, id: string, direction: -1 | 1): void {
    const target = type === "video" ? this.videoItems : this.audioItems;
    const index = target.findIndex((x) => x.id === id);
    const next = index + direction;

    if (index < 0 || next < 0 || next >= target.length) return;
    [target[index], target[next]] = [target[next], target[index]];
    this.clearOutputOnly();
  }

  clearList(type: MergeTab): void {
    const target = type === "video" ? this.videoItems : this.audioItems;
    target.forEach((x) => this.revokeUrl(x.url));
    target.splice(0, target.length);
    this.clearOutputOnly();
    this.clearError();
  }

  videoShape: "reel" | "square" | "landscape" = "landscape";
  videoFit: "contain" | "cover" = "contain";
  readonly sizes = {
    reel: { width: 1080, height: 1920 },
    square: { width: 1080, height: 1080 },
    landscape: { width: 1920, height: 1080 },
  };

  async mergeNow(): Promise<void> {
    if (!this.canMerge) return;

    this.showModal = true;
    this.isBusy = true;
    this.isDone = false;
    this.hasError = false;
    this.errorText = "";
    this.progressValue = 3;
    this.progressLabel = "Preparing merge...";
    this.statusText = "Checking inputs...";

    const startedAt = Date.now();

    try {
      let result: LocalMergeResult;

      if (this.activeTab === "audio") {
        result = await this.audioMergeService.merge(this.audioItems.map((x) => x.file), {
          crossfadeSec: this.audioTransitionEnabled ? this.audioTransitionDuration : 0,
          onProgress: (percent, label) => {
            this.progressValue = percent;
            this.progressLabel = label;
            this.statusText = label;
          },
        });
      } else {
        result = await this.videoMergeService.merge(this.videoItems.map((x) => x.file), {
          fps: 30,
          ...this.sizes[this.videoShape],
          fit: this.videoFit,
          transitionSec: this.videoTransitionEnabled ? this.videoTransitionDuration : 0,
          onProgress: (percent, label) => {
            this.progressValue = percent;
            this.progressLabel = label;
            this.statusText = label;
          },
        });
      }

      this.clearOutputOnly();
      this.outputUrl = result.url;
      this.outputName = result.fileName;
      this.outputMime = result.mimeType;
      this.outputType = this.activeTab;

      await this.ensureMinimumModalTime(startedAt, 1200);

      this.progressValue = 100;
      this.progressLabel = "Done";
      this.statusText = "Your merged file is ready to download.";
      this.isDone = true;
    } catch (error: unknown) {
      await this.ensureMinimumModalTime(startedAt, 900);
      this.hasError = true;
      this.progressValue = Math.max(this.progressValue, 100);
      this.progressLabel = "Merge failed";
      this.errorText =
        error instanceof Error
          ? error.message
          : "The browser-only merge could not be completed.";
      this.statusText = this.errorText;
    } finally {
      this.isBusy = false;
    }
  }

  closeModal(): void {
    if (this.isBusy) return;
    this.showModal = false;
  }

  downloadOutput(): void {
    if (!this.outputUrl) return;

    const a = document.createElement("a");
    a.href = this.outputUrl;
    a.download = this.outputName;
    document.body.appendChild(a);
    a.click();
    a.remove();

    window.setTimeout(() => {
      this.showModal = false;
    }, 250);
  }

  formatBytes(bytes: number): string {
    if (!bytes) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    const power = Math.min(
      Math.floor(Math.log(bytes) / Math.log(1024)),
      units.length - 1
    );
    const value = bytes / Math.pow(1024, power);
    return `${value.toFixed(value >= 100 || power === 0 ? 0 : 1)} ${units[power]}`;
  }

  formatDuration(seconds: number): string {
    if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
    const total = Math.round(seconds);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  onTransitionEnabledChange(value: boolean): void {
    if (this.activeTab === "video") {
      this.videoTransitionEnabled = value;
    } else {
      this.audioTransitionEnabled = value;
    }
    this.clearOutputOnly();
  }

  onTransitionDurationChange(value: number): void {
    const safe = Math.max(0.2, Math.min(1.2, Number(value) || 0.5));
    if (this.activeTab === "video") {
      this.videoTransitionDuration = safe;
    } else {
      this.audioTransitionDuration = safe;
    }
    this.clearOutputOnly();
  }

  private async readMediaDuration(file: File, type: MergeTab): Promise<number> {
    const element =
      type === "video" ? document.createElement("video") : document.createElement("audio");

    element.preload = "metadata";
    element.muted = true;

    if (type === "video") {
      (element as HTMLVideoElement).playsInline = true;
    }

    const url = URL.createObjectURL(file);

    return await new Promise<number>((resolve, reject) => {
      let finished = false;
      let timeoutId: ReturnType<typeof setTimeout> | null = null;

      const cleanup = () => {
        if (finished) return;
        finished = true;

        if (timeoutId) {
          clearTimeout(timeoutId);
          timeoutId = null;
        }

        element.onloadedmetadata = null;
        element.ondurationchange = null;
        element.onseeked = null;
        element.onerror = null;

        try {
          element.pause();
        } catch {}

        element.removeAttribute("src");
        element.load();
        URL.revokeObjectURL(url);
      };

      const resolveIfValid = () => {
        const duration = Number(element.duration);

        if (Number.isFinite(duration) && duration > 0) {
          cleanup();
          resolve(duration);
          return true;
        }

        return false;
      };

      const tryInfinityFix = () => {
        const duration = Number(element.duration);

        if (duration === Infinity || !Number.isFinite(duration) || duration <= 0) {
          try {
            element.currentTime = 999999;
          } catch {
            cleanup();
            reject(new Error("Metadata read failed"));
          }
        }
      };

      element.onloadedmetadata = () => {
        if (resolveIfValid()) return;
        tryInfinityFix();
      };

      element.ondurationchange = () => {
        if (resolveIfValid()) return;
      };

      element.onseeked = () => {
        if (resolveIfValid()) return;

        const fixedDuration = Number(element.currentTime);
        if (Number.isFinite(fixedDuration) && fixedDuration > 0) {
          cleanup();
          resolve(fixedDuration);
          return;
        }

        cleanup();
        reject(new Error("Metadata read failed"));
      };

      element.onerror = () => {
        cleanup();
        reject(new Error("Metadata read failed"));
      };

      timeoutId = setTimeout(() => {
        if (resolveIfValid()) return;
        cleanup();
        reject(new Error("Metadata read timeout"));
      }, 12000);

      element.src = url;
    });
  }

  private isAllowedFile(file: File, type: MergeTab): boolean {
    const name = file.name.toLowerCase();

    if (type === "video") {
      return file.type.startsWith("video/") || /\.(mp4|webm|mov|mkv|avi)$/i.test(name);
    }

    return file.type.startsWith("audio/") || /\.(mp3|wav|m4a|aac|ogg)$/i.test(name);
  }

  private makeId(): string {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  private async ensureMinimumModalTime(startedAt: number, minMs: number): Promise<void> {
    const elapsed = Date.now() - startedAt;
    const waitMs = minMs - elapsed;

    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }

  private clearOutputOnly(): void {
    this.revokeUrl(this.outputUrl);
    this.outputUrl = null;
    this.outputName = "";
    this.outputMime = "";
    this.outputType = null;
    this.isDone = false;
  }

  private revokeUrl(url: string | null): void {
    if (url) URL.revokeObjectURL(url);
  }

  private clearError(): void {
    this.hasError = false;
    this.errorText = "";
  }

  private setError(message: string): void {
    this.hasError = true;
    this.errorText = message;
  }
}