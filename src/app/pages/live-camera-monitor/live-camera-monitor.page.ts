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

type LiveCameraMode = 'camera' | 'viewer';
type PeerRole = 'camera' | 'viewer';
type CameraStep = 'idle' | 'room-ready' | 'streaming';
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
  selector: 'app-live-camera-monitor',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './live-camera-monitor.page.html',
  styleUrls: ['./live-camera-monitor.page.scss'],
})
export class LiveCameraMonitorPage
  implements OnInit, AfterViewInit, OnDestroy
{
  @ViewChild('localVideo') localVideoRef?: ElementRef<HTMLVideoElement>;
  @ViewChild('remoteVideo') remoteVideoRef?: ElementRef<HTMLVideoElement>;
  @ViewChild('scannerVideo') scannerVideoRef?: ElementRef<HTMLVideoElement>;

  readonly signalServerUrl = 'wss://smartutilitiesai-signal-server.onrender.com';

  mode: LiveCameraMode = 'camera';
  cameraStep: CameraStep = 'idle';

  signalConnected = false;
  signalText = 'Connecting to signaling server...';

  connectionText = 'Create a room first to generate the QR code.';
  errorText = '';
  infoText = '';

  sessionId = '';
  sessionInput = '';
  watchUrl = '';
  qrCodeDataUrl = '';

  cameraStarted = false;
  viewerJoined = false;
  live = false;
  hasRemoteStream = false;

  facingMode: 'environment' | 'user' = 'environment';
  mirrorPreview = false;

  wakeLockWanted = false;
  viewerLockedByLink = false;

  scannerOpen = false;
  scannerError = '';
  scannerActive = false;

  recordingState: 'idle' | 'recording' | 'ready' = 'idle';
  recordingTarget: RecordingTarget = null;
  recordingLabel = '';
  recordedBlobUrl = '';
  recordedFileName = '';
shareMyLocation = false;
allowRemoteCameraControl = false;

myLocationText = 'Location hidden';
peerLocationText = 'Location hidden';

senderOverlayTime = '';
viewerLocalTime = '';

peerWantsFlip = false;
pendingControlMessage = '';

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
    if (this.mode === 'camera') {
      if (this.cameraStep === 'idle') return 'Create your room';
      if (this.cameraStep === 'room-ready') return 'Room ready';
      return 'Camera live';
    }
    return 'Watch a live camera';
  }

  get isViewerFocusMode(): boolean {
    return this.mode === 'viewer' && this.viewerLockedByLink;
  }

  get roomCreated(): boolean {
    return !!this.sessionId && this.cameraStep !== 'idle';
  }

  get canStartCamera(): boolean {
    return this.mode === 'camera' && this.roomCreated && !this.cameraStarted;
  }

  get canRecordLocal(): boolean {
    return !!this.localStream && this.cameraStarted && this.supportsRecording;
  }

  get canRecordRemote(): boolean {
    return !!this.remoteStream && this.hasRemoteStream && this.supportsRecording;
  }

  switchMode(mode: LiveCameraMode): void {
    if (this.mode === mode) return;

    this.resetPageState(false);
    this.mode = mode;
    this.errorText = '';
    this.infoText = '';
    this.viewerLockedByLink = false;

    if (mode === 'camera') {
      this.cameraStep = 'idle';
      this.connectionText = 'Create a room first to generate the QR code.';
      this.clearViewerQueryParams();
    } else {
      this.connectionText =
        'Enter a session code, scan a QR code, or open a shared link.';
    }
  }

  async createRoom(): Promise<void> {
    this.mode = 'camera';
    this.errorText = '';
    this.infoText = '';
    this.closeScanner();

    this.leaveRoom(true);
    this.closePeerConnection();
    this.stopLocalMedia();
    this.clearRemoteStream();
    this.releaseWakeLock();

    this.cameraStarted = false;
    this.viewerJoined = false;
    this.live = false;
    this.hasRemoteStream = false;
    this.joinedRole = null;

    this.sessionId = this.generateSessionId();
    this.sessionInput = this.sessionId;
    this.watchUrl = this.createWatchUrl(this.sessionId);
    await this.buildQrCode();

    this.cameraStep = 'room-ready';
    this.connectionText =
      'Room created. Scan the QR code first, then click Start camera.';
    this.infoText = 'The viewer can scan the QR code now.';
  }

  async startCamera(): Promise<void> {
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

      this.joinedRole = 'camera';

      await this.startOrReplaceLocalCamera(false);
      await this.preparePeerConnection();

      this.sendMessage({
        type: 'join',
        roomId: this.sessionId,
        role: 'camera',
      });

      this.cameraStarted = true;
      this.cameraStep = 'streaming';
      this.connectionText =
        'Camera started. Waiting for viewer or starting live stream...';
      this.infoText =
        'Keep this page open on the camera device for a stable stream.';
    } catch (error) {
      this.errorText = this.toErrorMessage(error);
      this.joinedRole = null;
      this.cameraStarted = false;
      this.cameraStep = this.roomCreated ? 'room-ready' : 'idle';
      this.stopLocalMedia();
      this.closePeerConnection();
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

      this.connectionText = 'Waiting for the camera to send video...';
      this.infoText = 'Stay on this page while the stream is live.';
    } catch (error) {
      this.errorText = this.toErrorMessage(error);
      this.joinedRole = null;
      this.viewerJoined = false;
      this.closePeerConnection();
    }
  }

  async flipCamera(): Promise<void> {
    if (!this.cameraStarted) return;

    this.errorText = '';
    this.infoText = '';

    try {
      this.facingMode =
        this.facingMode === 'environment' ? 'user' : 'environment';
      this.mirrorPreview = this.facingMode === 'user';
      await this.startOrReplaceLocalCamera(true);
      this.infoText =
        this.facingMode === 'environment'
          ? 'Rear camera selected.'
          : 'Front camera selected.';
    } catch (error) {
      this.errorText = this.toErrorMessage(error);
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
          title: 'Live Camera Monitor',
          text: 'Open this link to watch the live camera.',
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
    this.startRecording(this.localStream, 'local', 'camera-recording');
  }

  async startRemoteRecording(): Promise<void> {
    if (!this.remoteStream) return;
    this.startRecording(this.remoteStream, 'remote', 'viewer-recording');
  }

  stopCurrentRecording(): void {
    this.stopRecording(true);
  }

  downloadRecording(): void {
    if (!this.recordedBlobUrl) return;

    const a = document.createElement('a');
    a.href = this.recordedBlobUrl;
    a.download = this.recordedFileName || 'live-camera-recording.webm';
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

  endCameraSession(): void {
    this.leaveRoom(true);
    this.closePeerConnection();
    this.stopLocalMedia();
    this.clearRemoteStream();
    this.releaseWakeLock();

    this.cameraStarted = false;
    this.live = false;
    this.hasRemoteStream = false;
    this.sessionId = '';
    this.sessionInput = '';
    this.watchUrl = '';
    this.qrCodeDataUrl = '';
    this.cameraStep = 'idle';
    this.connectionText = 'Create a room first to generate the QR code.';
    this.infoText = '';
  }

  closeViewerAndGoHome(): void {
    this.disconnectViewer();
  }

  resetEverything(clearRecording = false): void {
    this.resetPageState(clearRecording);
    this.mode = 'camera';
    this.cameraStep = 'idle';
    this.connectionText = 'Create a room first to generate the QR code.';
    this.infoText = '';
    this.errorText = '';
    this.viewerLockedByLink = false;
    this.clearViewerQueryParams();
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

      if (payload.type === 'joined') {
        if (payload.message) {
          this.infoText = payload.message;
        }

        if (
          payload.role === 'camera' &&
          this.cameraStarted &&
          (payload.participants || 0) >= 2
        ) {
          this.connectionText = 'Viewer already waiting. Starting secure stream...';
          void this.makeOffer();
        }

        if (payload.role === 'viewer' && (payload.participants || 0) === 1) {
          this.connectionText = 'Joined. Waiting for camera to start...';
        }
if ((payload as any).type === 'meta-update') {
  const meta = (payload as any).meta || {};

  if (meta.myLocationText) {
    this.peerLocationText = meta.myLocationText;
  } else {
    this.peerLocationText = 'Location hidden';
  }

  if (this.mode === 'viewer' && meta.overlayTime) {
    this.senderOverlayTime = meta.overlayTime;
  }

  return;
}

if ((payload as any).type === 'camera-control-request') {
   this.handleCameraControlRequest(payload as any);
  return;
}

if ((payload as any).type === 'camera-control-response') {
  this.handleCameraControlResponse(payload as any);
  return;
}
        return;
      }

      if (payload.type === 'peer-joined') {
        if (
          this.mode === 'camera' &&
          payload.role === 'viewer' &&
          this.cameraStarted
        ) {
          this.connectionText = 'Viewer connected. Starting secure stream...';
          void this.makeOffer();
        }

        if (this.mode === 'viewer' && payload.role === 'camera') {
          this.connectionText = 'Camera is online. Waiting for video...';
        }
        return;
      }

      if (payload.type === 'peer-left') {
        if (payload.role === 'viewer' && this.mode === 'camera') {
          this.live = false;
          this.connectionText =
            'Viewer disconnected. Waiting for the next viewer...';
          this.closePeerConnection();
          void this.preparePeerConnection();
        }

        if (payload.role === 'camera' && this.mode === 'viewer') {
          this.live = false;
          this.viewerJoined = false;
          this.connectionText = 'Camera disconnected.';
          this.closePeerConnection();
          this.clearRemoteStream();

          if (this.isViewerFocusMode) {
            this.returnToDefaultPage('Camera disconnected.');
          }
        }
        return;
      }

      if (payload.type === 'session-ended') {
        this.live = false;
        this.viewerJoined = false;
        this.connectionText = 'Camera session ended.';
        this.closePeerConnection();
        this.clearRemoteStream();

        if (this.isViewerFocusMode) {
          this.returnToDefaultPage('Camera session ended.');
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

    // Viewer explicitly requests a video receiver
    if (this.mode === 'viewer') {
      try {
        this.pc.addTransceiver('video', { direction: 'recvonly' });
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
            this.mode === 'camera'
              ? 'Live. Viewer is watching now.'
              : 'Live. Camera stream connected.';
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

    this.pc.ontrack = async (event: RTCTrackEvent) => {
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
      this.attachRemoteStream();

      event.track.onunmute = () => {
        this.hasRemoteStream = true;
        this.attachRemoteStream();
      };
    };

    if (this.mode === 'camera' && this.localStream) {
      const alreadyHasVideoSender = this.pc
        .getSenders()
        .some((sender) => sender.track?.kind === 'video');

      if (!alreadyHasVideoSender) {
        for (const track of this.localStream.getTracks()) {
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

    if (this.mode === 'camera' && this.localStream) {
      const hasVideoSender = this.pc
        .getSenders()
        .some((sender) => sender.track?.kind === 'video');

      if (!hasVideoSender) {
        for (const track of this.localStream.getTracks()) {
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
        if (this.mode !== 'camera') return;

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

  private async startOrReplaceLocalCamera(
    replaceOnly: boolean
  ): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('This browser does not support camera access.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: this.facingMode },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
    });

    const newTrack = stream.getVideoTracks()[0];
    if (!newTrack) {
      throw new Error('Could not access a usable camera track.');
    }

    const oldStream = this.localStream;
    this.localStream = stream;
    this.mirrorPreview = this.facingMode === 'user';
    this.attachLocalStream();

    if (replaceOnly && this.pc) {
      const sender = this.pc
        .getSenders()
        .find((item) => item.track?.kind === 'video');

      if (sender) {
        await sender.replaceTrack(newTrack);
      } else {
        this.pc.addTrack(newTrack, stream);
      }
    }

    if (oldStream) {
      oldStream.getTracks().forEach((track) => track.stop());
    }
  }

  private attachLocalStream(): void {
    const video = this.localVideoRef?.nativeElement;
    if (!video) return;

    video.srcObject = this.localStream ?? null;
    if (this.localStream) {
      video.muted = true;
      void video.play().catch(() => {});
    }
  }

  private attachRemoteStream(): void {
    const video = this.remoteVideoRef?.nativeElement;
    if (!video) return;

    video.srcObject = this.remoteStream ?? null;
    video.autoplay = true;
    video.playsInline = true;
    video.muted = true;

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

  private clearRemoteStream(): void {
    this.remoteStream = undefined;
    this.hasRemoteStream = false;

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

    this.cameraStarted = false;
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
      this.scannerError = 'QR code does not contain a valid camera session.';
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
      target === 'local' ? 'Saving local camera video...' : 'Saving viewed video...';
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
        ? 'Local camera recording started.'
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
  }, 1000);
  this.sendMetaUpdate();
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

  if (this.mode === 'camera') {
    this.senderOverlayTime = formatted;
  } else {
    this.viewerLocalTime = formatted;
  }
}

async toggleLocationSharing(): Promise<void> {
  this.shareMyLocation = !this.shareMyLocation;

  if (!this.shareMyLocation) {
    this.myLocationText = 'Location hidden';
    this.sendMetaUpdate();
    return;
  }

  if (!navigator.geolocation) {
    this.errorText = 'Geolocation is not supported in this browser.';
    this.shareMyLocation = false;
    return;
  }

  navigator.geolocation.getCurrentPosition(
    (position) => {
      const { latitude, longitude } = position.coords;
      this.myLocationText = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
      this.sendMetaUpdate();
    },
    () => {
      this.errorText = 'Location permission denied or unavailable.';
      this.shareMyLocation = false;
      this.myLocationText = 'Location hidden';
    },
    {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 30000,
    }
  );
}

protected sendMetaUpdate(): void {
  if (!this.sessionId || !this.joinedRole) return;

  this.sendMessage({
    type: 'meta-update',
    roomId: this.sessionId,
    meta: {
      shareLocation: this.shareMyLocation,
      myLocationText: this.shareMyLocation ? this.myLocationText : '',
      allowRemoteCameraControl: this.allowRemoteCameraControl,
      overlayTime: this.mode === 'camera' ? this.senderOverlayTime : this.viewerLocalTime,
    },
  });
}

requestRemoteFlip(): void {
  if (!this.sessionId || this.mode !== 'viewer') return;

  this.sendMessage({
    type: 'camera-control-request',
    roomId: this.sessionId,
    action: 'flip-camera',
  });

  this.infoText = 'Flip request sent to camera device.';
}

private async handleCameraControlRequest(msg: any): Promise<void> {
  if (this.mode !== 'camera') return;
  if (msg.action !== 'flip-camera') return;

  if (!this.allowRemoteCameraControl) {
    this.sendMessage({
      type: 'camera-control-response',
      roomId: this.sessionId,
      action: 'flip-camera',
      allowed: false,
    });
    return;
  }

  await this.flipCamera();

  this.sendMessage({
    type: 'camera-control-response',
    roomId: this.sessionId,
    action: 'flip-camera',
    allowed: true,
  });
}

private handleCameraControlResponse(msg: any): void {
  if (this.mode !== 'viewer') return;
  if (msg.action !== 'flip-camera') return;

  if (msg.allowed) {
    this.infoText = 'Camera flipped by sender device.';
  } else {
    this.infoText = 'Sender did not allow camera flip.';
  }
}

async toggleFullscreen(target: 'local' | 'remote'): Promise<void> {
  const el =
    target === 'local'
      ? this.localVideoRef?.nativeElement
      : this.remoteVideoRef?.nativeElement;

  if (!el) return;

  const anyEl = el as HTMLVideoElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
  };

  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }

    if (el.requestFullscreen) {
      await el.requestFullscreen();
      return;
    }

    anyEl.webkitRequestFullscreen?.();
  } catch {
    this.infoText = 'Could not open fullscreen mode.';
  }
}
}
