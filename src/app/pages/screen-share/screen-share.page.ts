import { CommonModule } from '@angular/common';
import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import * as QRCode from 'qrcode';

type ScreenShareMode = 'share' | 'viewer';
type PeerRole = 'camera' | 'viewer';
type ShareStep = 'idle' | 'room-ready' | 'sharing';
type RecordingTarget = 'local' | 'remote' | null;

type IncomingMessage =
  | {
      type: 'status' | 'error';
      message?: string;
    }
  | {
      type: 'joined';
      roomId: string;
      role: PeerRole;
      participants?: number;
      message?: string;
    }
  | {
      type: 'peer-joined' | 'peer-left' | 'session-ended';
      roomId: string;
      role?: PeerRole;
    }
  | {
      type: 'offer' | 'answer';
      roomId: string;
      from?: PeerRole;
      description: RTCSessionDescriptionInit;
    }
  | {
      type: 'ice-candidate';
      roomId: string;
      from?: PeerRole;
      candidate: RTCIceCandidateInit;
    };

@Component({
  selector: 'app-screen-share',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './screen-share.page.html',
  styleUrls: ['./screen-share.page.scss'],
})
export class ScreenSharePage implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('mediaStage') mediaStageRef?: ElementRef<HTMLElement>;
  @ViewChild('localVideo') localVideoRef?: ElementRef<HTMLVideoElement>;
  @ViewChild('remoteVideo') remoteVideoRef?: ElementRef<HTMLVideoElement>;
  @ViewChild('scannerVideo') scannerVideoRef?: ElementRef<HTMLVideoElement>;

  readonly signalServerUrl = 'wss://smartutilitiesai-signal-server.onrender.com';

  mode: ScreenShareMode = 'share';
  shareStep: ShareStep = 'idle';

  signalConnected = false;
  signalText = 'Connecting to signaling server...';

  connectionText = 'Create a room first to generate the QR code.';
  errorText = '';
  infoText = '';

  sessionId = '';
  sessionInput = '';
  watchUrl = '';
  qrCodeDataUrl = '';

  shareStarted = false;
  viewerJoined = false;
  live = false;
  hasRemoteStream = false;

  wakeLockWanted = false;
  viewerLockedByLink = false;

  scannerOpen = false;
  scannerError = '';
  scannerActive = false;

  includeSystemAudio = true;
  captureCursor = true;
  preferCurrentTab = false;

  screenLabel = 'No screen selected';
  screenResolutionText = '—';
  peerScreenLabel = 'Waiting for shared screen';
  peerResolutionText = '—';
  peerAudioText = 'Unknown';
  localAudioText = 'Off';

  senderOverlayTime = '';
  viewerLocalTime = '';

  remoteAudioMuted = true;
  remoteAudioAvailable = false;
  fullscreenActive = false;
  private fullscreenBusy = false;
  private fullscreenTarget: 'local' | 'remote' | null = null;

  recordingState: 'idle' | 'recording' | 'ready' = 'idle';
  recordingTarget: RecordingTarget = null;
  recordingLabel = '';
  recordedBlobUrl = '';
  recordedFileName = '';

  private clockTimer: ReturnType<typeof setInterval> | null = null;

  readonly supportsWakeLock =
    typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  readonly supportsRecording =
    typeof window !== 'undefined' && 'MediaRecorder' in window;
  readonly supportsQrScanner =
    typeof window !== 'undefined' && 'BarcodeDetector' in window;

  private socket?: WebSocket;
  private pc?: RTCPeerConnection;
  private localStream?: MediaStream;
  private remoteStream?: MediaStream;
  private scannerStream?: MediaStream;
  private pendingRemoteCandidates: RTCIceCandidateInit[] = [];
  private wakeLockSentinel: any = null;
  private joinedRole: PeerRole | null = null;
  private shouldAutoJoinFromQuery = false;
  private makingOffer = false;

  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private scanLoopTimer: ReturnType<typeof setTimeout> | null = null;
  private shouldReconnect = true;
  private barcodeDetector: any = null;

  private mediaRecorder?: MediaRecorder;
  private recordedChunks: BlobPart[] = [];

  private readonly onVisibilityChange = async () => {
    if (typeof document === 'undefined') return;
    if (document.visibilityState === 'visible' && this.wakeLockWanted) {
      await this.requestWakeLock();
    }
  };

  private readonly onFullscreenChange = () => {
    const current = this.getFullscreenElement();
    this.fullscreenActive = !!current;

    if (!current) {
      this.fullscreenTarget = null;
    }

    this.fullscreenBusy = false;
  };

  private readonly onFullscreenError = () => {
    this.fullscreenBusy = false;
    this.fullscreenActive = !!this.getFullscreenElement();
    this.infoText = 'Could not open fullscreen mode.';
  };

  private readonly onBeforeUnload = () => {
    this.shouldReconnect = false;
    this.leaveRoom(false);
    this.closePeerConnection();
    this.stopLocalMedia();
    this.clearRemoteStream();
    this.closeScanner();
    this.stopRecording(false);
    this.closeSocket();
  };

  ngOnInit(): void {
    this.bootstrapFromUrl();
    this.connectSocket();
    this.startClock();

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
      document.addEventListener('fullscreenchange', this.onFullscreenChange);
      document.addEventListener('webkitfullscreenchange' as any, this.onFullscreenChange as EventListener);
      document.addEventListener('fullscreenerror', this.onFullscreenError);
      document.addEventListener('webkitfullscreenerror' as any, this.onFullscreenError as EventListener);
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', this.onBeforeUnload);
    }
  }

  ngAfterViewInit(): void {
    this.attachLocalStream();
    this.attachRemoteStream();

    if (
      this.shouldAutoJoinFromQuery &&
      this.mode === 'viewer' &&
      this.signalConnected &&
      this.sessionInput &&
      !this.viewerJoined
    ) {
      void this.joinAsViewer();
    }
  }

  ngOnDestroy(): void {
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
      document.removeEventListener('fullscreenchange', this.onFullscreenChange);
      document.removeEventListener('webkitfullscreenchange' as any, this.onFullscreenChange as EventListener);
      document.removeEventListener('fullscreenerror', this.onFullscreenError);
      document.removeEventListener('webkitfullscreenerror' as any, this.onFullscreenError as EventListener);
    }

    if (typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', this.onBeforeUnload);
    }

    this.stopClock();
    this.shouldReconnect = false;

    this.leaveRoom(false);
    this.releaseWakeLock();
    this.closePeerConnection();
    this.stopLocalMedia();
    this.clearRemoteStream();
    this.closeScanner();
    this.stopRecording(false);
    this.closeSocket();

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  get sessionIdDisplay(): string {
    return this.sessionId ? this.sessionId.toUpperCase() : '—';
  }

  get signalBadgeClass(): string {
    return this.signalConnected ? 'is-good' : 'is-warn';
  }

  get streamBadgeClass(): string {
    if (this.errorText) return 'is-bad';
    if (this.live) return 'is-good';
    return 'is-warn';
  }

  get pageTitle(): string {
    if (this.mode === 'share') {
      if (this.shareStep === 'idle') return 'Create your share room';
      if (this.shareStep === 'room-ready') return 'Room ready to share';
      return 'Screen is live';
    }
    return 'Watch a live screen';
  }

  get isViewerFocusMode(): boolean {
    return this.mode === 'viewer' && this.viewerLockedByLink;
  }

  get roomCreated(): boolean {
    return !!this.sessionId && this.shareStep !== 'idle';
  }

  get canStartShare(): boolean {
    return this.mode === 'share' && this.roomCreated && !this.shareStarted;
  }

  get canRecordLocal(): boolean {
    return !!this.localStream && this.shareStarted && this.supportsRecording;
  }

  get canRecordRemote(): boolean {
    return !!this.remoteStream && this.hasRemoteStream && this.supportsRecording;
  }

  get fullscreenButtonLabel(): string {
    return this.fullscreenActive ? 'Minimize' : 'Maximize';
  }

  get fullscreenButtonIcon(): string {
    return this.fullscreenActive ? '🗗' : '⛶';
  }

  get recordingActionIcon(): string {
    return this.recordingState === 'recording' ? '⏹' : '⏺';
  }

  get recordingActionLabel(): string {
    return this.recordingState === 'recording' ? 'Stop saving' : 'Save stream';
  }

  get senderCodeDisplay(): string {
    return this.sessionId ? this.sessionId.toUpperCase() : 'Enter sender code';
  }

  private isSenderRole(role?: PeerRole): boolean {
    return role === this.senderJoinRole;
  }

  private get senderJoinRole(): PeerRole {
    return 'camera';
  }

  switchMode(mode: ScreenShareMode): void {
    if (this.mode === mode) return;

    this.resetPageState(false);
    this.mode = mode;
    this.errorText = '';
    this.infoText = '';
    this.viewerLockedByLink = false;

    if (mode === 'share') {
      this.shareStep = 'idle';
      this.connectionText = 'Create a room first to generate the QR code.';
      this.clearViewerQueryParams();
    } else {
      this.connectionText =
        'Enter a session code, scan a QR code, or open a shared link.';
    }
  }

  async createRoom(): Promise<void> {
    this.mode = 'share';
    this.errorText = '';
    this.infoText = '';
    this.closeScanner();

    this.leaveRoom(true);
    this.closePeerConnection();
    this.stopLocalMedia();
    this.clearRemoteStream();
    this.releaseWakeLock();

    this.shareStarted = false;
    this.viewerJoined = false;
    this.live = false;
    this.hasRemoteStream = false;
    this.joinedRole = null;
    this.screenLabel = 'No screen selected';
    this.screenResolutionText = '—';
    this.localAudioText = this.includeSystemAudio ? 'Requested' : 'Off';

    this.sessionId = this.generateSessionId();
    this.sessionInput = this.sessionId;
    this.watchUrl = this.createWatchUrl(this.sessionId);
    await this.buildQrCode();

    this.shareStep = 'room-ready';
    this.connectionText =
      'Room created. Scan the QR code first, then click Start sharing.';
    this.infoText = 'The viewer can scan the QR code now.';
  }

  async startShare(): Promise<void> {
    this.errorText = '';
    this.infoText = '';
    this.viewerLockedByLink = false;
    this.closeScanner();

    if (!this.signalConnected) {
      this.errorText =
        'Signaling server is not connected yet. Wait a moment and try again.';
      return;
    }

    if (!this.roomCreated) {
      this.errorText = 'Create a room first.';
      return;
    }

    try {
      this.leaveRoom(false);
      this.closePeerConnection();
      this.stopLocalMedia();
      this.clearRemoteStream();

      this.joinedRole = this.senderJoinRole;

      await this.startOrReplaceLocalShare(false);
      await this.preparePeerConnection();

      this.sendMessage({
        type: 'join',
        roomId: this.sessionId,
        role: this.senderJoinRole,
      });

      this.shareStarted = true;
      this.shareStep = 'sharing';
      this.connectionText =
        'Screen share started. Waiting for viewer or starting live stream...';
      this.infoText =
        'Choose the full screen, window, or tab from your browser prompt.';
      this.sendMetaUpdate();
    } catch (error) {
      this.errorText = this.toErrorMessage(error);
      this.joinedRole = null;
      this.shareStarted = false;
      this.shareStep = this.roomCreated ? 'room-ready' : 'idle';
      this.stopLocalMedia();
      this.closePeerConnection();
    }
  }

  async replaceSharedScreen(): Promise<void> {
    if (!this.shareStarted) return;

    this.errorText = '';
    this.infoText = '';

    try {
      await this.startOrReplaceLocalShare(true);
      this.sendMetaUpdate();
      this.infoText = 'Shared screen source updated.';
    } catch (error) {
      this.errorText = this.toErrorMessage(error);
    }
  }

  async joinAsViewer(): Promise<void> {
    this.errorText = '';
    this.infoText = '';

    if (!this.signalConnected) {
      this.errorText =
        'Signaling server is not connected yet. Wait a moment and try again.';
      return;
    }

    const nextSession = this.sanitizeSessionId(this.sessionInput);
    if (!nextSession) {
      this.errorText = 'Enter a valid session code.';
      return;
    }

    try {
      this.leaveRoom(false);
      this.closePeerConnection();
      this.clearRemoteStream();

      this.mode = 'viewer';
      this.sessionId = nextSession;
      this.sessionInput = nextSession;
      this.joinedRole = 'viewer';
      this.viewerJoined = true;
      this.shouldAutoJoinFromQuery = false;

      if (this.viewerLockedByLink) {
        this.syncViewerUrl(this.sessionId);
      }

      await this.preparePeerConnection();

      this.sendMessage({
        type: 'join',
        roomId: this.sessionId,
        role: 'viewer',
      });

      this.connectionText = 'Waiting for the sender to send the screen...';
      this.infoText = 'Stay on this page while the screen is live.';
    } catch (error) {
      this.errorText = this.toErrorMessage(error);
      this.joinedRole = null;
      this.viewerJoined = false;
      this.closePeerConnection();
    }
  }

  async toggleWakeLock(): Promise<void> {
    if (!this.supportsWakeLock) return;

    this.wakeLockWanted = !this.wakeLockWanted;

    if (this.wakeLockWanted) {
      await this.requestWakeLock();
    } else {
      this.releaseWakeLock();
      this.infoText = 'Screen wake lock turned off.';
    }
  }

  toggleRemoteAudio(): void {
    if (!this.remoteAudioAvailable) return;

    this.remoteAudioMuted = !this.remoteAudioMuted;
    this.syncRemoteVideoAudio();

    this.infoText = this.remoteAudioMuted
      ? 'Viewer audio muted.'
      : 'Viewer audio unmuted.';
  }

  async copyWatchLink(): Promise<void> {
    if (!this.watchUrl) return;

    try {
      await navigator.clipboard.writeText(this.watchUrl);
      this.infoText = 'Watch link copied.';
    } catch {
      this.infoText = 'Could not copy automatically. Copy the link manually.';
    }
  }

  async copySessionCode(): Promise<void> {
    if (!this.sessionId) return;

    try {
      await navigator.clipboard.writeText(this.sessionId);
      this.infoText = 'Session code copied.';
    } catch {
      this.infoText = 'Could not copy automatically. Copy the code manually.';
    }
  }

  async shareWatchLink(): Promise<void> {
    if (!this.watchUrl) return;

    const nav = navigator as Navigator & {
      share?: (data: {
        title?: string;
        text?: string;
        url?: string;
      }) => Promise<void>;
    };

    if (nav.share) {
      try {
        await nav.share({
          title: 'Screen Share',
          text: 'Open this link to watch the live shared screen.',
          url: this.watchUrl,
        });
        return;
      } catch {
        // ignore
      }
    }

    await this.copyWatchLink();
  }

  async openScanner(): Promise<void> {
    this.mode = 'viewer';
    this.errorText = '';
    this.infoText = '';
    this.scannerError = '';
    this.scannerOpen = true;

    if (!this.supportsQrScanner) {
      this.scannerError =
        'Live QR scanning is not supported in this browser. Use Scan from image or paste the session code.';
      return;
    }

    try {
      this.stopScannerStream();

      this.scannerStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });

      const video = this.scannerVideoRef?.nativeElement;
      if (video) {
        video.srcObject = this.scannerStream;
        video.muted = true;
        await video.play().catch(() => {});
      }

      this.scannerActive = true;
      this.scheduleScanLoop();
      this.infoText = 'Point the scanner at the QR code.';
    } catch (error) {
      this.scannerError = this.toErrorMessage(error);
      this.closeScanner();
    }
  }

  closeScanner(): void {
    this.scannerOpen = false;
    this.scannerActive = false;
    this.scannerError = '';

    if (this.scanLoopTimer) {
      clearTimeout(this.scanLoopTimer);
      this.scanLoopTimer = null;
    }

    this.stopScannerStream();
  }

  async scanQrFromImage(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';

    if (!file) return;

    if (!this.supportsQrScanner) {
      this.scannerError =
        'QR image scanning is not supported in this browser. Paste the session code manually.';
      return;
    }

    try {
      const detector = this.getBarcodeDetector();
      if (!detector) {
        this.scannerError = 'QR scanner is not available.';
        return;
      }

      const bitmap = await createImageBitmap(file);
      const codes = await detector.detect(bitmap);
      (bitmap as any).close?.();

      const rawValue = this.pickRawQrValue(codes);
      if (!rawValue) {
        this.scannerError = 'No QR code was found in the selected image.';
        return;
      }

      await this.consumeScannedValue(rawValue);
    } catch (error) {
      this.scannerError = this.toErrorMessage(error);
    }
  }

  async startLocalRecording(): Promise<void> {
    if (!this.localStream) return;
    this.startRecording(this.localStream, 'local', 'screen-share-recording');
  }

  async startRemoteRecording(): Promise<void> {
    if (!this.remoteStream) return;
    this.startRecording(this.remoteStream, 'remote', 'screen-view-recording');
  }

  stopCurrentRecording(): void {
    this.stopRecording(true);
  }

  downloadRecording(): void {
    if (!this.recordedBlobUrl) return;

    const a = document.createElement('a');
    a.href = this.recordedBlobUrl;
    a.download = this.recordedFileName || 'screen-share-recording.webm';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  clearRecordedVideo(): void {
    if (this.recordedBlobUrl) {
      URL.revokeObjectURL(this.recordedBlobUrl);
    }
    this.recordedBlobUrl = '';
    this.recordedFileName = '';
    if (this.recordingState !== 'recording') {
      this.recordingState = 'idle';
      this.recordingTarget = null;
      this.recordingLabel = '';
    }
  }

  disconnectViewer(): void {
    this.leaveRoom(true);
    this.closePeerConnection();
    this.clearRemoteStream();
    this.viewerJoined = false;
    this.live = false;
    this.hasRemoteStream = false;

    if (this.isViewerFocusMode) {
      this.returnToDefaultPage('Viewer session closed.');
      return;
    }

    this.connectionText = 'Viewer disconnected.';
    this.infoText = '';
  }

  async endShareSession(): Promise<void> {
    this.leaveRoom(true);
    this.closePeerConnection();
    this.stopLocalMedia();
    this.clearRemoteStream();
    this.releaseWakeLock();

    this.shareStarted = false;
    this.live = false;
    this.hasRemoteStream = false;
    this.sessionId = '';
    this.sessionInput = '';
    this.watchUrl = '';
    this.qrCodeDataUrl = '';
    this.shareStep = 'idle';
    this.connectionText = 'Create a room first to generate the QR code.';
    this.infoText = '';
    this.screenLabel = 'No screen selected';
    this.screenResolutionText = '—';
    this.localAudioText = this.includeSystemAudio ? 'Requested' : 'Off';
  }

  closeViewerAndGoHome(): void {
    this.disconnectViewer();
  }

  resetEverything(clearRecording = false): void {
    this.resetPageState(clearRecording);
    this.mode = 'share';
    this.shareStep = 'idle';
    this.connectionText = 'Create a room first to generate the QR code.';
    this.infoText = '';
    this.errorText = '';
    this.viewerLockedByLink = false;
    this.clearViewerQueryParams();
    this.screenLabel = 'No screen selected';
    this.screenResolutionText = '—';
    this.peerScreenLabel = 'Waiting for shared screen';
    this.peerResolutionText = '—';
    this.peerAudioText = 'Unknown';
    this.localAudioText = this.includeSystemAudio ? 'Requested' : 'Off';
  }

  private bootstrapFromUrl(): void {
    if (typeof window === 'undefined') return;

    const params = new URLSearchParams(window.location.search);
    const sessionFromUrl = this.sanitizeSessionId(params.get('session') || '');
    const modeFromUrl = params.get('mode');

    if (modeFromUrl === 'viewer' || sessionFromUrl) {
      this.mode = 'viewer';
      this.viewerLockedByLink = !!sessionFromUrl;
      this.sessionInput = sessionFromUrl;
      this.connectionText = sessionFromUrl
        ? 'Session detected from QR link. Connecting as viewer...'
        : 'Enter a session code, scan a QR code, or open a shared link.';
      this.shouldAutoJoinFromQuery = !!sessionFromUrl;
    }
  }

  private connectSocket(): void {
    if (
      this.socket &&
      (this.socket.readyState === WebSocket.OPEN ||
        this.socket.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    this.closeSocket();

    try {
      this.socket = new WebSocket(this.signalServerUrl);
    } catch {
      this.signalConnected = false;
      this.signalText = 'Signal error: could not open WebSocket';
      return;
    }

    this.socket.onopen = () => {
      this.signalConnected = true;
      this.signalText = 'Signaling connected';
      this.errorText = '';

      if (this.sessionId && this.joinedRole) {
        this.sendMessage({
          type: 'join',
          roomId: this.sessionId,
          role: this.joinedRole,
        });
      } else if (
        this.shouldAutoJoinFromQuery &&
        this.mode === 'viewer' &&
        this.sessionInput &&
        !this.viewerJoined
      ) {
        void this.joinAsViewer();
      }
    };

    this.socket.onclose = () => {
      this.signalConnected = false;
      this.signalText = 'Signaling disconnected. Reconnecting...';
      this.live = false;

      if (!this.errorText) {
        this.connectionText = 'Signaling disconnected. Trying to reconnect...';
      }

      if (this.shouldReconnect) {
        this.reconnectTimer = setTimeout(() => {
          this.connectSocket();
        }, 2000);
      }
    };

    this.socket.onerror = () => {
      this.signalConnected = false;
      this.signalText = 'Signal error: server error';
    };

    this.socket.onmessage = (event: MessageEvent<string>) => {
      let payload: IncomingMessage | null = null;

      try {
        payload = JSON.parse(event.data) as IncomingMessage;
      } catch {
        return;
      }

      if (!payload) return;

      if (payload.type === 'status') {
        if (payload.message) {
          this.infoText = payload.message;
        }
        return;
      }

      if (payload.type === 'error') {
        this.errorText = payload.message || 'Server error';
        return;
      }

      if ('roomId' in payload && payload.roomId !== this.sessionId) {
        return;
      }

      if ((payload as any).type === 'meta-update') {
        const meta = (payload as any).meta || {};

        this.peerScreenLabel = meta.screenLabel || 'Shared screen';
        this.peerResolutionText = meta.resolutionText || 'Dynamic';
        this.peerAudioText = meta.shareAudio ? 'Included' : 'Not included';

        if (this.mode === 'viewer' && meta.overlayTime) {
          this.senderOverlayTime = meta.overlayTime;
        }

        return;
      }

      if (payload.type === 'joined') {
        if (payload.message) {
          this.infoText = payload.message;
        }

        if (
          payload.role === this.senderJoinRole &&
          this.shareStarted &&
          (payload.participants || 0) >= 2
        ) {
          this.connectionText = 'Viewer already waiting. Starting secure stream...';
          void this.makeOffer();
        }

        if (payload.role === 'viewer' && (payload.participants || 0) === 1) {
          this.connectionText = 'Joined. Waiting for sender to start...';
        }

        return;
      }

      if (payload.type === 'peer-joined') {
        if (
          this.mode === 'share' &&
          payload.role === 'viewer' &&
          this.shareStarted
        ) {
          this.connectionText = 'Viewer connected. Starting secure stream...';
          void this.makeOffer();
        }

        if (this.mode === 'viewer' && payload.role === this.senderJoinRole) {
          this.connectionText = 'Sender is online. Waiting for screen...';
        }
        return;
      }

      if (payload.type === 'peer-left') {
        if (payload.role === 'viewer' && this.mode === 'share') {
          this.live = false;
          this.connectionText =
            'Viewer disconnected. Waiting for the next viewer...';
          this.closePeerConnection();
          void this.preparePeerConnection();
        }

        if (payload.role === this.senderJoinRole && this.mode === 'viewer') {
          this.live = false;
          this.viewerJoined = false;
          this.connectionText = 'Sender disconnected.';
          this.closePeerConnection();
          this.clearRemoteStream();

          if (this.isViewerFocusMode) {
            this.returnToDefaultPage('Sender disconnected.');
          }
        }
        return;
      }

      if (payload.type === 'session-ended') {
        this.live = false;
        this.viewerJoined = false;
        this.connectionText = 'Screen sharing session ended.';
        this.closePeerConnection();
        this.clearRemoteStream();

        if (this.isViewerFocusMode) {
          this.returnToDefaultPage('Sender ended the session.');
        }
        return;
      }

      if (
        payload.type === 'offer' ||
        payload.type === 'answer' ||
        payload.type === 'ice-candidate'
      ) {
        void this.handleSignal(payload);
      }
    };
  }

  private async preparePeerConnection(): Promise<void> {
    if (this.pc) return;

    this.pendingRemoteCandidates = [];

    this.pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    });

    if (this.mode === 'viewer') {
      try {
        this.pc.addTransceiver('video', { direction: 'recvonly' });
        this.pc.addTransceiver('audio', { direction: 'recvonly' });
      } catch {
        // ignore
      }
    }

    this.pc.onicecandidate = (event: RTCPeerConnectionIceEvent) => {
      if (!event.candidate || !this.sessionId || !this.joinedRole) return;

      this.sendMessage({
        type: 'ice-candidate',
        roomId: this.sessionId,
        candidate: event.candidate.toJSON(),
      });
    };

    this.pc.onconnectionstatechange = () => {
      const state = this.pc?.connectionState;

      switch (state) {
        case 'connected':
          this.live = true;
          this.connectionText =
            this.mode === 'share'
              ? 'Live. Viewer is watching now.'
              : 'Live. Shared screen connected.';
          break;
        case 'connecting':
          this.connectionText = 'Connecting secure stream...';
          break;
        case 'disconnected':
          this.live = false;
          this.connectionText = 'Connection interrupted. Trying to recover...';
          break;
        case 'failed':
          this.live = false;
          this.connectionText = 'Connection failed. Try reconnecting.';
          break;
        case 'closed':
          this.live = false;
          break;
        default:
          break;
      }
    };

    this.pc.ontrack = (event: RTCTrackEvent) => {
      const incoming = event.streams?.[0];

      if (incoming) {
        this.remoteStream = incoming;
      } else {
        if (!this.remoteStream) {
          this.remoteStream = new MediaStream();
        }
        this.remoteStream.addTrack(event.track);
      }

      this.hasRemoteStream = true;
      this.remoteAudioAvailable =
        (this.remoteStream?.getAudioTracks()?.length || 0) > 0;
      this.attachRemoteStream();

      event.track.onunmute = () => {
        this.hasRemoteStream = true;
        this.remoteAudioAvailable =
          (this.remoteStream?.getAudioTracks()?.length || 0) > 0;
        this.attachRemoteStream();
      };

      event.track.onended = () => {
        this.remoteAudioAvailable =
          (this.remoteStream?.getAudioTracks()?.length || 0) > 0;
      };
    };

    if (this.mode === 'share' && this.localStream) {
      const currentKinds = new Set(
        this.pc.getSenders().map((sender) => sender.track?.kind).filter(Boolean) as string[]
      );

      for (const track of this.localStream.getTracks()) {
        if (!currentKinds.has(track.kind)) {
          this.pc.addTrack(track, this.localStream);
        }
      }
    }
  }

  private async makeOffer(): Promise<void> {
    if (this.makingOffer) return;

    if (!this.pc) {
      await this.preparePeerConnection();
    }
    if (!this.pc) return;

    if (this.mode === 'share' && this.localStream) {
      const currentKinds = new Set(
        this.pc.getSenders().map((sender) => sender.track?.kind).filter(Boolean) as string[]
      );

      for (const track of this.localStream.getTracks()) {
        if (!currentKinds.has(track.kind)) {
          this.pc.addTrack(track, this.localStream);
        }
      }
    }

    try {
      this.makingOffer = true;

      const offer = await this.pc.createOffer();
      await this.pc.setLocalDescription(offer);

      this.sendMessage({
        type: 'offer',
        roomId: this.sessionId,
        description: this.pc.localDescription || offer,
      });
    } catch (error) {
      this.errorText = this.toErrorMessage(error);
    } finally {
      this.makingOffer = false;
    }
  }

  private async handleSignal(
    payload:
      | Extract<IncomingMessage, { type: 'offer' | 'answer' }>
      | Extract<IncomingMessage, { type: 'ice-candidate' }>
  ): Promise<void> {
    try {
      if (!this.pc) {
        await this.preparePeerConnection();
      }
      if (!this.pc) return;

      if (payload.type === 'offer' && payload.description) {
        if (this.mode !== 'viewer') return;

        await this.pc.setRemoteDescription(
          new RTCSessionDescription(payload.description)
        );

        await this.flushPendingIceCandidates();

        const answer = await this.pc.createAnswer();
        await this.pc.setLocalDescription(answer);

        this.sendMessage({
          type: 'answer',
          roomId: this.sessionId,
          description: answer,
        });

        return;
      }

      if (payload.type === 'answer' && payload.description) {
        if (this.mode !== 'share') return;

        await this.pc.setRemoteDescription(
          new RTCSessionDescription(payload.description)
        );

        await this.flushPendingIceCandidates();
        return;
      }

      if (payload.type === 'ice-candidate' && payload.candidate) {
        if (this.pc.remoteDescription) {
          await this.pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
        } else {
          this.pendingRemoteCandidates.push(payload.candidate);
        }
      }
    } catch (error) {
      this.errorText = this.toErrorMessage(error);
    }
  }

  private async flushPendingIceCandidates(): Promise<void> {
    if (
      !this.pc ||
      !this.pc.remoteDescription ||
      !this.pendingRemoteCandidates.length
    ) {
      return;
    }

    const queued = [...this.pendingRemoteCandidates];
    this.pendingRemoteCandidates = [];

    for (const candidate of queued) {
      await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
    }
  }

  private async startOrReplaceLocalShare(replaceOnly: boolean): Promise<void> {
    if (!(navigator.mediaDevices as any)?.getDisplayMedia) {
      throw new Error('This browser does not support screen sharing.');
    }

    const constraints: any = {
      video: {
        frameRate: { ideal: 30, max: 30 },
        cursor: this.captureCursor ? 'always' : 'never',
      },
      audio: this.includeSystemAudio,
      preferCurrentTab: this.preferCurrentTab,
      selfBrowserSurface: 'exclude',
      systemAudio: this.includeSystemAudio ? 'include' : 'exclude',
      surfaceSwitching: 'include',
    };

    const stream = await (navigator.mediaDevices as any).getDisplayMedia(
      constraints
    );

    const videoTrack = stream.getVideoTracks()[0];
    if (!videoTrack) {
      stream.getTracks().forEach((track: MediaStreamTrack) => track.stop());
      throw new Error('Could not access a usable screen share track.');
    }

    const oldStream = this.localStream;
    this.localStream = stream;

    const videoSettings = videoTrack.getSettings?.() || {};
    const width = Number(videoSettings.width || 0);
    const height = Number(videoSettings.height || 0);

    this.screenLabel = videoTrack.label || 'Shared screen';
    this.screenResolutionText =
      width > 0 && height > 0 ? `${width} × ${height}` : 'Dynamic';
    this.localAudioText = stream.getAudioTracks().length > 0 ? 'Included' : 'Off';

    videoTrack.onended = () => {
      this.handleBrowserShareEnded();
    };

    this.attachLocalStream();

    if (replaceOnly && this.pc) {
      const senders = this.pc.getSenders();
      const nextVideoTrack = stream.getVideoTracks()[0];
      const nextAudioTrack = stream.getAudioTracks()[0] || null;

      const videoSender = senders.find((sender) => sender.track?.kind === 'video');
      const audioSender = senders.find((sender) => sender.track?.kind === 'audio');

      if (videoSender) {
        await videoSender.replaceTrack(nextVideoTrack);
      } else if (nextVideoTrack) {
        this.pc.addTrack(nextVideoTrack, stream);
      }

      if (audioSender) {
        await audioSender.replaceTrack(nextAudioTrack);
      } else if (nextAudioTrack) {
        this.pc.addTrack(nextAudioTrack, stream);
      }
    }

    if (oldStream) {
      oldStream.getTracks().forEach((track) => track.stop());
    }
  }

  private handleBrowserShareEnded(): void {
    if (!this.shareStarted) return;

    this.leaveRoom(false);
    this.closePeerConnection();
    this.stopLocalMedia();
    this.releaseWakeLock();

    this.shareStarted = false;
    this.live = false;
    this.joinedRole = null;
    this.shareStep = this.sessionId ? 'room-ready' : 'idle';
    this.connectionText = 'Screen sharing stopped from browser controls.';
    this.infoText = 'You can start sharing again or end the session.';
  }

  private attachLocalStream(): void {
    const video = this.localVideoRef?.nativeElement;
    if (!video) return;

    video.srcObject = this.localStream ?? null;
    video.muted = true;

    if (this.localStream) {
      void video.play().catch(() => {});
    }
  }

  private attachRemoteStream(): void {
    const video = this.remoteVideoRef?.nativeElement;
    if (!video) return;

    video.srcObject = this.remoteStream ?? null;
    video.autoplay = true;
    video.playsInline = true;
    this.syncRemoteVideoAudio();

    if (this.remoteStream) {
      const playNow = async () => {
        try {
          await video.play();
        } catch {
          // ignore autoplay issues
        }
      };

      if (video.readyState >= 1) {
        void playNow();
      } else {
        video.onloadedmetadata = () => {
          void playNow();
        };
      }
    }
  }

  private syncRemoteVideoAudio(): void {
    const video = this.remoteVideoRef?.nativeElement;
    if (!video) return;
    video.muted = this.remoteAudioMuted;
  }

  private clearRemoteStream(): void {
    this.remoteStream = undefined;
    this.hasRemoteStream = false;
    this.remoteAudioAvailable = false;
    this.peerScreenLabel = 'Waiting for shared screen';
    this.peerResolutionText = '—';
    this.peerAudioText = 'Unknown';

    const video = this.remoteVideoRef?.nativeElement;
    if (video) {
      video.srcObject = null;
    }
  }

  private closePeerConnection(): void {
    if (!this.pc) return;

    try {
      this.pc.onicecandidate = null;
      this.pc.ontrack = null;
      this.pc.onconnectionstatechange = null;
      this.pc.close();
    } catch {
      // ignore
    }

    this.pc = undefined;
    this.pendingRemoteCandidates = [];
    this.makingOffer = false;
    this.live = false;
  }

  private stopLocalMedia(): void {
    if (!this.localStream) return;

    this.localStream.getTracks().forEach((track) => track.stop());
    this.localStream = undefined;

    const video = this.localVideoRef?.nativeElement;
    if (video) {
      video.srcObject = null;
    }
  }

  private leaveRoom(clearSession: boolean): void {
    if (this.sessionId && this.joinedRole) {
      this.sendMessage({
        type: 'leave',
        roomId: this.sessionId,
      });
    }

    this.joinedRole = null;

    if (clearSession) {
      this.sessionId = '';
      this.watchUrl = '';
      this.sessionInput = '';
      this.qrCodeDataUrl = '';
    }
  }

  private resetPageState(clearRecording = false): void {
    this.leaveRoom(true);
    this.closePeerConnection();
    this.stopLocalMedia();
    this.clearRemoteStream();
    this.releaseWakeLock();
    this.closeScanner();

    this.shareStarted = false;
    this.viewerJoined = false;
    this.live = false;
    this.hasRemoteStream = false;
    this.sessionId = '';
    this.watchUrl = '';
    this.sessionInput = '';
    this.qrCodeDataUrl = '';

    if (clearRecording) {
      this.clearRecordedVideo();
    }
  }

  private createWatchUrl(sessionId: string): string {
    if (typeof window === 'undefined') return '';

    const url = new URL(window.location.href);
    url.search = '';
    url.searchParams.set('mode', 'viewer');
    url.searchParams.set('session', sessionId);
    return url.toString();
  }

  private sanitizeSessionId(value: string): string {
    return (value || '')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 32);
  }

  private generateSessionId(): string {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const bytes = new Uint8Array(6);
      crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) =>
        b.toString(16).padStart(2, '0')
      ).join('');
    }

    return Math.random().toString(36).slice(2, 14);
  }

  private async buildQrCode(): Promise<void> {
    if (!this.watchUrl) {
      this.qrCodeDataUrl = '';
      return;
    }

    this.qrCodeDataUrl = await QRCode.toDataURL(this.watchUrl, {
      width: 280,
      margin: 1,
      errorCorrectionLevel: 'M',
    });
  }

  private getBarcodeDetector(): any | null {
    if (typeof window === 'undefined') return null;

    const BarcodeDetectorCtor = (window as any).BarcodeDetector;
    if (!BarcodeDetectorCtor) return null;

    if (!this.barcodeDetector) {
      this.barcodeDetector = new BarcodeDetectorCtor({
        formats: ['qr_code'],
      });
    }

    return this.barcodeDetector;
  }

  private scheduleScanLoop(): void {
    if (!this.scannerActive) return;

    if (this.scanLoopTimer) {
      clearTimeout(this.scanLoopTimer);
    }

    this.scanLoopTimer = setTimeout(() => {
      void this.scanFrame();
    }, 250);
  }

  private async scanFrame(): Promise<void> {
    if (!this.scannerActive) return;

    const detector = this.getBarcodeDetector();
    const video = this.scannerVideoRef?.nativeElement;

    if (!detector || !video || video.readyState < 2) {
      this.scheduleScanLoop();
      return;
    }

    try {
      const codes = await detector.detect(video);
      const rawValue = this.pickRawQrValue(codes);

      if (rawValue) {
        await this.consumeScannedValue(rawValue);
        return;
      }
    } catch {
      // ignore
    }

    this.scheduleScanLoop();
  }

  private pickRawQrValue(codes: any[]): string {
    const first = Array.isArray(codes)
      ? codes.find((item) => typeof item?.rawValue === 'string')
      : null;

    return first?.rawValue?.trim?.() || '';
  }

  private async consumeScannedValue(rawValue: string): Promise<void> {
    const session = this.extractSessionFromScannedValue(rawValue);

    if (!session) {
      this.scannerError = 'QR code does not contain a valid screen share session.';
      return;
    }

    this.viewerLockedByLink = true;
    this.sessionInput = session;
    this.sessionId = session;
    this.syncViewerUrl(session);
    this.closeScanner();
    await this.joinAsViewer();
  }

  private extractSessionFromScannedValue(rawValue: string): string {
    const text = (rawValue || '').trim();
    if (!text) return '';

    try {
      const url = new URL(text);
      const session = this.sanitizeSessionId(
        url.searchParams.get('session') || ''
      );
      if (session) return session;
    } catch {
      // scanned text may be only the session code
    }

    return this.sanitizeSessionId(text);
  }

  private stopScannerStream(): void {
    if (!this.scannerStream) return;

    this.scannerStream.getTracks().forEach((track) => track.stop());
    this.scannerStream = undefined;

    const video = this.scannerVideoRef?.nativeElement;
    if (video) {
      video.srcObject = null;
    }
  }

  private syncViewerUrl(sessionId: string): void {
    if (typeof window === 'undefined') return;

    const url = new URL(window.location.href);
    url.search = '';
    url.searchParams.set('mode', 'viewer');
    url.searchParams.set('session', sessionId);
    window.history.replaceState({}, '', url.toString());
  }

  private clearViewerQueryParams(): void {
    if (typeof window === 'undefined') return;

    const url = new URL(window.location.href);
    url.search = '';
    window.history.replaceState({}, '', url.toString());
  }

  private returnToDefaultPage(message = ''): void {
    this.viewerLockedByLink = false;
    this.clearViewerQueryParams();
    this.resetEverything(false);
    this.infoText = message;
  }

  private async requestWakeLock(): Promise<void> {
    if (!this.supportsWakeLock) return;

    try {
      const nav = navigator as Navigator & {
        wakeLock?: {
          request: (type: 'screen') => Promise<any>;
        };
      };

      this.wakeLockSentinel = await nav.wakeLock?.request('screen');
      this.infoText = 'Screen wake lock enabled.';
    } catch {
      this.infoText = 'Wake lock could not be enabled on this device.';
      this.wakeLockWanted = false;
    }
  }

  private releaseWakeLock(): void {
    if (this.wakeLockSentinel?.release) {
      void this.wakeLockSentinel.release();
    }
    this.wakeLockSentinel = null;
    this.wakeLockWanted = false;
  }

  private startRecording(
    stream: MediaStream,
    target: Exclude<RecordingTarget, null>,
    fileBase: string
  ): void {
    if (!this.supportsRecording) return;

    if (this.mediaRecorder && this.recordingState === 'recording') {
      this.stopRecording(false);
    }

    this.clearRecordedVideo();
    this.recordedChunks = [];

    const mimeType = this.pickRecordingMimeType();
    const options = mimeType ? { mimeType } : undefined;

    try {
      this.mediaRecorder = new MediaRecorder(stream, options as MediaRecorderOptions);
    } catch {
      this.errorText = 'This browser could not start video recording.';
      return;
    }

    this.recordingTarget = target;
    this.recordingLabel =
      target === 'local'
        ? 'Saving shared screen locally...'
        : 'Saving the viewed screen locally...';
    this.recordingState = 'recording';
    this.recordedFileName = `${fileBase}-${Date.now()}.webm`;

    this.mediaRecorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        this.recordedChunks.push(event.data);
      }
    };

    this.mediaRecorder.onstop = () => {
      const blob = new Blob(this.recordedChunks, {
        type: this.mediaRecorder?.mimeType || 'video/webm',
      });

      if (blob.size > 0) {
        this.recordedBlobUrl = URL.createObjectURL(blob);
        this.recordingState = 'ready';
        this.infoText = 'Recording is ready to download.';
      } else {
        this.recordingState = 'idle';
        this.recordingTarget = null;
        this.recordingLabel = '';
      }
    };

    this.mediaRecorder.start(1000);
    this.infoText =
      target === 'local'
        ? 'Local screen recording started.'
        : 'Viewer recording started.';
  }

  private stopRecording(showMessage: boolean): void {
    if (!this.mediaRecorder || this.recordingState !== 'recording') return;

    try {
      this.mediaRecorder.stop();
    } catch {
      // ignore
    }

    if (showMessage) {
      this.infoText = 'Stopping recording...';
    }
  }

  private pickRecordingMimeType(): string {
    const candidates = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
      'video/mp4',
    ];

    for (const candidate of candidates) {
      if ((window as any).MediaRecorder?.isTypeSupported?.(candidate)) {
        return candidate;
      }
    }

    return '';
  }

  private sendMessage(payload: Record<string, unknown>): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return;
    }

    this.socket.send(JSON.stringify(payload));
  }

  private closeSocket(): void {
    if (!this.socket) return;

    this.socket.onopen = null;
    this.socket.onclose = null;
    this.socket.onerror = null;
    this.socket.onmessage = null;

    if (
      this.socket.readyState === WebSocket.OPEN ||
      this.socket.readyState === WebSocket.CONNECTING
    ) {
      this.socket.close();
    }

    this.socket = undefined;
  }

  private toErrorMessage(error: unknown): string {
    if (error instanceof Error && error.message) {
      return error.message;
    }
    return 'Something went wrong. Please try again.';
  }

  private startClock(): void {
    this.stopClock();

    this.updateClockText();
    this.clockTimer = setInterval(() => {
      this.updateClockText();
      if (this.sessionId && this.joinedRole === this.senderJoinRole) {
        this.sendMetaUpdate();
      }
    }, 1000);
  }

  private stopClock(): void {
    if (this.clockTimer) {
      clearInterval(this.clockTimer);
      this.clockTimer = null;
    }
  }

  private updateClockText(): void {
    const now = new Date();
    const formatted = now.toLocaleString([], {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });

    if (this.mode === 'share') {
      this.senderOverlayTime = formatted;
    } else {
      this.viewerLocalTime = formatted;
    }
  }

  protected sendMetaUpdate(): void {
    if (!this.sessionId || this.joinedRole !== this.senderJoinRole) return;

    this.sendMessage({
      type: 'meta-update',
      roomId: this.sessionId,
      meta: {
        screenLabel: this.screenLabel,
        resolutionText: this.screenResolutionText,
        shareAudio: this.localAudioText === 'Included',
        overlayTime:
          this.mode === 'share' ? this.senderOverlayTime : this.viewerLocalTime,
      },
    });
  }


  async toggleFullscreen(target: 'local' | 'remote'): Promise<void> {
    if (typeof document === 'undefined' || this.fullscreenBusy) return;

    const stage = this.mediaStageRef?.nativeElement;

    const video =
      target === 'local'
        ? this.localVideoRef?.nativeElement
        : this.remoteVideoRef?.nativeElement;

    if (!stage && !video) return;

    const fullscreenStage = stage as
      | (HTMLElement & {
          webkitRequestFullscreen?: () => Promise<void> | void;
        })
      | undefined;

    const fullscreenVideo = video as
      | (HTMLVideoElement & {
          webkitEnterFullscreen?: () => void;
          webkitRequestFullscreen?: () => Promise<void> | void;
        })
      | undefined;

    const fullscreenDoc = document as Document & {
      webkitExitFullscreen?: () => Promise<void> | void;
      webkitFullscreenElement?: Element | null;
    };

    try {
      this.fullscreenBusy = true;

      const current = this.getFullscreenElement();
      if (current) {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else {
          await Promise.resolve(fullscreenDoc.webkitExitFullscreen?.());
        }

        this.fullscreenActive = false;
        this.fullscreenTarget = null;
        this.fullscreenBusy = false;
        return;
      }

      if (fullscreenStage?.requestFullscreen) {
        await fullscreenStage.requestFullscreen();
      } else if (fullscreenStage?.webkitRequestFullscreen) {
        await Promise.resolve(fullscreenStage.webkitRequestFullscreen());
      } else if (fullscreenVideo?.requestFullscreen) {
        await fullscreenVideo.requestFullscreen();
      } else if (fullscreenVideo?.webkitRequestFullscreen) {
        await Promise.resolve(fullscreenVideo.webkitRequestFullscreen());
      } else if (fullscreenVideo?.webkitEnterFullscreen) {
        fullscreenVideo.webkitEnterFullscreen();
      } else {
        throw new Error('Fullscreen is not supported on this device.');
      }

      this.fullscreenActive = true;
      this.fullscreenTarget = target;
      this.fullscreenBusy = false;
    } catch {
      this.fullscreenBusy = false;
      this.fullscreenActive = !!this.getFullscreenElement();
      this.infoText = 'Could not open fullscreen mode.';
    }
  }

  private getFullscreenElement(): Element | null {
    if (typeof document === 'undefined') return null;

    const fullscreenDoc = document as Document & {
      webkitFullscreenElement?: Element | null;
    };

    return document.fullscreenElement || fullscreenDoc.webkitFullscreenElement || null;
  }
}
