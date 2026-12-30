import {
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { saveBlob, toShareableMp4 } from '../../../../services/media/media-encode';
import { RouterLink } from '@angular/router';

type ShareTemplate = 'default' | 'youtube' | 'instagram-reel' | 'facebook-story';
type BackgroundAudioMode = 'none' | 'template' | 'upload';
type CameraPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
type QualityPreset = 'auto' | '1080p' | '720p' | '540p';

type BgAudioTemplate = {
  id: string;
  label: string;
  url: string;
};

@Component({
  selector: 'app-screen-recorder-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './screen-recorder.page.html',
  styleUrls: ['./screen-recorder.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScreenRecorderPage implements AfterViewInit, OnDestroy {
  @ViewChild('screenVideo', { static: false })
  screenVideoRef?: ElementRef<HTMLVideoElement>;

  @ViewChild('cameraVideo', { static: false })
  cameraVideoRef?: ElementRef<HTMLVideoElement>;

  @ViewChild('playbackVideo', { static: false })
  playbackVideoRef?: ElementRef<HTMLVideoElement>;

  @ViewChild('musicInput', { static: false })
  musicInputRef?: ElementRef<HTMLInputElement>;

  includeMic = true;
  includeCamera = false;
  includeSystemAudio = true;
  floatingTimer = true;
  phoneOnly = false;
  readonly canFloatTimer = typeof window !== 'undefined' && 'documentPictureInPicture' in window;
  countdownSeconds = 3;
  cameraPosition: CameraPosition = 'bottom-right';
  qualityPreset: QualityPreset = 'auto';
  targetFrameRate: 30 | 60 = 30;

  shareTemplate: ShareTemplate = 'default';
  backgroundAudioMode: BackgroundAudioMode = 'none';
  selectedAudioTemplate = 'none';
  uploadedMusicFileName = '';

  readonly bgAudioTemplates: BgAudioTemplate[] = [
    { id: 'none', label: 'None', url: '' },
    { id: 'cinematic', label: 'Cinematic Uplift', url: 'assets/audio-templates/promo/cinematic-uplift.mp3' },
    { id: 'soft-tech', label: 'Soft Tech Ambient', url: 'assets/audio-templates/knowledge/soft-tech-ambient.mp3' },
    { id: 'creator-pop', label: 'Creator Pop', url: 'assets/audio-templates/promo/creator-pop.mp3' },
    { id: 'calm-story', label: 'Calm Story', url: 'assets/audio-templates/story/calm-story.mp3' },
    { id: 'focus-beats', label: 'Focus Beats', url: 'assets/audio-templates/knowledge/focus-beats.mp3' },
    { id: 'bright-vlog', label: 'Bright Vlog', url: 'assets/audio-templates/promo/bright-vlog.mp3' },
    { id: 'epic-reveal', label: 'Epic Reveal', url: 'assets/audio-templates/epic/epic-reveal.mp3' },
    { id: 'meditation-flow', label: 'Meditation Flow', url: 'assets/audio-templates/meditation/meditation-flow.mp3' },
    { id: 'history-drive', label: 'History Drive', url: 'assets/audio-templates/history/history-drive.mp3' },
    { id: 'festival-energy', label: 'Festival Energy', url: 'assets/audio-templates/festival/festival-energy.mp3' },
  ];

  canCaptureScreen = false;
  supportsMediaRecorder = false;
  browserHint = '';

  isPreparing = false;
  isRecording = false;
  isPaused = false;
  isStopping = false;
  isProcessing = false;
  hasRecording = false;
  isPageHidden = false;
  isBackgroundSafeMode = false;

  statusText = 'Choose your recording options and start when ready.';
  warningText = '';
  errorText = '';

  countdownVisible = false;
  countdownValue = 3;
  processingProgress = 8;

  elapsedText = '00:00';
  currentMimeType = '';
  downloadFileName = '';
  recordedSizeText = '0 MB';

  readonly proFeatures = [
    'Screen + webcam bubble in final video',
    'Mic and browser-provided system audio mixing',
    'Background music options',
    'YouTube / Reel / Story template support',
    'Sticky recording banner and live HUD',
    'Fast preview after stop',
  ];

  readonly browserNotes = [
    {
      title: 'Windows / Desktop Chrome or Edge',
      desc: 'Best browser support for screen, tab, window, webcam, and system audio in a website-based recorder.',
    },
    {
      title: 'Mac',
      desc: 'Chrome records tab sound. Sound from the whole Mac needs Chrome 141 or newer on macOS 14.2 or newer. Safari records without device sound.',
    },
    {
      title: 'Android and iPhone',
      desc: 'Websites cannot record a phone screen. Use the screen recorder built into your phone.',
    },
  ];

  private displayStream?: MediaStream;
  private micStream?: MediaStream;
  private cameraStream?: MediaStream;
  private mixedAudioStream?: MediaStream;
  private recorderStream?: MediaStream;

  private mediaRecorder?: MediaRecorder;
  private recordedChunks: Blob[] = [];
  private recordingUrl?: string;

  private audioContext?: AudioContext;
  private audioDestination?: MediaStreamAudioDestinationNode;
  private displayGainNode?: GainNode;
  private micGainNode?: GainNode;

  private backgroundAudioEl?: HTMLAudioElement;
  private backgroundAudioSourceNode?: MediaElementAudioSourceNode;
  private uploadedAudioUrl?: string;

  private compositionCanvas?: HTMLCanvasElement;
  private compositionContext?: CanvasRenderingContext2D | null;
  private drawWorker?: Worker;
  private drawWorkerUrl = '';
  private blurCanvas?: HTMLCanvasElement;
  private pipWindow?: Window;
  private elapsedTimerId = 0;
  private processingTimerId = 0;
  private startEpoch = 0;
  private pausedAtEpoch = 0;
  private pausedAccumulatedMs = 0;
  private originalDocumentTitle = 'Screen Recorder | SmartUtilitiesAI';
  private cancelRequested = false;

  private readonly handleVisibilityChange = () => {
    this.isPageHidden = document.hidden;
    this.syncDocumentTitle();
    this.cdr.markForCheck();
  };

  private readonly handleBeforeUnload = (event: BeforeUnloadEvent) => {
    if (this.isPreparing || this.isRecording || this.isPaused || this.isStopping || this.isProcessing) {
      event.preventDefault();
      event.returnValue = '';
    }
  };

  constructor(private readonly cdr: ChangeDetectorRef) {}

  ngAfterViewInit(): void {
    this.originalDocumentTitle = document.title || this.originalDocumentTitle;
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('beforeunload', this.handleBeforeUnload);

    this.detectCapabilities();
    this.syncDocumentTitle();
    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('beforeunload', this.handleBeforeUnload);

    this.restoreDocumentTitle();
    this.stopElapsedTimer();
    this.stopProcessingAnimation();
    this.stopCanvasLoop();
    this.stopBackgroundAudio();
    this.cleanupRecorderOnly();
    this.cleanupMediaStreams();
    this.revokeRecordingUrl();

    if (this.uploadedAudioUrl) {
      URL.revokeObjectURL(this.uploadedAudioUrl);
      this.uploadedAudioUrl = undefined;
    }
  }

  get recordingStateLabel(): string {
    if (this.isPreparing) return 'Preparing';
    if (this.isStopping || this.isProcessing) return 'Finalizing';
    if (this.isPaused) return 'Paused';
    if (this.isRecording) return 'Recording';
    if (this.hasRecording) return 'Ready';
    return 'Idle';
  }

  get canStart(): boolean {
    return (
      !this.isPreparing &&
      !this.isRecording &&
      !this.isStopping &&
      this.canCaptureScreen &&
      this.supportsMediaRecorder
    );
  }

  get systemAudioHelpText(): string {
    return this.includeSystemAudio
      ? 'When supported, choose a tab or screen and allow audio in the browser picker.'
      : 'System audio capture is disabled for this session.';
  }

  get qualityBadgeText(): string {
    switch (this.qualityPreset) {
      case '1080p':
        return '✨ High • Larger file';
      case '720p':
        return '⚖️ Balanced';
      case '540p':
        return '💾 Small file';
      default:
        return '🧠 Auto smart';
    }
  }

  get qualityHelpText(): string {
    switch (this.qualityPreset) {
      case '1080p':
        return 'Best clarity, larger file size.';
      case '720p':
        return 'Good balance of quality and size.';
      case '540p':
        return 'Smaller output, faster save.';
      default:
        return 'Smart default based on your session.';
    }
  }

  get requiresCanvasComposition(): boolean {
    return (
      this.includeCamera ||
      this.shareTemplate === 'instagram-reel' ||
      this.shareTemplate === 'facebook-story'
    );
  }

  get recordingBannerVisible(): boolean {
    return this.isPreparing || this.isRecording || this.isPaused || this.isStopping || this.isProcessing;
  }

  get recordingBannerText(): string {
    if (this.isPreparing) return '⏳ Preparing capture...';
    if (this.isPaused) return `⏸️ Paused • ${this.elapsedText}`;
    if (this.isStopping || this.isProcessing) return '🎬 Finalizing recording...';
    if (this.isRecording) return `🔴 Recording live • ${this.elapsedText}`;
    return 'Ready';
  }

  get recordingLengthText(): string {
    return this.elapsedText;
  }

  get pageVisibilityText(): string {
    return this.isPageHidden
      ? '📌 Recording continues while you use another tab/app'
      : '👀 Recorder page is active';
  }

  get backgroundModeLabel(): string {
    return this.isBackgroundSafeMode
      ? '✅ Background-safe mode'
      : '🎨 Composited mode';
  }

  get selectedTemplateMeta(): BgAudioTemplate | undefined {
    return this.bgAudioTemplates.find((item) => item.id === this.selectedAudioTemplate);
  }

  get canDownloadSelectedTemplate(): boolean {
    return (
      this.backgroundAudioMode === 'template' &&
      !!this.selectedTemplateMeta?.url &&
      this.selectedAudioTemplate !== 'none'
    );
  }


  onShareTemplateChange(): void {
    switch (this.shareTemplate) {
      case 'youtube':
        if (this.qualityPreset === 'auto') {
          this.qualityPreset = '1080p';
        }
        this.targetFrameRate = 30;
        this.selectedAudioTemplate =
          this.selectedAudioTemplate === 'none' ? 'cinematic' : this.selectedAudioTemplate;
        break;

      case 'instagram-reel':
        if (this.qualityPreset === 'auto') {
          this.qualityPreset = '1080p';
        }
        this.targetFrameRate = 30;
        this.cameraPosition = 'bottom-right';
        this.selectedAudioTemplate =
          this.selectedAudioTemplate === 'none' ? 'creator-pop' : this.selectedAudioTemplate;
        break;

      case 'facebook-story':
        if (this.qualityPreset === 'auto') {
          this.qualityPreset = '1080p';
        }
        this.targetFrameRate = 30;
        this.cameraPosition = 'bottom-right';
        this.selectedAudioTemplate =
          this.selectedAudioTemplate === 'none' ? 'calm-story' : this.selectedAudioTemplate;
        break;

      default:
        break;
    }

    this.cdr.markForCheck();
  }

  openMusicPicker(): void {
    this.musicInputRef?.nativeElement.click();
  }

  downloadSelectedTemplate(): void {
    if (!this.canDownloadSelectedTemplate || !this.selectedTemplateMeta?.url) {
      return;
    }

    const anchor = document.createElement('a');
    anchor.href = this.selectedTemplateMeta.url;
    anchor.download =
      this.selectedTemplateMeta.url.split('/').pop() || `${this.selectedTemplateMeta.id}.mp3`;
    anchor.rel = 'noopener';
    anchor.click();
  }

  onMusicFileChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    if (this.uploadedAudioUrl) {
      URL.revokeObjectURL(this.uploadedAudioUrl);
    }

    this.uploadedAudioUrl = URL.createObjectURL(file);
    this.uploadedMusicFileName = file.name;
    this.backgroundAudioMode = 'upload';
    this.cdr.markForCheck();
  }

  async startRecording(): Promise<void> {
    if (this.isPreparing || this.isRecording || this.isStopping) {
      return;
    }

    this.cancelRequested = false;
    this.resetMessages();
    this.revokeRecordingUrl();
    this.hasRecording = false;
    this.recordedChunks = [];
    this.recordedSizeText = '0 MB';
    this.elapsedText = '00:00';
    this.processingProgress = 8;

    if (!this.canCaptureScreen || !this.supportsMediaRecorder) {
      this.errorText = 'Recording is not supported in this browser.';
      this.cdr.markForCheck();
      return;
    }

    try {
      this.isPreparing = true;
      this.isRecording = false;
      this.isPaused = false;
      this.isStopping = false;
      this.isProcessing = false;
      this.statusText = 'Preparing your recording session…';
      this.syncDocumentTitle();
      this.cdr.markForCheck();

      await this.acquireMedia();
      this.throwIfCanceled();

      await this.attachPreviewStreams();
      this.throwIfCanceled();

      if (this.countdownSeconds > 0) {
        const completed = await this.runCountdown(this.countdownSeconds);
        if (!completed) {
          throw new Error('Recording canceled.');
        }
      }

      this.throwIfCanceled();
      await this.startRecorderPipeline();
      this.throwIfCanceled();

      this.isPreparing = false;
      this.isRecording = true;
      this.isPaused = false;
      this.isStopping = false;
      this.isProcessing = false;

      this.startEpoch = Date.now();
      this.pausedAccumulatedMs = 0;
      this.pausedAtEpoch = 0;

      this.startElapsedTimer();
      this.statusText = this.isBackgroundSafeMode
        ? '🔴 Recording is live. You can switch tabs or apps and capture will continue.'
        : '🔴 Recording is live. You can switch tabs or apps.';
      this.syncDocumentTitle();
      this.cdr.markForCheck();
    } catch (error: unknown) {
      this.countdownVisible = false;

      if (this.cancelRequested) {
        this.isPreparing = false;
        this.isRecording = false;
        this.isPaused = false;
        this.isStopping = false;
        this.isProcessing = false;
        this.cleanupRecorderOnly();
        this.cleanupMediaStreams();
        this.statusText = 'Recording start canceled.';
        this.syncDocumentTitle();
        this.cdr.markForCheck();
        return;
      }

      this.isPreparing = false;
      this.isRecording = false;
      this.isPaused = false;
      this.isStopping = false;
      this.isProcessing = false;

      this.cleanupRecorderOnly();
      this.cleanupMediaStreams();

      this.errorText = this.getReadableError(error);
      this.statusText = 'Recording could not start.';
      this.syncDocumentTitle();
      this.cdr.markForCheck();
    }
  }

  pauseRecording(): void {
    if (!this.mediaRecorder || !this.isRecording || this.isPaused) {
      return;
    }

    try {
      this.mediaRecorder.pause();
      this.isPaused = true;
      this.isRecording = false;
      this.pausedAtEpoch = Date.now();
      this.statusText = '⏸️ Recording paused.';
      this.updateFloatingTimer();
      this.syncDocumentTitle();
      this.cdr.markForCheck();
    } catch {
      this.warningText = 'Pause is not available in this browser for the current recording session.';
      this.cdr.markForCheck();
    }
  }

  resumeRecording(): void {
    if (!this.mediaRecorder || !this.isPaused) {
      return;
    }

    try {
      this.mediaRecorder.resume();
      if (this.pausedAtEpoch > 0) {
        this.pausedAccumulatedMs += Date.now() - this.pausedAtEpoch;
        this.pausedAtEpoch = 0;
      }
      this.isPaused = false;
      this.isRecording = true;
      this.statusText = '🔴 Recording resumed.';
      this.updateFloatingTimer();
      this.syncDocumentTitle();
      this.cdr.markForCheck();
    } catch {
      this.warningText = 'Resume is not available in this browser for the current recording session.';
      this.cdr.markForCheck();
    }
  }

  stopOrCancelRecording(): void {
    if (this.isPreparing && !this.mediaRecorder) {
      this.cancelRequested = true;
      this.countdownVisible = false;
      this.statusText = 'Stopping start sequence…';
      this.cdr.markForCheck();
      return;
    }

    this.stopRecording();
  }

  stopRecording(): void {
    if (!this.mediaRecorder || (!this.isRecording && !this.isPaused) || this.isStopping) {
      return;
    }

    this.isStopping = true;
    this.isRecording = false;
    this.isPaused = false;
    this.isProcessing = true;
    this.statusText = '🎬 Finalizing your recording…';
    this.startProcessingAnimation();
    this.syncDocumentTitle();
    this.cdr.markForCheck();

    try {
      if (this.mediaRecorder.state !== 'inactive') {
        try {
          this.mediaRecorder.requestData();
        } catch {
          // ignore
        }
        this.mediaRecorder.stop();
      }
    } catch {
      this.finishStopWithFailure('The recorder could not stop cleanly in this browser.');
    }
  }

  isSavingMp4 = false;

  /** Recorders produce WebM; phones and Instagram need MP4, so convert on download. */
  async downloadRecording(): Promise<void> {
    if (!this.recordingUrl || this.isSavingMp4) return;

    const name = this.downloadFileName || this.buildFileName(this.currentMimeType);
    this.isSavingMp4 = true;
    this.statusText = 'Saving MP4…';
    this.cdr.markForCheck();
    try {
      const recorded = await (await fetch(this.recordingUrl)).blob();
      const mp4 = await toShareableMp4(recorded, {
        onProgress: (p) => {
          this.statusText = `Saving MP4… ${Math.round(p * 100)}%`;
          this.cdr.markForCheck();
        },
      });
      saveBlob(mp4, name.replace(/\.\w+$/, '.mp4'));
      this.statusText = 'MP4 saved.';
      return;
    } catch (error) {
      console.warn('MP4 encoding unavailable, saving the original recording:', error);
      this.statusText = 'Saved in the original format, because this browser cannot make MP4.';
    } finally {
      this.isSavingMp4 = false;
      this.cdr.markForCheck();
    }

    const anchor = document.createElement('a');
    anchor.href = this.recordingUrl;
    anchor.download = name;
    anchor.rel = 'noopener';
    anchor.click();
  }

  async resetSession(): Promise<void> {
    if (this.isRecording || this.isPreparing || this.isStopping) {
      return;
    }

    this.revokeRecordingUrl();
    this.hasRecording = false;
    this.errorText = '';
    this.warningText = '';
    this.statusText = 'Choose your recording options and start when ready.';
    this.recordedSizeText = '0 MB';
    this.elapsedText = '00:00';
    this.syncDocumentTitle();

    if (this.playbackVideoRef?.nativeElement) {
      this.playbackVideoRef.nativeElement.pause();
      this.playbackVideoRef.nativeElement.removeAttribute('src');
      this.playbackVideoRef.nativeElement.load();
    }

    this.cdr.markForCheck();
  }

  private detectCapabilities(): void {
    const nav = navigator as Navigator & { mediaDevices?: MediaDevices };

    this.canCaptureScreen = !!nav.mediaDevices?.getDisplayMedia;
    this.supportsMediaRecorder = typeof MediaRecorder !== 'undefined';

    const ua = navigator.userAgent.toLowerCase();
    const isIOS = /iphone|ipad|ipod/.test(ua);
    const isAndroid = /android/.test(ua);
    const isChromeLike = /chrome|crios|edg|edge/.test(ua);

    this.phoneOnly = !this.canCaptureScreen && (isIOS || isAndroid || navigator.maxTouchPoints > 1);

    if (isChromeLike) {
      this.browserHint = 'Chrome or Edge on a computer gives the best recording support.';
    } else {
      this.browserHint = 'For device sound and the floating timer, use a recent Chrome or Edge.';
    }

    if (!this.canCaptureScreen && !this.phoneOnly) {
      this.errorText = 'This browser does not support screen capture through the web APIs used by this page.';
    } else if (this.canCaptureScreen && !this.supportsMediaRecorder) {
      this.errorText = 'This browser does not support MediaRecorder, so recording cannot start here.';
    }
  }

  private async acquireMedia(): Promise<void> {
    this.cleanupMediaStreams();

    const pendingDisplay = navigator.mediaDevices.getDisplayMedia(this.buildDisplayConstraints());
    // Opened in the same click as the picker, because browsers only allow it from a user action.
    if (this.floatingTimer) void this.openFloatingTimer();
    this.displayStream = await pendingDisplay;

    const videoTrack = this.displayStream.getVideoTracks()[0];
    if (!videoTrack) {
      throw new Error('The browser did not provide a screen video track.');
    }

    videoTrack.addEventListener('ended', () => {
      if (this.isRecording || this.isPaused) {
        this.stopRecording();
      }
    });

    if (this.includeMic) {
      try {
        this.micStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
      } catch {
        this.addWarning('Microphone was not allowed, so this recording has no voice.');
      }
    }

    if (this.includeCamera) {
      this.cameraStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
    }

    const displayHasAudio = this.displayStream.getAudioTracks().length > 0;
    if (this.includeSystemAudio && !displayHasAudio) {
      this.addWarning(
        'Device sound is not being captured. To get it, pick a browser tab and turn on its audio switch.'
      );
    }

    if (videoTrack.getSettings().displaySurface === 'monitor' && this.pipWindow) {
      this.closeFloatingTimer();
      this.addWarning('Floating timer closed, because a full-screen recording would include it.');
    }
  }

  private buildDisplayConstraints(): DisplayMediaStreamOptions {
    type DisplayCursor = 'always' | 'motion' | 'never';
    type DisplayVideoConstraints = MediaTrackConstraints & { cursor?: DisplayCursor };

    const video: DisplayVideoConstraints = {
      frameRate: { ideal: this.targetFrameRate, max: this.targetFrameRate },
      cursor: 'always',
    };

    if (this.qualityPreset === '1080p') {
      video.width = { ideal: 1920, max: 1920 };
      video.height = { ideal: 1080, max: 1080 };
    } else if (this.qualityPreset === '720p') {
      video.width = { ideal: 1280, max: 1280 };
      video.height = { ideal: 720, max: 720 };
    } else if (this.qualityPreset === '540p') {
      video.width = { ideal: 960, max: 960 };
      video.height = { ideal: 540, max: 540 };
    }

    return {
      video,
      audio: this.includeSystemAudio,
      systemAudio: this.includeSystemAudio ? 'include' : 'exclude',
      windowAudio: this.includeSystemAudio ? 'system' : 'exclude',
      selfBrowserSurface: 'exclude',
    } as DisplayMediaStreamOptions;
  }

  get hasMic(): boolean {
    return !!this.micStream?.getAudioTracks().length;
  }

  get hasDeviceSound(): boolean {
    return !!this.displayStream?.getAudioTracks().length;
  }

  private addWarning(text: string): void {
    this.warningText = this.warningText ? `${this.warningText} ${text}` : text;
    this.cdr.markForCheck();
  }

  async openFloatingTimer(): Promise<void> {
    const api = (window as unknown as {
      documentPictureInPicture?: { requestWindow(o: { width: number; height: number }): Promise<Window> };
    }).documentPictureInPicture;
    if (!api || this.pipWindow) return;

    let pip: Window;
    try {
      pip = await api.requestWindow({ width: 260, height: 120 });
    } catch {
      return; // the in-page banner still has the timer and Stop button
    }

    if (!this.isPreparing && !this.isRecording && !this.isPaused) {
      pip.close();
      return;
    }

    const doc = pip.document;
    doc.body.style.cssText =
      'margin:0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:#0b1020;color:#fff;font-family:system-ui,sans-serif';
    const time = doc.createElement('div');
    time.id = 'time';
    time.style.cssText = 'font-size:26px;font-weight:800;font-variant-numeric:tabular-nums';
    const row = doc.createElement('div');
    row.style.cssText = 'display:flex;gap:8px';
    const button = (id: string, label: string, color: string, run: () => void) => {
      const b = doc.createElement('button');
      b.id = id;
      b.textContent = label;
      b.style.cssText = `border:0;border-radius:999px;padding:8px 18px;font:700 14px system-ui;color:#fff;cursor:pointer;background:${color}`;
      b.addEventListener('click', run);
      row.appendChild(b);
    };
    button('pause', 'Pause', '#4f46e5', () => (this.isPaused ? this.resumeRecording() : this.pauseRecording()));
    button('stop', 'Stop', '#dc2626', () => this.stopOrCancelRecording());
    doc.body.append(time, row);

    pip.addEventListener('pagehide', () => {
      if (this.pipWindow === pip) this.pipWindow = undefined;
      this.cdr.markForCheck();
    });
    this.pipWindow = pip;
    this.updateFloatingTimer();
    this.cdr.markForCheck();
  }

  get floatingTimerOpen(): boolean {
    return !!this.pipWindow;
  }

  private updateFloatingTimer(): void {
    const doc = this.pipWindow?.document;
    if (!doc) return;
    const time = doc.getElementById('time');
    const pause = doc.getElementById('pause') as HTMLButtonElement | null;
    if (time) {
      time.textContent = this.isPreparing
        ? this.countdownVisible ? `Starting in ${this.countdownValue}` : 'Choose a screen'
        : `${this.isPaused ? '⏸' : '🔴'} ${this.elapsedText}`;
    }
    if (pause) {
      pause.textContent = this.isPaused ? 'Resume' : 'Pause';
      pause.disabled = this.isPreparing;
    }
  }

  private closeFloatingTimer(): void {
    const pip = this.pipWindow;
    this.pipWindow = undefined;
    pip?.close();
  }

  private async attachPreviewStreams(): Promise<void> {
    const screenVideo = this.screenVideoRef?.nativeElement;
    if (!screenVideo || !this.displayStream) {
      throw new Error('Preview surface is not ready.');
    }

    screenVideo.srcObject = this.displayStream;
    screenVideo.muted = true;
    screenVideo.playsInline = true;
    await screenVideo.play().catch(() => undefined);

    const cameraVideo = this.cameraVideoRef?.nativeElement;
    if (cameraVideo) {
      if (this.cameraStream) {
        cameraVideo.srcObject = this.cameraStream;
        cameraVideo.muted = true;
        cameraVideo.playsInline = true;
        await cameraVideo.play().catch(() => undefined);
      } else {
        cameraVideo.srcObject = null;
      }
    }
  }

  private async startRecorderPipeline(): Promise<void> {
    this.currentMimeType = this.pickBestMimeType();
    this.downloadFileName = this.buildFileName(this.currentMimeType);
    this.mixedAudioStream = await this.createMixedAudioStream();
    this.recorderStream = new MediaStream();

    if (!this.requiresCanvasComposition) {
      this.isBackgroundSafeMode = true;

      const displayVideoTrack = this.displayStream?.getVideoTracks()[0];
      if (!displayVideoTrack) {
        throw new Error('No display video track is available.');
      }

      this.recorderStream.addTrack(displayVideoTrack);
      for (const audioTrack of this.mixedAudioStream.getAudioTracks()) {
        this.recorderStream.addTrack(audioTrack);
      }
    } else {
      this.isBackgroundSafeMode = false;

      const { width, height } = await this.resolveCanvasSize();
      this.createCompositionCanvas(width, height);
      this.startCanvasLoop();

      const canvasStream = this.compositionCanvas!.captureStream(this.targetFrameRate);
      const canvasVideoTrack = canvasStream.getVideoTracks()[0];
      if (!canvasVideoTrack) {
        throw new Error('The browser could not create a composited video stream.');
      }

      this.recorderStream.addTrack(canvasVideoTrack);
      for (const audioTrack of this.mixedAudioStream.getAudioTracks()) {
        this.recorderStream.addTrack(audioTrack);
      }
    }

    const bitrateByQuality: Record<QualityPreset, number> = {
      auto: this.targetFrameRate === 60 ? 8_500_000 : 5_000_000,
      '1080p': this.targetFrameRate === 60 ? 10_000_000 : 7_000_000,
      '720p': this.targetFrameRate === 60 ? 6_000_000 : 4_000_000,
      '540p': this.targetFrameRate === 60 ? 3_500_000 : 2_200_000,
    };

    const recorderOptions: MediaRecorderOptions = this.currentMimeType
      ? {
          mimeType: this.currentMimeType,
          videoBitsPerSecond: bitrateByQuality[this.qualityPreset],
        }
      : {
          videoBitsPerSecond: bitrateByQuality[this.qualityPreset],
        };

    this.mediaRecorder = new MediaRecorder(this.recorderStream, recorderOptions);
    this.recordedChunks = [];

    this.mediaRecorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        this.recordedChunks.push(event.data);
        this.recordedSizeText = this.formatBytes(
          this.recordedChunks.reduce((sum, item) => sum + item.size, 0)
        );
        this.syncDocumentTitle();
        this.cdr.markForCheck();
      }
    };

    this.mediaRecorder.onerror = () => {
      this.finishStopWithFailure('The browser reported a recording error. Please try again.');
    };

    this.mediaRecorder.onstop = async () => {
      await this.handleRecorderStop();
    };

    this.mediaRecorder.start(250);

    await this.audioContext?.resume().catch(() => undefined);

    if (this.backgroundAudioEl) {
      void this.backgroundAudioEl.play().catch(() => {
        this.warningText =
          'Background audio could not start automatically in this browser until another interaction.';
        this.cdr.markForCheck();
      });
    }
  }

  private async resolveCanvasSize(): Promise<{ width: number; height: number }> {
    if (this.shareTemplate === 'instagram-reel' || this.shareTemplate === 'facebook-story') {
      return { width: 1080, height: 1920 };
    }

    const screenVideo = this.screenVideoRef?.nativeElement;
    const displayTrack = this.displayStream?.getVideoTracks()[0];
    const settings = displayTrack?.getSettings?.();

    let width = Number(settings?.width) || screenVideo?.videoWidth || 1280;
    let height = Number(settings?.height) || screenVideo?.videoHeight || 720;

    if (this.qualityPreset === '1080p') {
      width = 1920;
      height = 1080;
    } else if (this.qualityPreset === '720p') {
      width = 1280;
      height = 720;
    } else if (this.qualityPreset === '540p') {
      width = 960;
      height = 540;
    }

    if (!Number.isFinite(width) || width < 320) width = 1280;
    if (!Number.isFinite(height) || height < 240) height = 720;

    return { width, height };
  }

  private createCompositionCanvas(width: number, height: number): void {
    this.compositionCanvas = document.createElement('canvas');
    this.compositionCanvas.width = width;
    this.compositionCanvas.height = height;
    this.compositionContext = this.compositionCanvas.getContext('2d', {
      alpha: false,
      desynchronized: true,
    });
  }

  private startCanvasLoop(): void {
    this.stopCanvasLoop();

    const draw = () => {
      const ctx = this.compositionContext;
      const canvas = this.compositionCanvas;
      const screenVideo = this.screenVideoRef?.nativeElement;
      const cameraVideo = this.cameraVideoRef?.nativeElement;

      if (!ctx || !canvas || !screenVideo) {
        return;
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#050816';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (screenVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        this.drawScreenScene(ctx, canvas.width, canvas.height, screenVideo);
      }

      this.drawOverlayFrame(ctx, canvas.width, canvas.height);

      if (
        this.includeCamera &&
        cameraVideo &&
        this.cameraStream &&
        cameraVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA
      ) {
        this.drawCameraBubble(ctx, canvas.width, canvas.height, cameraVideo);
      }

    };

    draw();
    this.startDrawTicker(draw);
  }

  private drawScreenScene(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    screenVideo: HTMLVideoElement
  ): void {
    const isVertical =
      this.shareTemplate === 'instagram-reel' ||
      this.shareTemplate === 'facebook-story';

    if (!isVertical) {
      ctx.drawImage(screenVideo, 0, 0, width, height);
      return;
    }

    // Soft background: shrink then stretch. A canvas blur filter this large was too slow to record live.
    this.blurCanvas ??= Object.assign(document.createElement('canvas'), { width: 27, height: 48 });
    this.blurCanvas.getContext('2d')?.drawImage(screenVideo, 0, 0, 27, 48);
    ctx.drawImage(this.blurCanvas, 0, 0, width, height);
    ctx.fillStyle = 'rgba(5, 8, 22, 0.55)';
    ctx.fillRect(0, 0, width, height);

    const safeBoxW = Math.round(width * 0.88);
    const safeBoxH = Math.round(height * 0.56);

    const sourceW = screenVideo.videoWidth || 1920;
    const sourceH = screenVideo.videoHeight || 1080;
    const sourceRatio = sourceW / sourceH;
    const boxRatio = safeBoxW / safeBoxH;

    let drawW = safeBoxW;
    let drawH = safeBoxH;

    if (sourceRatio > boxRatio) {
      drawH = Math.round(safeBoxW / sourceRatio);
    } else {
      drawW = Math.round(safeBoxH * sourceRatio);
    }

    const x = Math.round((width - drawW) / 2);
    const y = Math.round(height * 0.14);

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.30)';
    ctx.shadowBlur = 42;
    ctx.shadowOffsetY = 18;
    ctx.fillStyle = 'rgba(9, 14, 28, 0.92)';
    this.roundRect(ctx, x - 14, y - 14, drawW + 28, drawH + 28, 28);
    ctx.fill();
    ctx.restore();

    ctx.save();
    this.roundRect(ctx, x, y, drawW, drawH, 20);
    ctx.clip();
    ctx.drawImage(screenVideo, x, y, drawW, drawH);
    ctx.restore();
  }

  private drawOverlayFrame(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number
  ): void {
    const pad = Math.max(14, Math.round(width * 0.012));
    const pillW = Math.max(150, Math.round(width * 0.18));
    const pillH = Math.max(40, Math.round(height * 0.055));

    ctx.save();
    ctx.fillStyle = 'rgba(10, 14, 28, 0.55)';
    this.roundRect(ctx, pad, pad, pillW, pillH, pillH / 2);
    ctx.fill();

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(pad + 22, pad + pillH / 2, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = `${Math.max(16, Math.round(height * 0.024))}px Inter, Arial, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.fillText(`REC  ${this.elapsedText}`, pad + 38, pad + pillH / 2);
    ctx.restore();
  }

  private drawCameraBubble(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    cameraVideo: HTMLVideoElement
  ): void {
    const bubbleWidth = Math.max(180, Math.round(width * 0.18));
    const bubbleHeight = Math.round(bubbleWidth * 0.58);
    const margin = Math.max(20, Math.round(width * 0.018));

    let x = margin;
    let y = margin;

    switch (this.cameraPosition) {
      case 'top-right':
        x = width - bubbleWidth - margin;
        y = margin;
        break;
      case 'bottom-left':
        x = margin;
        y = height - bubbleHeight - margin;
        break;
      case 'bottom-right':
        x = width - bubbleWidth - margin;
        y = height - bubbleHeight - margin;
        break;
      default:
        x = margin;
        y = margin;
        break;
    }

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.28)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    this.roundRect(ctx, x, y, bubbleWidth, bubbleHeight, 22);
    ctx.fill();
    ctx.restore();

    ctx.save();
    this.roundRect(ctx, x, y, bubbleWidth, bubbleHeight, 22);
    ctx.clip();
    ctx.drawImage(cameraVideo, x, y, bubbleWidth, bubbleHeight);
    ctx.restore();

    ctx.save();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255,255,255,0.82)';
    this.roundRect(ctx, x, y, bubbleWidth, bubbleHeight, 22);
    ctx.stroke();
    ctx.restore();
  }

  private async createMixedAudioStream(): Promise<MediaStream> {
    const output = new MediaStream();

    const displayHasAudio = !!this.displayStream?.getAudioTracks().length;
    const micHasAudio = !!this.micStream?.getAudioTracks().length;
    const bgUrl = this.getSelectedBackgroundAudioUrl();
    const hasBackgroundAudio = !!bgUrl;

    if (!displayHasAudio && !micHasAudio && !hasBackgroundAudio) {
      return output;
    }

    const AudioCtor =
      window.AudioContext ||
      (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (!AudioCtor) {
      if (displayHasAudio) {
        this.displayStream!.getAudioTracks().forEach((track) => output.addTrack(track));
      } else if (micHasAudio) {
        this.micStream!.getAudioTracks().forEach((track) => output.addTrack(track));
      }
      return output;
    }

    this.audioContext = new AudioCtor();
    this.audioDestination = this.audioContext.createMediaStreamDestination();

    if (displayHasAudio && this.displayStream) {
      const displaySource = this.audioContext.createMediaStreamSource(this.displayStream);
      this.displayGainNode = this.audioContext.createGain();
      this.displayGainNode.gain.value = 1;
      displaySource.connect(this.displayGainNode).connect(this.audioDestination);
    }

    if (micHasAudio && this.micStream) {
      const micSource = this.audioContext.createMediaStreamSource(this.micStream);
      this.micGainNode = this.audioContext.createGain();
      this.micGainNode.gain.value = 1;
      micSource.connect(this.micGainNode).connect(this.audioDestination);
    }

    if (hasBackgroundAudio && bgUrl) {
      this.stopBackgroundAudio();

      this.backgroundAudioEl = new Audio(bgUrl);
      this.backgroundAudioEl.loop = true;
      this.backgroundAudioEl.preload = 'auto';
      this.backgroundAudioEl.crossOrigin = 'anonymous';
      this.backgroundAudioEl.volume = 0.8;

      this.backgroundAudioSourceNode =
        this.audioContext.createMediaElementSource(this.backgroundAudioEl);

      const bgGainNode = this.audioContext.createGain();
      bgGainNode.gain.value = 0.34;

      this.backgroundAudioSourceNode.connect(bgGainNode).connect(this.audioDestination);
    }

    this.audioDestination.stream.getAudioTracks().forEach((track) => output.addTrack(track));
    return output;
  }

  private getSelectedBackgroundAudioUrl(): string {
    if (this.backgroundAudioMode === 'template') {
      return this.bgAudioTemplates.find((item) => item.id === this.selectedAudioTemplate)?.url || '';
    }

    if (this.backgroundAudioMode === 'upload') {
      return this.uploadedAudioUrl || '';
    }

    return '';
  }

  private stopBackgroundAudio(): void {
    if (this.backgroundAudioEl) {
      this.backgroundAudioEl.pause();
      this.backgroundAudioEl.currentTime = 0;
    }

    try {
      this.backgroundAudioSourceNode?.disconnect();
    } catch {
      // ignore disconnect errors
    }

    this.backgroundAudioSourceNode = undefined;
    this.backgroundAudioEl = undefined;
  }

  private pickBestMimeType(): string {
    const candidates = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=h264,opus',
      'video/webm',
      'video/mp4;codecs=h264,aac',
      'video/mp4',
    ];

    for (const candidate of candidates) {
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(candidate)) {
        return candidate;
      }
    }

    return '';
  }

  private buildFileName(mimeType: string): string {
    const now = new Date();
    const stamp = `${now.getFullYear()}-${this.pad(now.getMonth() + 1)}-${this.pad(now.getDate())}_${this.pad(now.getHours())}-${this.pad(now.getMinutes())}-${this.pad(now.getSeconds())}`;
    const extension = mimeType.includes('mp4') ? 'mp4' : 'webm';
    return `smartutilitiesai-screen-recording-${stamp}.${extension}`;
  }

  private async handleRecorderStop(): Promise<void> {
    try {
      const blob = new Blob(this.recordedChunks, {
        type: this.currentMimeType || 'video/webm',
      });

      if (!blob.size) {
        throw new Error('The recorded file is empty.');
      }

      this.recordingUrl = URL.createObjectURL(blob);
      this.recordedSizeText = this.formatBytes(blob.size);
      this.hasRecording = true;

      this.cdr.detectChanges();
      await this.delay(0);
      await this.attachPlaybackVideo();

      this.statusText = '✅ Recording complete. Preview or download your file.';
      this.finishStopSuccess();
    } catch (error: unknown) {
      this.finishStopWithFailure(this.getReadableError(error));
    }
  }

  private async attachPlaybackVideo(): Promise<void> {
    const playbackVideo = this.playbackVideoRef?.nativeElement;
    if (!playbackVideo || !this.recordingUrl) {
      return;
    }

    playbackVideo.pause();
    playbackVideo.src = this.recordingUrl;
    playbackVideo.load();
    playbackVideo.currentTime = 0;
  }

  private finishStopSuccess(): void {
    this.stopElapsedTimer();
    this.stopCanvasLoop();
    this.stopProcessingAnimation();

    this.isStopping = false;
    this.isProcessing = false;
    this.isPaused = false;
    this.isRecording = false;
    this.isPreparing = false;

    this.cleanupRecorderOnly();
    this.cleanupMediaStreams();
    this.syncDocumentTitle();
    this.cdr.markForCheck();
  }

  private finishStopWithFailure(message: string): void {
    this.stopElapsedTimer();
    this.stopCanvasLoop();
    this.stopProcessingAnimation();

    this.isStopping = false;
    this.isProcessing = false;
    this.isPaused = false;
    this.isRecording = false;
    this.isPreparing = false;

    this.cleanupRecorderOnly();
    this.cleanupMediaStreams();

    this.errorText = message;
    this.statusText = 'Recording ended with an error.';
    this.syncDocumentTitle();
    this.cdr.markForCheck();
  }

  private cleanupRecorderOnly(): void {
    this.closeFloatingTimer();
    this.stopBackgroundAudio();

    this.recorderStream?.getTracks().forEach((track) => track.stop());
    this.recorderStream = undefined;

    this.mixedAudioStream?.getTracks().forEach((track) => track.stop());
    this.mixedAudioStream = undefined;

    if (this.audioContext && this.audioContext.state !== 'closed') {
      this.audioContext.close().catch(() => undefined);
    }

    this.audioContext = undefined;
    this.audioDestination = undefined;
    this.displayGainNode = undefined;
    this.micGainNode = undefined;
    this.mediaRecorder = undefined;
    this.compositionContext = undefined;
    this.compositionCanvas = undefined;
  }

  private cleanupMediaStreams(): void {
    this.displayStream?.getTracks().forEach((track) => track.stop());
    this.micStream?.getTracks().forEach((track) => track.stop());
    this.cameraStream?.getTracks().forEach((track) => track.stop());

    this.displayStream = undefined;
    this.micStream = undefined;
    this.cameraStream = undefined;

    const screenVideo = this.screenVideoRef?.nativeElement;
    const cameraVideo = this.cameraVideoRef?.nativeElement;

    if (screenVideo) {
      screenVideo.pause();
      screenVideo.srcObject = null;
    }

    if (cameraVideo) {
      cameraVideo.pause();
      cameraVideo.srcObject = null;
    }
  }

  private revokeRecordingUrl(): void {
    if (this.recordingUrl) {
      URL.revokeObjectURL(this.recordingUrl);
      this.recordingUrl = undefined;
    }
  }

  private async runCountdown(seconds: number): Promise<boolean> {
    this.countdownVisible = true;

    for (let value = seconds; value > 0; value -= 1) {
      if (this.cancelRequested) {
        this.countdownVisible = false;
        this.cdr.markForCheck();
        return false;
      }

      this.countdownValue = value;
      this.updateFloatingTimer();
      this.cdr.markForCheck();
      await this.delay(1000);
    }

    this.countdownVisible = false;
    this.cdr.markForCheck();
    return !this.cancelRequested;
  }

  private startElapsedTimer(): void {
    this.stopElapsedTimer();

    const update = () => {
      const now = Date.now();
      const pausedMs = this.isPaused && this.pausedAtEpoch ? now - this.pausedAtEpoch : 0;
      const elapsedMs = Math.max(0, now - this.startEpoch - this.pausedAccumulatedMs - pausedMs);
      this.elapsedText = this.formatElapsed(elapsedMs);
      this.syncDocumentTitle();
      this.updateFloatingTimer();
      this.cdr.markForCheck();
    };

    update();
    this.elapsedTimerId = window.setInterval(update, 250);
  }

  private stopElapsedTimer(): void {
    if (this.elapsedTimerId) {
      window.clearInterval(this.elapsedTimerId);
      this.elapsedTimerId = 0;
    }
  }

  private startProcessingAnimation(): void {
    this.stopProcessingAnimation();
    this.processingProgress = 18;

    this.processingTimerId = window.setInterval(() => {
      if (this.processingProgress < 88) {
        this.processingProgress += 6;
        this.cdr.markForCheck();
      }
    }, 90);
  }

  private stopProcessingAnimation(): void {
    if (this.processingTimerId) {
      window.clearInterval(this.processingTimerId);
      this.processingTimerId = 0;
    }

    if (this.isProcessing || this.isStopping || this.hasRecording) {
      this.processingProgress = 100;
    }
  }

  /** requestAnimationFrame stops in a hidden tab, which froze the video. A worker timer keeps going. */
  private startDrawTicker(draw: () => void): void {
    const interval = Math.round(1000 / this.targetFrameRate);
    this.drawWorkerUrl = URL.createObjectURL(
      // Only one frame may be waiting at a time, so a slow computer drops frames instead of queueing them.
      new Blob([`let ready = true; onmessage = () => (ready = true);
        setInterval(() => { if (ready) { ready = false; postMessage(0); } }, ${interval});`], { type: 'text/javascript' })
    );
    this.drawWorker = new Worker(this.drawWorkerUrl);
    this.drawWorker.onmessage = () => {
      draw();
      this.drawWorker?.postMessage(0);
    };
  }

  private stopCanvasLoop(): void {
    this.drawWorker?.terminate();
    this.drawWorker = undefined;
    if (this.drawWorkerUrl) {
      URL.revokeObjectURL(this.drawWorkerUrl);
      this.drawWorkerUrl = '';
    }
  }

  private throwIfCanceled(): void {
    if (this.cancelRequested) {
      throw new Error('Recording canceled.');
    }
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number
  ): void {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  }

  private formatElapsed(ms: number): string {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${this.pad(minutes)}:${this.pad(seconds)}`;
  }

  private formatBytes(bytes: number): string {
    if (!bytes) {
      return '0 MB';
    }

    const units = ['B', 'KB', 'MB', 'GB'];
    let value = bytes;
    let unitIndex = 0;

    while (value >= 1024 && unitIndex < units.length - 1) {
      value /= 1024;
      unitIndex += 1;
    }

    const precision = unitIndex === 0 ? 0 : unitIndex === 1 ? 1 : 2;
    return `${value.toFixed(precision)} ${units[unitIndex]}`;
  }

  private getReadableError(error: unknown): string {
    if (error instanceof DOMException) {
      if (error.name === 'NotAllowedError') {
        return 'Permission was denied. Please allow screen, microphone, or camera access and try again.';
      }
      if (error.name === 'NotFoundError') {
        return 'No suitable media source was found for the selected option.';
      }
      if (error.name === 'AbortError') {
        return 'Screen selection was canceled before recording started.';
      }
      return error.message || 'A browser media error occurred.';
    }

    if (error instanceof Error) {
      return error.message;
    }

    return 'Something went wrong while preparing the recording session.';
  }

  private resetMessages(): void {
    this.errorText = '';
    this.warningText = '';
  }

  private syncDocumentTitle(): void {
    if (typeof document === 'undefined') return;

    if (this.isRecording) {
      document.title = `🔴 REC ${this.elapsedText} • Screen Recorder`;
      return;
    }

    if (this.isPaused) {
      document.title = `⏸️ ${this.elapsedText} • Screen Recorder`;
      return;
    }

    if (this.isPreparing) {
      document.title = '⏳ Preparing • Screen Recorder';
      return;
    }

    if (this.isStopping || this.isProcessing) {
      document.title = '🎬 Finalizing • Screen Recorder';
      return;
    }

    document.title = this.originalDocumentTitle;
  }

  private restoreDocumentTitle(): void {
    if (typeof document !== 'undefined') {
      document.title = this.originalDocumentTitle;
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  private pad(value: number): string {
    return String(value).padStart(2, '0');
  }
}
