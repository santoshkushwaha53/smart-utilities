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
import { io, Socket } from 'socket.io-client';

type LiveCameraMode = 'camera' | 'viewer';
type PeerRole = 'camera' | 'viewer';
type SignalType = 'offer' | 'answer' | 'ice';

interface PeerPayload {
  sessionId: string;
  role: PeerRole;
}

interface SignalPayload {
  sessionId: string;
  from: PeerRole;
  type: SignalType;
  description?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

@Component({
  selector: 'app-live-camera-monitor',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './live-camera-monitor.page.html',
  styleUrl: './live-camera-monitor.page.scss',
})
export class LiveCameraMonitorPage
  implements OnInit, AfterViewInit, OnDestroy
{
  @ViewChild('localVideo') localVideoRef?: ElementRef<HTMLVideoElement>;
  @ViewChild('remoteVideo') remoteVideoRef?: ElementRef<HTMLVideoElement>;

  readonly signalServerUrl = 'https://smartutilitiesai-signal-server.onrender.com/';

  mode: LiveCameraMode = 'camera';

  signalConnected = false;
  signalText = 'Connecting to signaling server...';

  connectionText = 'Start your camera to create a live session.';
  errorText = '';
  infoText = '';

  sessionId = '';
  sessionInput = '';
  watchUrl = '';

  cameraStarted = false;
  viewerJoined = false;
  live = false;
  hasRemoteStream = false;

  facingMode: 'environment' | 'user' = 'environment';
  mirrorPreview = false;

  wakeLockWanted = false;
  readonly supportsWakeLock =
    typeof navigator !== 'undefined' && 'wakeLock' in navigator;

  private socket?: Socket;
  private pc?: RTCPeerConnection;
  private localStream?: MediaStream;
  private remoteStream?: MediaStream;
  private pendingRemoteCandidates: RTCIceCandidateInit[] = [];
  private wakeLockSentinel: any = null;
  private joinedRole: PeerRole | null = null;
  private shouldAutoJoinFromQuery = false;
  private makingOffer = false;

  private readonly onVisibilityChange = async () => {
    if (typeof document === 'undefined') return;
    if (document.visibilityState === 'visible' && this.wakeLockWanted) {
      await this.requestWakeLock();
    }
  };

  private readonly onBeforeUnload = () => {
    this.leaveRoom(false);
    this.closePeerConnection();
    this.stopLocalMedia();
    this.clearRemoteStream();
  };

  ngOnInit(): void {
    this.bootstrapFromUrl();
    this.connectSocket();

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

    this.leaveRoom(false);
    this.releaseWakeLock();
    this.closePeerConnection();
    this.stopLocalMedia();
    this.clearRemoteStream();

    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = undefined;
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
    return this.mode === 'camera'
      ? 'Use this device as camera'
      : 'Watch a live camera';
  }

  switchMode(mode: LiveCameraMode): void {
    if (this.mode === mode) return;

    this.resetPageState();
    this.mode = mode;
    this.errorText = '';
    this.infoText = '';

    if (mode === 'camera') {
      this.connectionText = 'Start your camera to create a live session.';
    } else {
      this.connectionText = 'Enter a session code or open a watch link.';
    }
  }

  async startCamera(): Promise<void> {
    this.errorText = '';
    this.infoText = '';

    if (!this.signalConnected) {
      this.errorText =
        'Signaling server is not connected yet. Wait a moment and try again.';
      return;
    }

    try {
      this.resetPageState(false);
      this.mode = 'camera';

      this.sessionId = this.generateSessionId();
      this.sessionInput = this.sessionId;
      this.watchUrl = this.createWatchUrl(this.sessionId);
      this.joinedRole = 'camera';

      await this.startOrReplaceLocalCamera(false);
      await this.preparePeerConnection();

      this.socket?.emit('join-room', {
        sessionId: this.sessionId,
        role: 'camera',
      } satisfies PeerPayload);

      this.cameraStarted = true;
      this.connectionText =
        'Camera is ready. Open the watch link on another device.';
      this.infoText =
        'Keep this page open on the camera device for a stable stream.';
    } catch (error) {
      this.errorText = this.toErrorMessage(error);
      this.joinedRole = null;
      this.cameraStarted = false;
      this.sessionId = '';
      this.watchUrl = '';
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
      this.resetPageState(false);
      this.mode = 'viewer';
      this.sessionId = nextSession;
      this.sessionInput = nextSession;
      this.joinedRole = 'viewer';
      this.viewerJoined = true;
      this.shouldAutoJoinFromQuery = false;

      await this.preparePeerConnection();

      this.socket?.emit('join-room', {
        sessionId: this.sessionId,
        role: 'viewer',
      } satisfies PeerPayload);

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
      this.facingMode = this.facingMode === 'environment' ? 'user' : 'environment';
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
      share?: (data: { title?: string; text?: string; url?: string }) => Promise<void>;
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
        // ignore and fall back
      }
    }

    await this.copyWatchLink();
  }

  disconnectViewer(): void {
    this.leaveRoom(true);
    this.closePeerConnection();
    this.clearRemoteStream();
    this.viewerJoined = false;
    this.live = false;
    this.hasRemoteStream = false;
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
    this.connectionText = 'Camera session ended.';
    this.infoText = '';
  }

  resetEverything(): void {
    this.resetPageState();
    this.mode = 'camera';
    this.connectionText = 'Start your camera to create a live session.';
    this.infoText = '';
    this.errorText = '';
  }

  private bootstrapFromUrl(): void {
    if (typeof window === 'undefined') return;

    const params = new URLSearchParams(window.location.search);
    const sessionFromUrl = this.sanitizeSessionId(params.get('session') || '');
    const modeFromUrl = params.get('mode');

    if (modeFromUrl === 'viewer' || sessionFromUrl) {
      this.mode = 'viewer';
      this.sessionInput = sessionFromUrl;
      this.connectionText = sessionFromUrl
        ? 'Session detected from link. Connecting as viewer...'
        : 'Enter a session code or open a watch link.';
      this.shouldAutoJoinFromQuery = !!sessionFromUrl;
    }
  }

  private connectSocket(): void {
    if (this.socket) return;

    this.socket = io(this.signalServerUrl, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      timeout: 15000,
    });

    this.socket.on('connect', () => {
      this.signalConnected = true;
      this.signalText = 'Signaling connected';

      if (this.sessionId && this.joinedRole) {
        this.socket?.emit('join-room', {
          sessionId: this.sessionId,
          role: this.joinedRole,
        } satisfies PeerPayload);
      } else if (
        this.shouldAutoJoinFromQuery &&
        this.mode === 'viewer' &&
        this.sessionInput &&
        !this.viewerJoined
      ) {
        void this.joinAsViewer();
      }
    });

    this.socket.on('disconnect', () => {
      this.signalConnected = false;
      this.signalText = 'Signaling disconnected. Reconnecting...';
      this.live = false;
      if (!this.errorText) {
        this.connectionText = 'Signaling disconnected. Trying to reconnect...';
      }
    });

    this.socket.on('connect_error', (error: Error) => {
      this.signalConnected = false;
      this.signalText = `Signal error: ${error.message || 'Unknown error'}`;
    });

    this.socket.on('peer-joined', (payload: PeerPayload) => {
      if (payload.sessionId !== this.sessionId) return;

      if (this.mode === 'camera' && payload.role === 'viewer' && this.cameraStarted) {
        this.connectionText = 'Viewer connected. Starting secure stream...';
        void this.makeOffer();
      }

      if (this.mode === 'viewer' && payload.role === 'camera') {
        this.connectionText = 'Camera is online. Waiting for video...';
      }
    });

    this.socket.on('peer-left', (payload: PeerPayload) => {
      if (payload.sessionId !== this.sessionId) return;

      if (payload.role === 'viewer' && this.mode === 'camera') {
        this.live = false;
        this.connectionText = 'Viewer disconnected. Waiting for the next viewer...';
        this.closePeerConnection();
        void this.preparePeerConnection();
      }

      if (payload.role === 'camera' && this.mode === 'viewer') {
        this.live = false;
        this.viewerJoined = false;
        this.connectionText = 'Camera disconnected.';
        this.closePeerConnection();
        this.clearRemoteStream();
      }
    });

    this.socket.on('session-ended', (payload: { sessionId: string }) => {
      if (payload.sessionId !== this.sessionId) return;

      this.live = false;
      this.viewerJoined = false;
      this.connectionText = 'Camera session ended.';
      this.closePeerConnection();
      this.clearRemoteStream();
    });

    this.socket.on('signal', (payload: SignalPayload) => {
      if (payload.sessionId !== this.sessionId) return;
      void this.handleSignal(payload);
    });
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

    this.pc.onicecandidate = (event: RTCPeerConnectionIceEvent) => {
      if (!event.candidate || !this.sessionId || !this.joinedRole) return;

      this.socket?.emit('signal', {
        sessionId: this.sessionId,
        from: this.joinedRole,
        type: 'ice',
        candidate: event.candidate.toJSON(),
      } satisfies SignalPayload);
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
      this.attachRemoteStream();
    };

    if (this.mode === 'camera' && this.localStream) {
      for (const track of this.localStream.getTracks()) {
        this.pc.addTrack(track, this.localStream);
      }
    }
  }

  private async makeOffer(): Promise<void> {
    if (this.makingOffer) return;
    if (!this.pc) {
      await this.preparePeerConnection();
    }
    if (!this.pc) return;

    try {
      this.makingOffer = true;

      const offer = await this.pc.createOffer({
        offerToReceiveAudio: false,
        offerToReceiveVideo: false,
      });

      await this.pc.setLocalDescription(offer);

      this.socket?.emit('signal', {
        sessionId: this.sessionId,
        from: 'camera',
        type: 'offer',
        description: offer,
      } satisfies SignalPayload);
    } catch (error) {
      this.errorText = this.toErrorMessage(error);
    } finally {
      this.makingOffer = false;
    }
  }

  private async handleSignal(payload: SignalPayload): Promise<void> {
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

        this.socket?.emit('signal', {
          sessionId: this.sessionId,
          from: 'viewer',
          type: 'answer',
          description: answer,
        } satisfies SignalPayload);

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

      if (payload.type === 'ice' && payload.candidate) {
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
    if (!this.pc || !this.pc.remoteDescription || !this.pendingRemoteCandidates.length) {
      return;
    }

    const queued = [...this.pendingRemoteCandidates];
    this.pendingRemoteCandidates = [];

    for (const candidate of queued) {
      await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
    }
  }

  private async startOrReplaceLocalCamera(replaceOnly: boolean): Promise<void> {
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
      const sender = this.pc.getSenders().find((item) => item.track?.kind === 'video');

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
    if (this.remoteStream) {
      void video.play().catch(() => {});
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
    if (this.socket && this.sessionId && this.joinedRole) {
      this.socket.emit('leave-room', {
        sessionId: this.sessionId,
        role: this.joinedRole,
      } satisfies PeerPayload);
    }

    this.joinedRole = null;

    if (clearSession) {
      this.sessionId = '';
      this.watchUrl = '';
      this.sessionInput = '';
    }
  }

  private resetPageState(clearSession = true): void {
    this.leaveRoom(clearSession);
    this.closePeerConnection();
    this.stopLocalMedia();
    this.clearRemoteStream();
    this.releaseWakeLock();

    this.cameraStarted = false;
    this.viewerJoined = false;
    this.live = false;
    this.hasRemoteStream = false;

    if (clearSession) {
      this.sessionId = '';
      this.watchUrl = '';
      this.sessionInput = '';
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
      return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }

    return Math.random().toString(36).slice(2, 14);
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

  private toErrorMessage(error: unknown): string {
    if (error instanceof Error && error.message) {
      return error.message;
    }
    return 'Something went wrong. Please try again.';
  }
}