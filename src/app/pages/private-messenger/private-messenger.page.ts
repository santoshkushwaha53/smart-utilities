import {
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  OnInit,
  ViewChild,
  signal,
} from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";

type ShareRole = "sender" | "receiver";
type WizardStep = 1 | 2 | 3;
type ModalMode =
  | "incoming-request"
  | "receiving"
  | "sender-waiting"
  | "sender-complete"
  | "receiver-complete"
  | null;

type CallMode = "audio" | "video";

type TransferMeta = {
  type: "meta";
  name: string;
  size: number;
  mime: string;
  sentAt: number;
  expiresAt: number;
  fromLabel: string;
  fromIp: string;
};

type TransferDone = {
  type: "done";
};

type ChannelControlMessage =
  | { type: "profile"; label: string; ip: string; avatar: string; meta: string }
  | { type: "typing"; active: boolean }
  | { type: "receiver-accepted"; fileName?: string }
  | { type: "receiver-declined"; fileName?: string }
  | { type: "receiver-finished"; fileName?: string }
  | { type: "sender-reset" }
  | { type: "call-request"; mode: CallMode }
  | { type: "call-accepted"; mode: CallMode }
  | { type: "call-declined"; mode: CallMode }
  | { type: "call-ended" }
  | { type: "call-state"; micEnabled: boolean; camEnabled: boolean };

type ChatTextMessage = {
  type: "chat";
  id: string;
  text: string;
  sentAt: number;
  fromLabel: string;
};

type ChannelEnvelope =
  | ChannelControlMessage
  | ChatTextMessage
  | TransferMeta
  | TransferDone;

type SignalEnvelope =
  | { type: "join"; roomId: string; role: ShareRole }
  | { type: "offer"; roomId: string; payload: string; from?: ShareRole }
  | { type: "answer"; roomId: string; payload: string; from?: ShareRole }
  | { type: "status"; message: string }
  | { type: "joined"; roomId: string; role: ShareRole; participants?: number; message?: string }
  | { type: "peer-joined"; roomId: string; role: ShareRole }
  | { type: "peer-left"; roomId: string; role?: ShareRole }
  | { type: "error"; message: string }
  | { type: "pong" };

type TransferHistoryItem = {
  direction: "sent" | "received";
  name: string;
  size: number;
  when: string;
  url?: string;
};

type ChatBubble = {
  id: string;
  kind: "text" | "file" | "system";
  direction: "me" | "peer" | "system";
  text?: string;
  createdAt: number;
  status?: string;
  fileName?: string;
  fileSize?: number;
  fileUrl?: string;
};

@Component({
  selector: "app-private-messenger",
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: "./private-messenger.page.html",
  styleUrl: "./private-messenger.page.scss",
})
export class PrivateMessengerPage implements OnInit, OnDestroy {
  @ViewChild("filePicker") filePicker?: ElementRef<HTMLInputElement>;
  @ViewChild("chatScroller") chatScroller?: ElementRef<HTMLDivElement>;
  @ViewChild("chatShellRef") chatShellRef?: ElementRef<HTMLElement>;
  @ViewChild("localMediaRef") localMediaRef?: ElementRef<HTMLVideoElement>;
  @ViewChild("remoteMediaRef") remoteMediaRef?: ElementRef<HTMLVideoElement>;

  protected readonly role = signal<ShareRole>("sender");
  protected readonly wizardStep = signal<WizardStep>(1);
  protected readonly logs = signal<string[]>([
    "Ready. Pick a name, choose an avatar, and link up for a live private browser chat.",
  ]);
  protected readonly avatarOptions = [
    { id: "spark", emoji: "✨", label: "Spark" },
    { id: "rocket", emoji: "🚀", label: "Rocket" },
    { id: "wave", emoji: "🌊", label: "Wave" },
    { id: "ghost", emoji: "👻", label: "Ghost" },
    { id: "flame", emoji: "🔥", label: "Flame" },
    { id: "planet", emoji: "🪐", label: "Planet" },
    { id: "ninja", emoji: "🥷", label: "Ninja" },
    { id: "fox", emoji: "🦊", label: "Fox" },
  ];
  protected readonly emojiOptions = ["😀", "😂", "😍", "🔥", "✨", "👍", "🙏", "🎉", "😎", "🤝", "💬", "❤️"];

  private readonly prodSignalUrl = "wss://smartutilitiesai-signal-server.onrender.com";

  roomId = this.createRoomId();
  signalingUrl = this.getDefaultSignalingUrl();
  pairLink = "";
  pairQrDataUrl = "";
  qrError = "";
  pairStarted = false;
  manualRoomCode = "";
  showProfileEditor = false;
  protected speechSupported = false;
  protected speechListening = false;
  private speechRecognition: any = null;
  private readonly messageRetentionMs = 10 * 60 * 1000;
  private pruneTimer: number | null = null;
  private leaveGuardArmed = false;
  private ignoreLeavePrompt = false;

  senderOfferText = "";
  receiverOfferText = "";
  senderAnswerText = "";
  receiverAnswerText = "";

  messageDraft = "";
  peerTyping = false;
  showEmojiPicker = false;
  callState: "idle" | "requesting" | "incoming" | "connecting" | "active" = "idle";
  activeCallMode: CallMode | null = null;
  incomingCallMode: CallMode | null = null;
  outgoingCallMode: CallMode | null = null;
  localMicEnabled = true;
  localCamEnabled = true;
  private typingSent = false;
  private typingTimer: number | null = null;

  selectedFile: File | null = null;
  fileName = "";
  fileSizeLabel = "";

  connectionState = "idle";
  iceState = "new";
  signalState = "disconnected";
  dataChannelState = "closed";

  transferStatus = "Start sender mode to generate a QR for the receiver.";
  peerSaveStatus = "Waiting for receiver action.";

  sendElapsedSec = 0;
  receiveElapsedSec = 0;
  sendEtaSec = 0;
  receiveEtaSec = 0;
  sendSpeedBps = 0;
  receiveSpeedBps = 0;
  transferPercent = 0;
  receivingPercent = 0;
  bytesSent = 0;
  bytesReceived = 0;

  remoteFileName = "";
  remoteFileSize = 0;
  remoteFileMime = "application/octet-stream";
  remoteDownloadUrl = "";
  remoteReady = false;
  receiverDownloadStatus = "Waiting for incoming file.";

  modalOpen = false;
  modalMode: ModalMode = null;
  validityNow = Date.now();
  requestExpiresAt = 0;

  localDeviceLabel = "";
  localAvatar = "✨";
  localDeviceMeta = "Getting your setup ready…";
  localDeviceIp = "Detecting…";
  peerDeviceLabel = "No one joined yet";
  peerAvatar = "🫥";
  peerDeviceMeta = "Waiting for another browser";
  peerDeviceIp = "Not connected yet";

  transferHistory: TransferHistoryItem[] = [];
  chatMessages: ChatBubble[] = [];

  callDurationSec = 0;
  private callTimer: number | null = null;

  private sendStartedAt = 0;
  private receiveStartedAt = 0;
  private sendTimer: number | null = null;
  private receiveTimer: number | null = null;
  private validityTimer: number | null = null;

  private pc: RTCPeerConnection | null = null;
  private dataChannel: RTCDataChannel | null = null;
  private ws: WebSocket | null = null;
  private localStream: MediaStream | null = null;
  private remoteStream: MediaStream = new MediaStream();

  private incomingChunks: Uint8Array[] = [];
  private expectedIncomingBytes = 0;
  protected sending = false;
  private destroyed = false;
  protected pendingOutgoingMeta: TransferMeta | null = null;
  protected pendingIncomingMeta: TransferMeta | null = null;
  private makingOffer = false;
  private receivingTimeoutId: number | null = null;
  private autoConnectTimer: number | null = null;
  private chatOpenWatchdogId: number | null = null;
  private chatOfferRetryCount = 0;
  private senderOfferLoopId: number | null = null;
  private lastChatOfferAt = 0;
  private notificationPermissionRequested = false;
  protected sourceContext: "default" | "car-connect" = "default";
  protected autoStartCallMode: CallMode | null = null;
  private autoCarCallStarted = false;
  private carCallConnectedNoticeSent = false;

  private readonly rtcConfig: RTCConfiguration = {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      { urls: "stun:stun2.l.google.com:19302" },
      { urls: "stun:stun3.l.google.com:19302" },
      { urls: "stun:stun4.l.google.com:19302" },
      { urls: "stun:stun.cloudflare.com:3478" },
      {
        urls: ["turn:openrelay.metered.ca:80", "turn:openrelay.metered.ca:443"],
        username: "openrelayproject",
        credential: "openrelayproject",
      },
    ],
    iceCandidatePoolSize: 10,
  };

  private readonly handleBeforeUnload = (event: BeforeUnloadEvent) => {
    if (this.ignoreLeavePrompt || !this.shouldPromptBeforeLeave()) return;
    event.preventDefault();
    event.returnValue = "";
  };

  private readonly handlePopState = () => {
    if (this.ignoreLeavePrompt || !this.shouldPromptBeforeLeave()) return;

    const leave = window.confirm(
      "Leave this chat page? Your current conversation will close."
    );

    if (leave) {
      this.ignoreLeavePrompt = true;
      window.removeEventListener("beforeunload", this.handleBeforeUnload);
      window.removeEventListener("popstate", this.handlePopState);
      window.history.back();
      return;
    }

    window.history.pushState({ privateMessengerGuard: true }, "", window.location.href);
  };

  constructor(private readonly zone: NgZone) {}

  async ngOnInit(): Promise<void> {
    this.restoreFromQuery();
    await this.initializeLocalProfile();
    this.setupLeaveGuard();
    this.initSpeechSupport();
    this.startMessagePruner();

    if (this.role() === "receiver" && this.roomId) {
      this.transferStatus = "Opening your chat…";
      await this.startReceiverFlow();
      return;
    }

    this.transferStatus = "Preparing your QR…";
    await this.startSenderFlow();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.stopSendMetrics();
    this.stopReceiveMetrics();
    this.stopValidityTicker();
    this.stopTypingNow();
    this.stopVoiceInput(true);
    this.stopMessagePruner();
    this.teardownLeaveGuard();
    this.stopActiveMedia(true);
    this.stopSenderOfferLoop();
    this.cleanupRealtime();
    if (this.receivingTimeoutId !== null) { window.clearTimeout(this.receivingTimeoutId); }
    if (this.autoConnectTimer !== null) { window.clearTimeout(this.autoConnectTimer); }
    this.stopSenderOfferLoop();
    this.clearChatOpenWatchdog();

    if (this.remoteDownloadUrl) {
      URL.revokeObjectURL(this.remoteDownloadUrl);
    }

    for (const item of this.transferHistory) {
      if (item.url) {
        URL.revokeObjectURL(item.url);
      }
    }

    for (const bubble of this.chatMessages) {
      if (bubble.fileUrl) {
        URL.revokeObjectURL(bubble.fileUrl);
      }
    }
  }

  protected async startSenderFlow(): Promise<void> {
    this.ignoreLeavePrompt = false;
    this.role.set("sender");
    this.localDeviceLabel = this.normalizeDisplayName(this.localDeviceLabel);
    this.pairStarted = true;
    this.showProfileEditor = false;
    this.wizardStep.set(1);
    this.transferStatus = this.isCarConnectMode()
      ? "Car contact room ready. Keep this page open and the visitor call will connect automatically."
      : "Room ready. Show the QR or share the room code.";
    void this.ensureNotificationsReady();
    await this.refreshPairLink();
    await this.connectSignaling("sender");
    this.startSenderOfferLoop(1200);
    this.addSystemMessage(
      `${this.localDeviceLabel} created a room and is ready to chat.`
    );
  }

  protected async startReceiverFlow(): Promise<void> {
    this.ignoreLeavePrompt = false;
    this.role.set("receiver");
    this.localDeviceLabel = this.normalizeDisplayName(this.localDeviceLabel);
    const manualCode = this.cleanRoomCode(this.manualRoomCode);
    if (manualCode) {
      this.roomId = manualCode;
      this.manualRoomCode = manualCode;
    }
    this.pairStarted = true;
    this.showProfileEditor = false;
    this.wizardStep.set(2);
    this.transferStatus = this.isCarConnectMode()
      ? "Joining the car contact room. We will connect your call automatically."
      : "Joining the room. Your chat will open automatically.";
    void this.ensureNotificationsReady();
    await this.connectSignaling("receiver");
    this.stopSenderOfferLoop();
    this.addSystemMessage(
      `${this.localDeviceLabel} joined the room and is waiting for the chat to open.`
    );
  }

  protected senderView(): boolean {
    return this.role() === "sender";
  }

  protected receiverView(): boolean {
    return this.role() === "receiver";
  }

  protected setRoleView(role: ShareRole): void {
    this.role.set(role);
    if (role === "sender") {
      this.manualRoomCode = "";
      if (!this.pairStarted) {
        this.roomId = this.createRoomId();
      }
      return;
    }

    this.roomId = this.cleanRoomCode(this.manualRoomCode) || this.roomId;
  }

  protected onManualRoomCodeChange(value: string): void {
    this.manualRoomCode = this.cleanRoomCode(value);
    if (this.manualRoomCode) {
      this.roomId = this.manualRoomCode;
    }
  }

  protected channelReady(): boolean {
    return this.dataChannelState === "open";
  }

  protected canDraft(): boolean {
    return this.pairStarted && (this.signalState === "connected" || this.dataChannelState === "opening" || this.channelReady());
  }

  protected canStartCall(): boolean {
    return this.channelReady() && this.callState === "idle";
  }

  protected isCarConnectMode(): boolean {
    return this.sourceContext === "car-connect";
  }

  protected showFileTools(): boolean {
    return !this.isCarConnectMode();
  }

  protected heroTitle(): string {
    return this.isCarConnectMode() ? "Car Connect Call" : "Private Messenger";
  }

  protected heroSubtitle(): string {
    return this.isCarConnectMode()
      ? "Scan the dashboard QR, reach the driver quickly, and move into a smooth private audio call."
      : "Pick your name, share the QR or room code, and start chatting instantly. The page stays simple so users only see what they need.";
  }

  protected showCallPanel(): boolean {
    return !!this.incomingCallMode || this.callState !== "idle" || this.hasLocalMedia() || this.hasRemoteMedia();
  }

  protected hasLocalVideo(): boolean {
    return !!this.localStream?.getVideoTracks().length;
  }

  protected hasRemoteVideo(): boolean {
    return !!this.remoteStream.getVideoTracks().length;
  }

  protected callStatusText(): string {
    if (this.callState === "incoming" && this.incomingCallMode) {
      return `${this.peerDeviceLabel} wants to start a ${this.incomingCallMode} call.`;
    }
    if (this.callState === "requesting" && this.outgoingCallMode) {
      return `Calling ${this.peerDeviceLabel} with ${this.outgoingCallMode}…`;
    }
    if (this.callState === "connecting" && this.activeCallMode) {
      return `Connecting ${this.activeCallMode} call…`;
    }
    if (this.callState === "active" && this.activeCallMode) {
      return `${this.activeCallMode[0].toUpperCase() + this.activeCallMode.slice(1)} call is live.`;
    }
    return "Start an audio or video call inside this secure chat.";
  }

  protected callDurationLabel(): string {
    const total = this.callDurationSec;
    const mm = Math.floor(total / 60).toString().padStart(2, "0");
    const ss = (total % 60).toString().padStart(2, "0");
    return `${mm}:${ss}`;
  }

  protected sessionPrimaryText(): string {
    if (this.channelReady()) {
      return `Locked in with ${this.peerDeviceLabel}. You're live now.`;
    }

    if (this.signalState === "connected" && this.senderView() && this.pairStarted) {
      return "Room is live. Waiting for the other browser to scan the QR and join.";
    }

    if (this.signalState === "connected" && this.receiverView()) {
      return "You're in. Waiting for the host to open the secure chat.";
    }

    return "Set your vibe and create or join a room to get started.";
  }

  protected connectionBadge(): string {
    if (this.dataChannelState === "open") return "Locked in";
    if (this.dataChannelState === "opening") return "Opening…";
    if (this.signalState === "connected") return "Linked";
    if (this.signalState === "connecting") return "Linking…";
    return "Waiting";
  }

  protected chatHeaderText(): string {
    if (this.channelReady()) return "Say hi and start chatting";
    if (!this.pairStarted) return "Create a room or join with a room code";
    return this.senderView()
      ? "Waiting for the other person to join"
      : "Opening your chat";
  }

  protected receiverWaitingText(): string {
    return this.roomId
      ? "Opening your chat. Keep this page open for a moment."
      : "Paste the room code to join the chat.";
  }

  protected toggleProfileEditor(): void {
    this.showProfileEditor = !this.showProfileEditor;
  }

  protected applyLiveProfile(): void {
    this.localDeviceLabel = this.normalizeDisplayName(this.localDeviceLabel);
    if (this.channelReady()) {
      this.sendProfile();
    }
  }

  protected closeChatAndReset(): void {
    const leave = window.confirm("Close this session and return to the start screen?");
    if (!leave) return;

    if (this.channelReady()) {
      this.sendDataMessage({ type: "sender-reset" });
    }

    this.resetToDefaultScreen();
  }

  protected toggleVoiceInput(): void {
    if (this.speechListening) {
      this.stopVoiceInput();
      return;
    }

    this.startVoiceInput();
  }

  protected scrollToChatShell(): void {
    const el = this.chatShellRef?.nativeElement;
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  protected requestPairLabel(): string {
    if (!this.pairLink) return "Invite is still cooking";
    return "Scan the QR or open the invite link on the other browser.";
  }

  protected peerInitial(): string {
    const base = (this.peerDeviceLabel || "P").trim();
    return base.charAt(0).toUpperCase() || "P";
  }

  private initSpeechSupport(): void {
    const api =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    this.speechSupported = !!api;
  }

  protected startVoiceInput(): void {
    if (!this.channelReady()) return;

    const SpeechApi =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechApi) {
      this.speechSupported = false;
      this.transferStatus = "Voice input is not supported on this browser.";
      return;
    }

    this.stopVoiceInput(true);

    const recognition = new SpeechApi();
    const baseDraft = this.messageDraft.trim();
    const prefix = baseDraft ? `${baseDraft} ` : "";
    let finalTranscript = "";

    recognition.lang = navigator.language || "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      this.zone.run(() => {
        this.speechListening = true;
        this.transferStatus = "Listening… speak your message.";
      });
    };

    recognition.onresult = (event: any) => {
      let spoken = "";
      for (let i = 0; i < event.results.length; i += 1) {
        const chunk = event.results[i]?.[0]?.transcript || "";
        spoken += chunk;
        if (event.results[i]?.isFinal) {
          finalTranscript += `${chunk} `;
        }
      }

      this.zone.run(() => {
        this.messageDraft = `${prefix}${spoken}`.trim();
        this.onComposerInput();
      });
    };

    recognition.onerror = () => {
      this.zone.run(() => {
        this.speechListening = false;
        this.transferStatus = "Microphone input could not be started.";
      });
    };

    recognition.onend = () => {
      this.zone.run(() => {
        this.speechListening = false;
        this.speechRecognition = null;
        const finalText = `${prefix}${finalTranscript}`.trim();
        if (finalText) {
          this.messageDraft = finalText;
          if (this.channelReady()) {
            this.sendMessage();
          }
          return;
        }

        if (!this.messageDraft.trim()) {
          this.transferStatus = "No speech detected. Tap the mic and try again.";
        }
      });
    };

    this.speechRecognition = recognition;

    try {
      recognition.start();
    } catch {
      this.speechListening = false;
      this.speechRecognition = null;
      this.transferStatus = "Microphone input could not be started. Please allow mic access and try again.";
    }
  }

  protected stopVoiceInput(force = false): void {
    const recognition = this.speechRecognition;
    if (!recognition) {
      this.speechListening = false;
      return;
    }

    try {
      if (force && typeof recognition.abort === "function") {
        recognition.abort();
      } else if (typeof recognition.stop === "function") {
        recognition.stop();
      }
    } catch {
      // ignore browser-specific speech shutdown issues
    }

    this.speechRecognition = null;
    this.speechListening = false;
  }

  private startMessagePruner(): void {
    this.stopMessagePruner();
    this.pruneExpiredMessages();
    this.pruneTimer = window.setInterval(() => {
      this.pruneExpiredMessages();
    }, 30000);
  }

  private stopMessagePruner(): void {
    if (this.pruneTimer !== null) {
      window.clearInterval(this.pruneTimer);
      this.pruneTimer = null;
    }
  }

  private pruneExpiredMessages(): void {
    const cutoff = Date.now() - this.messageRetentionMs;
    const expired = this.chatMessages.filter((msg) => msg.createdAt < cutoff);

    if (!expired.length) return;

    for (const msg of expired) {
      if (msg.fileUrl) {
        URL.revokeObjectURL(msg.fileUrl);
      }
    }

    this.chatMessages = this.chatMessages.filter((msg) => msg.createdAt >= cutoff);
  }

  private shouldPromptBeforeLeave(): boolean {
    return this.pairStarted || this.channelReady() || this.chatMessages.length > 0;
  }

  private setupLeaveGuard(): void {
    if (this.leaveGuardArmed) return;
    this.leaveGuardArmed = true;
    this.ignoreLeavePrompt = false;
    window.history.pushState({ privateMessengerGuard: true }, "", window.location.href);
    window.addEventListener("beforeunload", this.handleBeforeUnload);
    window.addEventListener("popstate", this.handlePopState);
  }

  private teardownLeaveGuard(): void {
    if (!this.leaveGuardArmed) return;
    this.leaveGuardArmed = false;
    window.removeEventListener("beforeunload", this.handleBeforeUnload);
    window.removeEventListener("popstate", this.handlePopState);
  }

  private handlePeerClosedChat(): void {
    this.stopActiveMedia(true);
    this.cleanupRealtime();
    this.stopSendMetrics();
    this.stopReceiveMetrics();
    this.stopValidityTicker();
    this.stopTypingNow();
    this.stopVoiceInput(true);
    this.clearChatOpenWatchdog();
    this.peerTyping = false;
    this.modalOpen = false;
    this.modalMode = null;
    this.pendingIncomingMeta = null;
    this.pendingOutgoingMeta = null;
    this.remoteReady = false;
    this.requestExpiresAt = 0;
    this.dataChannelState = "closed";
    this.signalState = "disconnected";
    this.connectionState = "closed";
    this.transferStatus = "The other person closed the chat. Scan a new QR to connect again.";
    this.showProfileEditor = false;
    this.messageDraft = "";
    this.showEmojiPicker = false;
    this.selectedFile = null;
    this.fileName = "";
    this.fileSizeLabel = "";
    this.chatMessages = [];
  }

  protected async refreshPairLink(): Promise<void> {
    const room = (this.roomId || "").trim() || this.createRoomId();
    this.roomId = room;

    const url = new URL(window.location.href);
    url.searchParams.set("room", room);
    url.searchParams.set("role", "receiver");
    url.searchParams.set("signal", this.signalingUrl.trim());

    this.pairLink = url.toString();
    this.pairQrDataUrl = "";
    this.qrError = "";

    try {
      const qrModule: any = await import("qrcode");
      const qrApi = qrModule?.toDataURL
        ? qrModule
        : qrModule?.default?.toDataURL
          ? qrModule.default
          : null;

      if (!qrApi?.toDataURL) {
        throw new Error("qrcode module did not expose toDataURL");
      }

      this.pairQrDataUrl = await qrApi.toDataURL(this.pairLink, {
        errorCorrectionLevel: "M",
        margin: 1,
        width: 320,
        color: {
          dark: "#0f172a",
          light: "#ffffff",
        },
      });
    } catch (error) {
      this.qrError = this.errorMessage(error);
      this.pairQrDataUrl = "";
      this.pushLog(`QR generation failed: ${this.qrError}`);
    }
  }

  protected async copyPairLink(): Promise<void> {
    if (!this.pairLink) return;
    await this.copy(this.pairLink);
  }

  protected async copyRoomCode(): Promise<void> {
    if (!this.roomId) return;
    await this.copy(this.roomId);
  }

  protected async sharePairLink(): Promise<void> {
    if (!this.pairLink) return;

    if (navigator.share) {
      try {
        await navigator.share({
          title: "Private Messenger",
          text: "Open this link on the other browser to join my private room.",
          url: this.pairLink,
        });
        this.pushLog("Shared pair link.");
        return;
      } catch {
        // ignore and fall back to copy
      }
    }

    await this.copyPairLink();
  }

  protected sharePairLinkOnWhatsApp(): void {
    if (!this.pairLink) return;
    const text = encodeURIComponent(
      `Open this link on the other browser to join my private room: ${this.pairLink}`
    );
    window.open(`https://wa.me/?text=${text}`, "_blank", "noopener,noreferrer");
  }

  protected trackByMessage(_index: number, message: ChatBubble): string {
    return message.id;
  }

  protected messageClock(timestamp: number): string {
    return new Date(timestamp).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  protected onComposerInput(): void {
    if (!this.channelReady()) return;
    this.emitTyping(true);
  }

  protected handleComposerKeydown(event: KeyboardEvent): void {
    if (event.key !== "Enter") return;
    if (event.shiftKey) return;
    event.preventDefault();
    this.sendMessage();
  }

  protected canSendMessage(): boolean {
    return this.channelReady() && !!this.messageDraft.trim();
  }

  protected canSendQueuedFile(): boolean {
    return !!this.selectedFile && this.channelReady() && this.pendingOutgoingMeta === null && !this.sending;
  }

  protected sendMessage(): void {
    const text = this.messageDraft.trim();
    if (!text || !this.channelReady()) return;

    const message: ChatTextMessage = {
      type: "chat",
      id: this.createMessageId(),
      text,
      sentAt: Date.now(),
      fromLabel: this.localDeviceLabel,
    };

    const sent = this.sendDataMessage(message);
    if (!sent) {
      this.transferStatus = "Message could not be sent. Reconnect the secure chat and try again.";
      return;
    }

    this.chatMessages = [
      ...this.chatMessages,
      {
        id: message.id,
        kind: "text",
        direction: "me",
        text: message.text,
        createdAt: message.sentAt,
        status: "sent",
      },
    ];

    this.messageDraft = "";
    this.showEmojiPicker = false;
    this.transferStatus = `Message sent to ${this.peerDeviceLabel}.`;
    this.pushLog(`Message sent to ${this.peerDeviceLabel}.`);
    this.stopTypingNow();
    this.scheduleScrollToBottom();
  }

  protected toggleEmojiPicker(): void {
    if (!this.channelReady()) return;
    this.showEmojiPicker = !this.showEmojiPicker;
  }

  protected appendEmoji(emoji: string): void {
    if (!this.channelReady()) return;
    this.messageDraft = `${this.messageDraft}${emoji}`;
    this.showEmojiPicker = false;
    this.emitTyping(true);
  }

  protected async startAudioCall(): Promise<void> {
    await this.requestCall("audio");
  }

  protected async startVideoCall(): Promise<void> {
    await this.requestCall("video");
  }

  protected async acceptIncomingCall(): Promise<void> {
    if (!this.incomingCallMode) return;
    const mode = this.incomingCallMode;
    try {
      // Ensure WS is open — the sender will send a renegotiation offer through it
      await this.reconnectSignalingIfNeeded();
      await this.prepareLocalMedia(mode);
      this.activeCallMode = mode;
      this.callState = "connecting";
      this.sendDataMessage({ type: "call-accepted", mode });
      this.addSystemMessage(`Accepted the ${mode} call.`);
      this.incomingCallMode = null;
    } catch (error) {
      this.pushLog(`Call media failed: ${this.errorMessage(error)}`);
      this.callState = "idle";
      this.incomingCallMode = null;
      this.activeCallMode = null;
    }
  }

  protected declineIncomingCall(): void {
    if (!this.incomingCallMode) return;
    const mode = this.incomingCallMode;
    this.sendDataMessage({ type: "call-declined", mode });
    this.addSystemMessage(`Declined the ${mode} call.`);
    this.incomingCallMode = null;
    this.callState = "idle";
  }

  protected toggleMic(): void {
    if (!this.localStream) return;
    const tracks = this.localStream.getAudioTracks();
    if (!tracks.length) return;
    this.localMicEnabled = !this.localMicEnabled;
    tracks.forEach((track) => (track.enabled = this.localMicEnabled));
    this.sendDataMessage({ type: "call-state", micEnabled: this.localMicEnabled, camEnabled: this.localCamEnabled });
  }

  protected toggleCamera(): void {
    if (!this.localStream) return;
    const tracks = this.localStream.getVideoTracks();
    if (!tracks.length) return;
    this.localCamEnabled = !this.localCamEnabled;
    tracks.forEach((track) => (track.enabled = this.localCamEnabled));
    this.sendDataMessage({ type: "call-state", micEnabled: this.localMicEnabled, camEnabled: this.localCamEnabled });
  }

  protected endCurrentCall(): void {
    if (this.callState === "idle" && !this.hasLocalMedia() && !this.hasRemoteMedia()) return;
    this.sendDataMessage({ type: "call-ended" });
    this.outgoingCallMode = null;
    this.stopActiveMedia(true);
    this.stopCallTimer();
    this.addSystemMessage("Call ended.");
  }

  private async requestCall(mode: CallMode): Promise<void> {
    if (!this.channelReady()) return;
    if (this.callState !== "idle") return;
    this.incomingCallMode = null;
    this.outgoingCallMode = mode;
    this.activeCallMode = mode;
    this.callState = "requesting";
    this.sendDataMessage({ type: "call-request", mode });
    this.addSystemMessage(`${mode[0].toUpperCase() + mode.slice(1)} call request sent to ${this.peerDeviceLabel}.`);
  }

  protected triggerFilePicker(): void {
    this.filePicker?.nativeElement.click();
  }

  protected clearSelectedFile(): void {
    this.selectedFile = null;
    this.fileName = "";
    this.fileSizeLabel = "";
    this.pendingOutgoingMeta = null;
    if (this.filePicker?.nativeElement) {
      this.filePicker.nativeElement.value = "";
    }
  }

  private scheduleSenderAutoConnect(reason = "The other browser is ready. Opening the secure chat…"): void {
    if (this.role() !== "sender" || !this.pairStarted) return;
    if (this.dataChannelState === "open" || this.makingOffer) return;

    this.transferStatus = reason;

    if (this.autoConnectTimer !== null) {
      window.clearTimeout(this.autoConnectTimer);
    }

    this.autoConnectTimer = window.setTimeout(() => {
      if (this.role() !== "sender") return;
      if (this.dataChannelState === "open" || this.makingOffer) return;
      void this.createOffer("chat");
      this.armChatOpenWatchdog();
      this.startSenderOfferLoop(2500);
    }, 150);
  }

  private clearChatOpenWatchdog(): void {
    if (this.chatOpenWatchdogId !== null) {
      window.clearTimeout(this.chatOpenWatchdogId);
      this.chatOpenWatchdogId = null;
    }
  }

  private armChatOpenWatchdog(): void {
    this.clearChatOpenWatchdog();

    if (this.role() !== "sender" || !this.pairStarted) return;
    if (this.dataChannelState === "open") {
      this.chatOfferRetryCount = 0;
      return;
    }

    this.chatOpenWatchdogId = window.setTimeout(() => {
      if (this.role() !== "sender" || !this.pairStarted || this.dataChannelState === "open") return;

      if (this.chatOfferRetryCount >= 3) {
        this.transferStatus = "Still trying to open the secure chat. Ask the other browser to stay open, then try scanning again if needed.";
        this.pushLog("Auto-open watchdog stopped after multiple retries.");
        return;
      }

      this.chatOfferRetryCount += 1;
      this.transferStatus = "Connection is taking longer than expected. Retrying secure chat…";
      this.pushLog(`Secure chat retry ${this.chatOfferRetryCount} started.`);
      this.resetPeerConnectionOnly();
      void this.createOffer("chat");
    }, 7000);
  }

  private resetPeerConnectionOnly(): void {
    if (this.dataChannel) {
      try { this.dataChannel.close(); } catch {}
      this.dataChannel = null;
    }

    if (this.pc) {
      try { this.pc.close(); } catch {}
      this.pc = null;
    }

    this.connectionState = "idle";
    this.iceState = "new";
    this.dataChannelState = "closed";
  }

  private stopSenderOfferLoop(): void {
    if (this.senderOfferLoopId !== null) {
      window.clearTimeout(this.senderOfferLoopId);
      this.senderOfferLoopId = null;
    }
  }

  private startSenderOfferLoop(delay = 2500): void {
    this.stopSenderOfferLoop();

    if (this.role() !== "sender" || !this.pairStarted || this.dataChannelState === "open") {
      return;
    }

    this.senderOfferLoopId = window.setTimeout(async () => {
      if (this.role() !== "sender" || !this.pairStarted || this.dataChannelState === "open") {
        this.stopSenderOfferLoop();
        return;
      }

      const staleOpening =
        this.dataChannelState === "opening" &&
        this.lastChatOfferAt > 0 &&
        Date.now() - this.lastChatOfferAt > 5000;

      if (!this.makingOffer && (this.dataChannelState !== "opening" || staleOpening)) {
        if (staleOpening) {
          this.pushLog("Offer looked stuck. Resetting and trying again.");
          this.resetPeerConnectionOnly();
        }

        await this.createOffer("chat");
      }

      if (this.dataChannelState !== "open") {
        this.startSenderOfferLoop(2500);
      }
    }, delay);
  }

  private handleSignalPresence(payload: Extract<SignalEnvelope, { type: "joined" | "peer-joined" | "peer-left" }>): void {
    if (payload.type === "joined") {
      if (payload.message) {
        this.pushLog(payload.message);
      }

      if (this.senderView()) {
        this.transferStatus = this.pairStarted
          ? "Room linked. Share the QR — secure chat opens when the other browser joins."
          : "Host connected.";

        if ((payload.participants || 0) > 1) {
          if (this.peerDeviceLabel === "No one joined yet") {
            this.peerDeviceLabel = "Guest browser";
            this.peerDeviceMeta = "Joined the room. Opening secure chat…";
          }
          this.scheduleSenderAutoConnect("Guest joined. Opening the secure chat…");
        }
      } else {
        this.transferStatus = (payload.participants || 0) > 1
          ? "You joined the room. Host detected — waiting for the secure chat to open."
          : "You joined the room. Waiting for the host to connect.";
      }
      return;
    }

    if (payload.type === "peer-joined") {
      if (payload.role === "receiver") {
        this.peerDeviceLabel = this.peerDeviceLabel === "No one joined yet" ? "Guest browser" : this.peerDeviceLabel;
        this.peerDeviceMeta = "Joined the room. Opening secure chat…";
        this.pushLog("Receiver joined the room.");
        void this.showIncomingAlert(
          "Someone opened your SmartUtilitiesAI QR",
          "A visitor joined your private contact room. Open the app to respond.",
          "suai-peer-joined"
        );
        this.scheduleSenderAutoConnect("Guest joined. Opening the secure chat…");
        return;
      }

      if (payload.role === "sender") {
        this.peerDeviceLabel = this.peerDeviceLabel === "No one joined yet" ? "Host browser" : this.peerDeviceLabel;
        this.peerDeviceMeta = "Host is in the room and will open the secure chat shortly.";
        this.transferStatus = "Host detected. Waiting for the secure chat to open.";
        this.pushLog("Sender joined the room.");
      }
      return;
    }

    if (payload.type === "peer-left") {
      if (this.autoConnectTimer !== null) {
        window.clearTimeout(this.autoConnectTimer);
        this.autoConnectTimer = null;
      }
      this.clearChatOpenWatchdog();
      this.stopSenderOfferLoop();
      this.chatOfferRetryCount = 0;

      this.pushLog("The other browser left the room.");
      this.transferStatus = this.senderView()
        ? "The other browser left. Share the QR again when they return."
        : "The host left the room. Wait for a fresh invite or reconnect.";

      if (this.dataChannelState !== "open") {
        this.peerDeviceLabel = "No one joined yet";
        this.peerAvatar = "🫥";
        this.peerDeviceMeta = "Waiting for another browser";
        this.peerDeviceIp = "Not connected yet";
      }
    }
  }

  protected onFilePicked(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0] ?? null;

    this.selectedFile = file;
    this.fileName = file?.name ?? "";
    this.fileSizeLabel = file ? this.formatBytes(file.size) : "";
    this.transferPercent = 0;
    this.bytesSent = 0;
    this.sendElapsedSec = 0;
    this.sendEtaSec = 0;
    this.sendSpeedBps = 0;
    this.pendingOutgoingMeta = null;

    if (file) {
      this.transferStatus =
        this.dataChannelState === "open"
          ? `${file.name} is queued and ready to send.`
          : `${file.name} is selected. Open the secure channel first.`;
      this.pushLog(`Selected file: ${file.name} (${this.formatBytes(file.size)})`);
    }
  }

  protected async connectSignaling(role: ShareRole): Promise<void> {
    this.role.set(role);

    const url = this.signalingUrl.trim();
    if (!url) {
      this.signalState = "error";
      this.pushLog("Missing signaling server URL.");
      return;
    }

    this.closeSocket();
    this.signalState = "connecting";

    try {
      this.ws = new WebSocket(url);

      this.ws.onopen = () => {
        this.zone.run(() => {
          this.signalState = "connected";
          this.wizardStep.set(Math.max(this.wizardStep(), 2) as WizardStep);
          this.pushLog(`Connected to signaling server as ${role}.`);
          this.sendSignal({
            type: "join",
            roomId: this.roomId.trim(),
            role,
          });

          if (role === "receiver") {
            this.transferStatus =
              "Guest linked up. Waiting for the host to open the secure chat.";
          } else {
            this.transferStatus = this.pairStarted
              ? "Room linked. Share the QR, then open the secure chat."
              : "Host connected.";
          }
        });
      };

      this.ws.onmessage = async (event) => {
        const text = typeof event.data === "string" ? event.data : "";
        if (!text) return;

        let payload: SignalEnvelope | null = null;
        try {
          payload = JSON.parse(text) as SignalEnvelope;
        } catch {
          this.zone.run(() => this.pushLog("Invalid signaling message received."));
          return;
        }

        if (!payload) return;

        await this.zone.run(async () => {
          if (!payload) return;

          if (payload.type === "error") {
            this.transferStatus = payload.message || "Signaling error.";
            this.pushLog(`Signaling error: ${payload.message || "Unknown error"}`);
            return;
          }

          if (payload.type === "joined" || payload.type === "peer-joined" || payload.type === "peer-left") {
            this.handleSignalPresence(payload);
            return;
          }

          if (payload.type === "status") {
            this.pushLog(payload.message);
            if (
              this.role() === "sender" &&
              this.pairStarted &&
              this.dataChannelState !== "open" &&
              this.dataChannelState !== "opening" &&
              !this.makingOffer
            ) {
              const msg = payload.message.toLowerCase();
              const receiverJoined =
                msg.includes("receiver") ||
                msg.includes("joined") ||
                msg.includes("ready") ||
                msg.includes("guest") ||
                msg.includes("full");
              if (receiverJoined) {
                this.scheduleSenderAutoConnect("Guest joined. Opening the secure chat…");
                this.startSenderOfferLoop(800);
              }
            }
            return;
          }

          if (payload.type === "offer") {
            this.receiverOfferText = payload.payload;
            this.pushLog("Offer received through signaling server.");

            if (this.incomingCallMode && this.callState === "incoming") {
              this.pushLog("Call offer is waiting for your approval.");
              return;
            }

            await this.createAnswerFromOffer(true);
            return;
          }

          if (payload.type === "answer") {
            this.senderAnswerText = payload.payload;
            this.pushLog("Answer received through signaling server.");
            await this.applyAnswer(true);
          }
        });
      };

      this.ws.onerror = () => {
        this.zone.run(() => {
          this.signalState = "error";
          this.transferStatus = "Could not connect to the signaling server.";
          this.pushLog("Could not connect to signaling server.");
        });
      };

      this.ws.onclose = () => {
        this.zone.run(() => {
          if (this.signalState !== "error") {
            this.signalState = "disconnected";
          }
          this.pushLog("Signaling socket closed.");
        });
      };
    } catch (error) {
      this.signalState = "error";
      this.transferStatus = "Failed to connect to signaling server.";
      this.pushLog(`Failed to connect: ${this.errorMessage(error)}`);
    }
  }

  private async reconnectSignalingIfNeeded(): Promise<void> {
    if (this.ws?.readyState === WebSocket.OPEN) return;

    const currentRole = this.role();
    this.pushLog("Signaling socket not open — reconnecting…");
    await this.connectSignaling(currentRole);

    // Wait briefly for the socket to open
    await new Promise<void>((resolve) => {
      const check = () => {
        if (this.ws?.readyState === WebSocket.OPEN) {
          resolve();
          return;
        }
        window.setTimeout(check, 100);
      };
      window.setTimeout(check, 100);
      window.setTimeout(resolve, 3000); // max 3s wait
    });
  }

  protected async createOffer(reason: "chat" | "call" = "chat"): Promise<void> {
    await this.reconnectSignalingIfNeeded();

    if (reason === "chat" && this.pc) {
      const staleState = ["closed", "failed", "disconnected"].includes(this.pc.connectionState);
      const unstableSignal = this.pc.signalingState !== "stable" && this.pc.signalingState !== "have-local-offer";
      if (staleState || unstableSignal) {
        this.resetPeerConnectionOnly();
      }
    }

    await this.ensurePeer("sender");
    if (!this.pc) return;

    try {
      if (!this.dataChannel) {
        this.dataChannel = this.pc.createDataChannel("smartutilities-messenger", {
          ordered: true,
        });
        this.bindDataChannel(this.dataChannel);
      }

      this.makingOffer = true;
      const offer = await this.pc.createOffer();
      if (reason === "chat") {
        this.lastChatOfferAt = Date.now();
      }
      this.dataChannelState = this.dataChannel?.readyState === "open" ? "open" : "opening";
      await this.pc.setLocalDescription(offer);
      await this.waitForIceGathering();

      this.senderOfferText = JSON.stringify(this.pc.localDescription);
      this.transferStatus =
        reason === "call"
          ? `Calling ${this.peerDeviceLabel}…`
          : `Opening secure chat with ${this.peerDeviceLabel}.`;
      this.pushLog(reason === "call" ? "Call offer created." : "Offer created.");

      if (this.ws?.readyState === WebSocket.OPEN) {
        this.sendSignal({
          type: "offer",
          roomId: this.roomId.trim(),
          payload: this.senderOfferText,
        });
        if (reason === "chat") {
          this.armChatOpenWatchdog();
          this.startSenderOfferLoop(2500);
        }
        this.pushLog("Offer sent to signaling server.");
      } else if (reason === "chat") {
        this.pushLog("Offer created, but signaling socket was not open. Will retry automatically.");
        this.startSenderOfferLoop(1200);
      }
    } catch (error) {
      this.transferStatus =
        reason === "call" ? "Failed to start the call." : "Failed to create secure channel.";
      this.pushLog(`Failed to create offer: ${this.errorMessage(error)}`);
    } finally {
      this.makingOffer = false;
    }
  }

  protected async createAnswerFromOffer(auto = false): Promise<void> {
    if (!this.receiverOfferText.trim()) {
      this.pushLog("Receiver has no offer yet.");
      return;
    }

    await this.ensurePeer("receiver");
    if (!this.pc) return;

    try {
      const remote = JSON.parse(this.receiverOfferText) as RTCSessionDescriptionInit;

      if (remote.type !== "offer") {
        throw new Error("Remote payload is not an offer.");
      }

      if (this.pc.signalingState === "have-local-offer") {
        await this.pc.setLocalDescription({ type: "rollback" } as RTCSessionDescriptionInit);
      }

      if (!this.sameDescription(this.pc.currentRemoteDescription, remote)) {
        await this.pc.setRemoteDescription(new RTCSessionDescription(remote));
      }

      const answer = await this.pc.createAnswer();
      this.dataChannelState = this.dataChannel?.readyState === "open" ? "open" : "opening";
      await this.pc.setLocalDescription(answer);
      await this.waitForIceGathering();

      this.receiverAnswerText = JSON.stringify(this.pc.localDescription);
      this.transferStatus =
        this.callState === "connecting" && this.activeCallMode
          ? `${this.activeCallMode[0].toUpperCase() + this.activeCallMode.slice(1)} call is connecting…`
          : "Receiver is ready. Opening the secure chat…";
      this.pushLog(auto ? "Answer created automatically." : "Answer created.");

      if (this.ws?.readyState === WebSocket.OPEN) {
        this.sendSignal({
          type: "answer",
          roomId: this.roomId.trim(),
          payload: this.receiverAnswerText,
        });
        this.pushLog("Answer sent to signaling server.");
      }
    } catch (error) {
      this.transferStatus = "Failed to create answer.";
      this.pushLog(`Failed to create answer: ${this.errorMessage(error)}`);
    }
  }

  protected async applyAnswer(auto = false): Promise<void> {
    if (!this.senderAnswerText.trim()) {
      this.pushLog("Sender has no answer yet.");
      return;
    }

    if (!this.pc) {
      this.pushLog("Create an offer first.");
      return;
    }

    try {
      const answer = JSON.parse(this.senderAnswerText) as RTCSessionDescriptionInit;

      if (answer.type !== "answer") {
        throw new Error("Remote payload is not an answer.");
      }

      if (
        this.pc.signalingState === "have-local-offer" ||
        !this.sameDescription(this.pc.currentRemoteDescription, answer)
      ) {
        await this.pc.setRemoteDescription(new RTCSessionDescription(answer));
      }

      this.dataChannelState = this.dataChannel?.readyState === "open" ? "open" : "opening";
      this.transferStatus =
        this.callState === "connecting" && this.activeCallMode
          ? `${this.activeCallMode[0].toUpperCase() + this.activeCallMode.slice(1)} call is connecting…`
          : "Secure chat answer applied. Opening the direct channel…";

      if (this.callState === "connecting" && this.activeCallMode) {
        this.outgoingCallMode = null;
      }

      if (this.callState !== "connecting") {
        this.armChatOpenWatchdog();
      }

      this.pushLog(auto ? "Answer applied automatically." : "Answer applied.");
    } catch (error) {
      this.transferStatus = "Failed to apply answer.";
      this.pushLog(`Failed to apply answer: ${this.errorMessage(error)}`);
    }
  }

  protected async sendFile(): Promise<void> {
    if (!this.selectedFile) {
      this.transferStatus = "Choose a file first.";
      return;
    }

    if (!this.dataChannel || this.dataChannel.readyState !== "open") {
      this.transferStatus = "Waiting for secure chat connection…";
      return;
    }

    if (this.pendingOutgoingMeta || this.sending) {
      return;
    }

    const meta: TransferMeta = {
      type: "meta",
      name: this.selectedFile.name,
      size: this.selectedFile.size,
      mime: this.selectedFile.type || "application/octet-stream",
      sentAt: Date.now(),
      expiresAt: Date.now() + 10 * 60 * 1000,
      fromLabel: this.localDeviceLabel,
      fromIp: this.localDeviceIp,
    };

    this.pendingOutgoingMeta = meta;
    this.requestExpiresAt = meta.expiresAt;
    this.startValidityTicker();
    this.modalMode = "sender-waiting";
    this.modalOpen = true;
    this.peerSaveStatus = "Waiting for receiver to accept the file.";
    this.transferStatus = `Waiting for ${this.peerDeviceLabel} to accept ${meta.name}…`;

    this.chatMessages = [
      ...this.chatMessages,
      {
        id: this.createMessageId(),
        kind: "file",
        direction: "me",
        text: "File offer sent. Waiting for acceptance.",
        createdAt: Date.now(),
        fileName: meta.name,
        fileSize: meta.size,
        status: "pending",
      },
    ];
    this.scheduleScrollToBottom();

    const sent = this.sendDataMessage(meta);
    if (!sent) {
      this.pendingOutgoingMeta = null;
      this.modalOpen = false;
      this.modalMode = null;
      this.requestExpiresAt = 0;
      this.stopValidityTicker();
      this.transferStatus = "Could not send the file request. Reconnect and try again.";
      return;
    }

    this.pushLog(`Transfer offer sent for ${meta.name}.`);
  }

  protected acceptIncomingTransfer(): void {
    if (!this.pendingIncomingMeta) return;

    if (this.isRequestExpired()) {
      this.transferStatus =
        "This file request expired. Ask the sender to send it again.";
      this.modalOpen = false;
      this.modalMode = null;
      this.pendingIncomingMeta = null;
      this.stopValidityTicker();
      return;
    }

    this.remoteFileName = this.pendingIncomingMeta.name;
    this.remoteFileSize = this.pendingIncomingMeta.size;
    this.remoteFileMime = this.pendingIncomingMeta.mime;
    this.expectedIncomingBytes = this.pendingIncomingMeta.size;
    this.incomingChunks = [];
    this.bytesReceived = 0;
    this.receivingPercent = 0;
    this.remoteReady = false;
    this.receiverDownloadStatus = "Receiving file…";
    this.modalMode = "receiving";
    this.modalOpen = true;
    this.transferStatus = `Receiving ${this.pendingIncomingMeta.name} from ${this.peerDeviceLabel}…`;
    this.startReceiveMetrics(this.pendingIncomingMeta.size);
    this.sendDataMessage({
      type: "receiver-accepted",
      fileName: this.pendingIncomingMeta.name,
    });
    this.pushLog(`Receiver accepted ${this.pendingIncomingMeta.name}.`);

    // Auto-clear stuck "receiving" modal if transfer never completes
    if (this.receivingTimeoutId !== null) window.clearTimeout(this.receivingTimeoutId);
    this.receivingTimeoutId = window.setTimeout(() => {
      if (this.modalMode === "receiving" && this.receivingPercent < 100) {
        this.modalOpen = false;
        this.modalMode = null;
        this.pendingIncomingMeta = null;
        this.stopReceiveMetrics();
        this.transferStatus = "File transfer timed out. The sender may have disconnected.";
        this.addSystemMessage("File transfer timed out. You can try again.");
        this.pushLog("Receiving timeout — modal auto-cleared.");
      }
    }, 120_000);
  }

  protected declineIncomingTransfer(): void {
    if (!this.pendingIncomingMeta) return;

    this.sendDataMessage({
      type: "receiver-declined",
      fileName: this.pendingIncomingMeta.name,
    });
    this.pushLog(`Receiver declined ${this.pendingIncomingMeta.name}.`);
    this.pendingIncomingMeta = null;
    this.modalOpen = false;
    this.modalMode = null;
    this.requestExpiresAt = 0;
    this.stopValidityTicker();
    this.transferStatus = "Incoming file was declined.";
  }

  protected finishReceiverTransfer(): void {
    this.modalOpen = false;
    this.modalMode = null;
    this.pendingIncomingMeta = null;
    this.requestExpiresAt = 0;
    this.stopValidityTicker();
    this.remoteReady = false;
    this.receiverDownloadStatus = "Waiting for incoming file.";
    this.transferStatus = this.dataChannelState === "open"
      ? `Connected to ${this.peerDeviceLabel}. Waiting for the next message or file…`
      : "Waiting for sender connection…";
  }

  protected chooseNextFile(): void {
    this.modalOpen = false;
    this.modalMode = null;
    this.pendingOutgoingMeta = null;
    this.requestExpiresAt = 0;
    this.stopValidityTicker();
    this.transferPercent = 0;
    this.bytesSent = 0;
    this.sendElapsedSec = 0;
    this.sendEtaSec = 0;
    this.sendSpeedBps = 0;
    this.peerSaveStatus = "Ready for the next file.";
    this.clearSelectedFile();
    this.transferStatus = "Choose the next file to continue.";
  }

  protected completeSenderSession(): void {
    this.sendDataMessage({ type: "sender-reset" });
    this.resetAll();
  }

  protected dismissModal(): void {
    this.modalOpen = false;
  }

  protected modalTitle(): string {
    switch (this.modalMode) {
      case "incoming-request":
        return "Incoming file";
      case "receiving":
        return this.receivingPercent >= 100 ? "File ready" : "Receiving file";
      case "sender-waiting":
        return this.sending ? "Sending file" : "Waiting for receiver";
      case "sender-complete":
        return "Transfer complete";
      case "receiver-complete":
        return "File received";
      default:
        return "Transfer";
    }
  }

  protected modalMessage(): string {
    if (this.modalMode === "incoming-request" && this.pendingIncomingMeta) {
      return `${this.pendingIncomingMeta.name} is being offered by ${this.peerDeviceLabel}. Do you want to receive it?`;
    }

    if (this.modalMode === "receiving") {
      if (this.receivingPercent >= 100) {
        return `${this.remoteFileName} is ready in the chat with a download button.`;
      }
      return `Receiving ${this.pendingIncomingMeta?.name || this.remoteFileName || "file"} from ${this.peerDeviceLabel}…`;
    }

    if (this.modalMode === "sender-waiting") {
      if (this.sending) {
        return `Sending ${this.fileName} to ${this.peerDeviceLabel}. Keep this page open until the file finishes.`;
      }
      return `${this.fileName || "File"} has been offered to the receiver. Waiting for them to tap Receive.`;
    }

    if (this.modalMode === "sender-complete") {
      return `${this.fileName || "The file"} is now ready on the receiver side.`;
    }

    if (this.modalMode === "receiver-complete") {
      return `${this.remoteFileName || "The file"} is available inside the conversation.`;
    }

    return "";
  }

  protected requestValidityLabel(): string {
    if (!this.requestExpiresAt) return "—";
    const leftMs = this.requestExpiresAt - this.validityNow;
    if (leftMs <= 0) return "Expired";
    return `Valid until ${this.formatClock(this.requestExpiresAt)} (${this.formatDuration(
      Math.ceil(leftMs / 1000)
    )} left)`;
  }

  protected humanBytes(bytes: number): string {
    return this.formatBytes(bytes);
  }

  protected sendEtaLabel(): string {
    if (this.transferPercent >= 100) return "Done";
    if (!this.sendSpeedBps || !isFinite(this.sendEtaSec)) return "Calculating…";
    return this.formatDuration(this.sendEtaSec);
  }

  protected receiveEtaLabel(): string {
    if (this.receivingPercent >= 100) return "Done";
    if (!this.receiveSpeedBps || !isFinite(this.receiveEtaSec)) return "Calculating…";
    return this.formatDuration(this.receiveEtaSec);
  }

  protected sendSpeedLabel(): string {
    return this.sendSpeedBps > 0 ? `${this.formatBytes(this.sendSpeedBps)}/s` : "—";
  }

  protected receiveSpeedLabel(): string {
    return this.receiveSpeedBps > 0 ? `${this.formatBytes(this.receiveSpeedBps)}/s` : "—";
  }

  protected sendElapsedLabel(): string {
    return this.sendElapsedSec > 0 ? this.formatDuration(this.sendElapsedSec) : "0 sec";
  }

  protected receiveElapsedLabel(): string {
    return this.receiveElapsedSec > 0 ? this.formatDuration(this.receiveElapsedSec) : "0 sec";
  }

  protected async copy(text: string): Promise<void> {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    this.pushLog("Copied to clipboard.");
  }

  protected resetAll(): void {
    this.runResetState(true);
  }

  private resetToDefaultScreen(): void {
    this.runResetState(false);
  }

  private runResetState(autoStartFreshRoom: boolean): void {
    this.stopActiveMedia(true);
    this.stopSenderOfferLoop();
    this.cleanupRealtime();
    this.stopSendMetrics();
    this.stopReceiveMetrics();
    this.stopValidityTicker();
    this.stopTypingNow();
    this.stopVoiceInput(true);
    this.stopCallTimer();

    this.senderOfferText = "";
    this.receiverOfferText = "";
    this.senderAnswerText = "";
    this.receiverAnswerText = "";
    this.connectionState = "idle";
    this.iceState = "new";
    this.signalState = "disconnected";
    this.dataChannelState = "closed";
    this.transferStatus = autoStartFreshRoom
      ? "Preparing a new room…"
      : "Choose a name and create or join a room.";
    this.peerSaveStatus = "Waiting for receiver action.";

    this.clearSelectedFile();
    this.transferPercent = 0;
    this.bytesSent = 0;
    this.sendElapsedSec = 0;
    this.sendEtaSec = 0;
    this.sendSpeedBps = 0;
    this.receivingPercent = 0;
    this.bytesReceived = 0;
    this.receiveElapsedSec = 0;
    this.receiveEtaSec = 0;
    this.receiveSpeedBps = 0;
    this.receiverDownloadStatus = "Waiting for incoming file.";

    this.pendingOutgoingMeta = null;
    this.pendingIncomingMeta = null;
    this.requestExpiresAt = 0;
    this.modalOpen = false;
    this.modalMode = null;
    this.pairStarted = false;
    this.role.set("sender");
    this.wizardStep.set(1);

    this.remoteFileName = "";
    this.remoteFileSize = 0;
    this.remoteFileMime = "application/octet-stream";
    this.remoteReady = false;
    this.expectedIncomingBytes = 0;
    this.incomingChunks = [];
    this.peerTyping = false;
    this.messageDraft = "";
    this.showEmojiPicker = false;
    this.showProfileEditor = false;
    this.autoCarCallStarted = false;
    this.carCallConnectedNoticeSent = false;
    this.callState = "idle";
    this.activeCallMode = null;
    this.incomingCallMode = null;
    this.outgoingCallMode = null;
    this.localMicEnabled = true;
    this.localCamEnabled = true;
    this.callDurationSec = 0;
    this.roomId = this.createRoomId();
    this.manualRoomCode = "";
    this.pairLink = "";
    this.pairQrDataUrl = "";
    this.qrError = "";

    if (this.remoteDownloadUrl) {
      URL.revokeObjectURL(this.remoteDownloadUrl);
      this.remoteDownloadUrl = "";
    }

    this.peerDeviceLabel = "No one joined yet";
    this.peerAvatar = "🫥";
    this.peerDeviceMeta = "Waiting for another browser";
    this.peerDeviceIp = "Not connected yet";
    this.chatMessages = [];

    if (autoStartFreshRoom) {
      this.addSystemMessage(
        "Private session reset. Starting a fresh room…"
      );
      this.pushLog("Session reset.");
      void this.startSenderFlow();
      return;
    }

    this.pushLog("Session closed. Returned to the start screen.");
  }

  private async initializeLocalProfile(): Promise<void> {
    this.localDeviceMeta = this.describeCurrentDevice();
    this.localDeviceIp = await this.detectLocalIp();
    this.localDeviceLabel = this.normalizeDisplayName(
      this.localDeviceLabel || this.createStarterName()
    );
    this.localAvatar = this.localAvatar || this.pickRandomAvatar();
  }

  private async ensurePeer(role: ShareRole): Promise<void> {
    if (this.pc) return;

    this.pc = new RTCPeerConnection(this.rtcConfig);

    this.pc.onconnectionstatechange = () => {
      this.zone.run(() => {
        this.connectionState = this.pc?.connectionState ?? "unknown";
        this.pushLog(`Peer connection: ${this.connectionState}`);
      });
    };

    this.pc.oniceconnectionstatechange = () => {
      this.zone.run(() => {
        this.iceState = this.pc?.iceConnectionState ?? "unknown";
      });
    };

    this.pc.ontrack = (event) => {
      this.zone.run(() => {
        event.streams.forEach((stream) => {
          stream.getTracks().forEach((track) => {
            if (!this.remoteStream.getTracks().find((item) => item.id === track.id)) {
              this.remoteStream.addTrack(track);
            }
            track.addEventListener("ended", () => {
              this.zone.run(() => {
                try { this.remoteStream.removeTrack(track); } catch {}
                this.syncMediaElements();
              });
            });
          });
        });
        if (this.activeCallMode) {
          this.callState = "active";
          this.startCallTimer();
          if (this.isCarConnectMode() && !this.carCallConnectedNoticeSent) {
            this.carCallConnectedNoticeSent = true;
            this.transferStatus = this.senderView()
              ? `Connected with ${this.peerDeviceLabel}. You can talk now.`
              : `Connected with ${this.peerDeviceLabel}. Your call is live now.`;
            this.addSystemMessage(this.transferStatus);
          }
        }
        this.syncMediaElements();
      });
    };

    if (role === "receiver") {
      this.pc.ondatachannel = (event) => {
        this.zone.run(() => {
          this.dataChannel = event.channel;
          this.bindDataChannel(event.channel);
        });
      };
    }
  }

  private bindDataChannel(channel: RTCDataChannel): void {
    this.dataChannel = channel;
    channel.binaryType = "arraybuffer";

    channel.onopen = () => {
      this.zone.run(() => {
        this.clearChatOpenWatchdog();
        this.stopSenderOfferLoop();
        this.chatOfferRetryCount = 0;
        this.dataChannelState = "open";
        this.wizardStep.set(3);
        this.transferStatus = `You're connected with ${this.peerDeviceLabel}. Start chatting.`;
        if (this.isCarConnectMode()) {
          this.transferStatus = this.receiverView()
            ? `Connected with ${this.peerDeviceLabel}. Starting your secure call…`
            : `${this.peerDeviceLabel} is connected. Preparing the car contact call…`;
        }
        this.sendProfile();
        this.addSystemMessage(`Chat is now connected with ${this.peerDeviceLabel}.`);
        this.pushLog("Secure direct channel is ready.");
        this.syncMediaElements();
        this.scheduleScrollToBottom();
        this.scrollToChatShell();
        this.showProfileEditor = true;
        if (this.isCarConnectMode()) {
          void this.handleAutoCarConnectReady();
        }
      });
    };

    channel.onclose = () => {
      this.zone.run(() => {
        this.clearChatOpenWatchdog();
        this.dataChannelState = "closed";
        if (this.role() === "sender" && this.pairStarted) {
          this.startSenderOfferLoop(1200);
        }
        this.stopSendMetrics();
        this.stopReceiveMetrics();
        this.stopValidityTicker();
        this.stopTypingNow();
        this.peerTyping = false;
        this.transferStatus = "Direct connection closed.";
        this.addSystemMessage("Secure direct chat was closed.");
        this.pushLog("Data channel closed.");
      });
    };

    channel.onerror = () => {
      this.zone.run(() => {
        this.dataChannelState = "error";
        this.transferStatus = "Data channel error.";
        if (this.role() === "sender" && this.pairStarted) {
          this.startSenderOfferLoop(1200);
        }
        this.pushLog("Data channel error.");
      });
    };

    channel.onmessage = async (event) => {
      const data = event.data;

      if (typeof data === "string") {
        let parsed: ChannelEnvelope | null = null;
        try {
          parsed = JSON.parse(data) as ChannelEnvelope;
        } catch {
          return;
        }

        if (!parsed) return;

        await this.zone.run(async () => {
          if (!parsed) return;

          switch (parsed.type) {
            case "profile":
              this.peerDeviceLabel = parsed.label || "Connected vibe";
              this.peerDeviceIp = parsed.ip || "Hidden by browser";
              this.peerAvatar = parsed.avatar || "🫥";
              this.peerDeviceMeta = parsed.meta || "Connected browser";
              this.pushLog(`Peer profile received: ${this.peerDeviceLabel}.`);
              this.addSystemMessage(`Connected with ${this.peerDeviceLabel}.`);
              return;

            case "typing":
              this.peerTyping = parsed.active;
              return;

            case "chat":
              this.peerTyping = false;
              this.transferStatus = `${this.peerDeviceLabel} sent a message.`;
              this.pushLog(`Message received from ${this.peerDeviceLabel}.`);
              this.chatMessages = [
                ...this.chatMessages,
                {
                  id: parsed.id,
                  kind: "text",
                  direction: "peer",
                  text: parsed.text,
                  createdAt: parsed.sentAt,
                  status: "received",
                },
              ];
              this.scheduleScrollToBottom();
              return;

            case "call-request":
              if (this.callState !== "idle") {
                this.sendDataMessage({ type: "call-declined", mode: parsed.mode });
                this.addSystemMessage(`Missed ${parsed.mode} call from ${this.peerDeviceLabel}.`);
                return;
              }
              this.incomingCallMode = parsed.mode;
              this.callState = "incoming";
              this.activeCallMode = parsed.mode;
              this.addSystemMessage(`${this.peerDeviceLabel} is asking for a ${parsed.mode} call.`);
              void this.showIncomingAlert(
                `Incoming ${parsed.mode} call`,
                `${this.peerDeviceLabel} is reaching you on SmartUtilitiesAI.`,
                `suai-call-${parsed.mode}`,
                true
              );
              if (this.isCarConnectMode()) {
                void this.autoAcceptIncomingCarCall();
              }
              return;

            case "call-accepted":
              this.callState = "connecting";
              this.activeCallMode = parsed.mode;
              await this.prepareLocalMedia(parsed.mode);
              await this.createOffer("call");
              return;

            case "call-declined":
              this.callState = "idle";
              this.activeCallMode = null;
              this.outgoingCallMode = null;
              this.addSystemMessage(`${this.peerDeviceLabel} declined the ${parsed.mode} call.`);
              return;

            case "call-ended":
              this.stopActiveMedia(true);
              this.stopCallTimer();
              this.addSystemMessage(`${this.peerDeviceLabel} ended the call.`);
              return;

            case "call-state":
              this.pushLog(`Peer media state updated. Mic ${parsed.micEnabled ? "on" : "off"}, camera ${parsed.camEnabled ? "on" : "off"}.`);
              return;

            case "receiver-accepted":
              this.peerSaveStatus = "Receiver accepted the file. Sending started.";
              this.transferStatus = `Sending ${this.fileName} to ${this.peerDeviceLabel}…`;
              void this.performFileTransfer();
              return;

            case "receiver-declined":
              this.pendingOutgoingMeta = null;
              this.modalOpen = false;
              this.modalMode = null;
              this.requestExpiresAt = 0;
              this.stopValidityTicker();
              this.peerSaveStatus = "Receiver declined the file.";
              this.transferStatus =
                "Receiver declined the transfer. Choose another file or send again.";
              this.addSystemMessage("The receiver declined the file request.");
              this.pushLog("Receiver declined the file.");
              return;

            case "receiver-finished":
              this.modalOpen = true;
              this.modalMode = "sender-complete";
              this.pendingOutgoingMeta = null;
              this.requestExpiresAt = 0;
              this.stopValidityTicker();
              this.peerSaveStatus = "Receiver finished receiving the file.";
              this.transferStatus = `${this.fileName || (parsed as any).fileName || "The file"} transfer complete.`;

              if (this.selectedFile) {
                this.pushHistory({
                  direction: "sent",
                  name: this.selectedFile.name,
                  size: this.selectedFile.size,
                });

                this.chatMessages = [
                  ...this.chatMessages,
                  {
                    id: this.createMessageId(),
                    kind: "file",
                    direction: "me",
                    createdAt: Date.now(),
                    fileName: this.selectedFile.name,
                    fileSize: this.selectedFile.size,
                    text: "File delivered to the receiver.",
                    status: "complete",
                  },
                ];
              }

              this.scheduleScrollToBottom();
              this.pushLog("Receiver confirmed the file receipt.");
              return;

            case "sender-reset":
              this.handlePeerClosedChat();
              return;

            case "meta":
              this.pendingIncomingMeta = parsed as TransferMeta;
              this.requestExpiresAt = (parsed as TransferMeta).expiresAt;
              this.validityNow = Date.now();
              this.startValidityTicker();
              this.remoteFileName = (parsed as TransferMeta).name;
              this.remoteFileSize = (parsed as TransferMeta).size;
              this.remoteFileMime = (parsed as TransferMeta).mime;
              this.modalMode = "incoming-request";
              this.modalOpen = true;
              this.transferStatus = `Incoming file request: ${(parsed as TransferMeta).name}.`;
              this.addSystemMessage(`${this.peerDeviceLabel} wants to send ${(parsed as TransferMeta).name}.`);
              this.pushLog(`Incoming file request received: ${(parsed as TransferMeta).name}.`);
              this.scheduleScrollToBottom();
              return;

            case "done": {
              if (this.receivingTimeoutId !== null) {
                window.clearTimeout(this.receivingTimeoutId);
                this.receivingTimeoutId = null;
              }

              const blob = new Blob(this.incomingChunks, {
                type: this.remoteFileMime || "application/octet-stream",
              });

              this.stopReceiveMetrics();
              this.receivingPercent = 100;
              this.receiveEtaSec = 0;
              this.remoteReady = true;

              if (this.remoteDownloadUrl) {
                URL.revokeObjectURL(this.remoteDownloadUrl);
              }

              this.remoteDownloadUrl = URL.createObjectURL(blob);
              this.receiverDownloadStatus = "Ready to download.";
              this.transferStatus = `${this.remoteFileName} received successfully.`;
              this.modalMode = "receiver-complete";
              this.modalOpen = true;

              this.pushHistory({
                direction: "received",
                name: this.remoteFileName,
                size: this.remoteFileSize,
                url: this.remoteDownloadUrl,
              });

              this.chatMessages = [
                ...this.chatMessages,
                {
                  id: this.createMessageId(),
                  kind: "file",
                  direction: "peer",
                  createdAt: Date.now(),
                  fileName: this.remoteFileName,
                  fileSize: this.remoteFileSize,
                  fileUrl: this.remoteDownloadUrl,
                  text: "File received. Tap download to save it.",
                  status: "ready",
                },
              ];

              this.scheduleScrollToBottom();
              this.sendDataMessage({
                type: "receiver-finished",
                fileName: this.remoteFileName,
              });
              this.pushLog(`Received ${this.remoteFileName}.`);
              return;
            }
          }
        });

        return;
      }

      let buffer: ArrayBuffer | null = null;

      if (data instanceof ArrayBuffer) {
        buffer = data;
      } else if (data instanceof Blob) {
        buffer = await data.arrayBuffer();
      }

      if (!buffer) return;

      this.zone.run(() => {
        const chunk = new Uint8Array(buffer as ArrayBuffer);
        this.incomingChunks.push(chunk);
        this.bytesReceived += chunk.byteLength;

        if (this.expectedIncomingBytes > 0) {
          this.receivingPercent = Math.min(
            100,
            Math.round((this.bytesReceived / this.expectedIncomingBytes) * 100)
          );

          if (this.receiveElapsedSec > 0) {
            this.receiveSpeedBps = this.bytesReceived / Math.max(this.receiveElapsedSec, 1);
            const remaining = Math.max(this.expectedIncomingBytes - this.bytesReceived, 0);
            this.receiveEtaSec =
              this.receiveSpeedBps > 0 ? remaining / this.receiveSpeedBps : 0;
          }
        }

        if (this.modalMode !== "receiving") {
          this.modalMode = "receiving";
          this.modalOpen = true;
        }
      });
    };
  }

  private async performFileTransfer(): Promise<void> {
    if (!this.selectedFile || !this.dataChannel || this.dataChannel.readyState !== "open") {
      return;
    }

    if (this.sending) return;

    this.sending = true;
    this.transferPercent = 0;
    this.bytesSent = 0;
    this.startSendMetrics(this.selectedFile.size);
    this.modalMode = "sender-waiting";
    this.modalOpen = true;

    try {
      const chunkSize = 64 * 1024;
      this.dataChannel.bufferedAmountLowThreshold = 512 * 1024;

      let offset = 0;
      while (offset < this.selectedFile.size && !this.destroyed) {
        const slice = this.selectedFile.slice(offset, offset + chunkSize);
        const buffer = await slice.arrayBuffer();

        await this.waitForChannelDrain();
        this.dataChannel.send(buffer);

        offset += buffer.byteLength;
        this.bytesSent = offset;
        this.transferPercent = Math.min(
          100,
          Math.round((offset / this.selectedFile.size) * 100)
        );

        if (this.sendElapsedSec > 0) {
          this.sendSpeedBps = this.bytesSent / Math.max(this.sendElapsedSec, 1);
          const remaining = Math.max(this.selectedFile.size - this.bytesSent, 0);
          this.sendEtaSec = this.sendSpeedBps > 0 ? remaining / this.sendSpeedBps : 0;
        }
      }

      const done: TransferDone = { type: "done" };
      this.dataChannel.send(JSON.stringify(done));
      this.transferPercent = 100;
      this.sendEtaSec = 0;
      this.stopSendMetrics();
      this.transferStatus = `${this.selectedFile.name} delivered to the receiver browser.`;
      this.peerSaveStatus = "Waiting for receiver to finish the file step.";
      this.pushLog("Binary transfer completed. Waiting for receiver confirmation.");
    } catch (error) {
      this.stopSendMetrics();
      this.pendingOutgoingMeta = null;
      this.modalOpen = false;
      this.modalMode = null;
      this.transferStatus = "Transfer failed.";
      this.pushLog(`Transfer failed: ${this.errorMessage(error)}`);
    } finally {
      this.sending = false;
    }
  }

  private sendProfile(): void {
    this.sendDataMessage({
      type: "profile",
      label: this.normalizeDisplayName(this.localDeviceLabel),
      ip: this.localDeviceIp,
      avatar: this.localAvatar || "✨",
      meta: this.localDeviceMeta,
    });
  }

  private emitTyping(active: boolean): void {
    if (!this.channelReady()) return;

    if (active) {
      if (!this.typingSent) {
        this.typingSent = true;
        this.sendDataMessage({ type: "typing", active: true });
      }

      if (this.typingTimer !== null) {
        window.clearTimeout(this.typingTimer);
      }

      this.typingTimer = window.setTimeout(() => {
        this.stopTypingNow();
      }, 1200);

      return;
    }

    this.stopTypingNow();
  }

  private stopTypingNow(): void {
    if (this.typingTimer !== null) {
      window.clearTimeout(this.typingTimer);
      this.typingTimer = null;
    }

    if (this.typingSent && this.channelReady()) {
      this.sendDataMessage({ type: "typing", active: false });
    }

    this.typingSent = false;
  }

  private sendDataMessage(message: ChannelEnvelope): boolean {
    if (!this.dataChannel || this.dataChannel.readyState !== "open") {
      this.pushLog("Channel message skipped because the secure chat is not open.");
      return false;
    }

    try {
      this.dataChannel.send(JSON.stringify(message));
      return true;
    } catch (error) {
      this.pushLog(`Channel message failed: ${this.errorMessage(error)}`);
      return false;
    }
  }

  private addSystemMessage(text: string): void {
    this.chatMessages = [
      ...this.chatMessages,
      {
        id: this.createMessageId(),
        kind: "system",
        direction: "system",
        text,
        createdAt: Date.now(),
      },
    ];
    this.scheduleScrollToBottom();
  }

  private scheduleScrollToBottom(): void {
    window.setTimeout(() => {
      const el = this.chatScroller?.nativeElement;
      if (!el) return;
      el.scrollTop = el.scrollHeight;
    }, 40);
  }

  private pushHistory(item: Omit<TransferHistoryItem, "when">): void {
    const exists = this.transferHistory.find(
      (entry) =>
        entry.direction === item.direction &&
        entry.name === item.name &&
        entry.size === item.size &&
        entry.url === item.url
    );

    if (exists) return;

    this.transferHistory = [
      {
        ...item,
        when: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      },
      ...this.transferHistory,
    ].slice(0, 8);
  }

  private startSendMetrics(totalBytes: number): void {
    this.stopSendMetrics();
    this.sendElapsedSec = 0;
    this.sendEtaSec = 0;
    this.sendSpeedBps = 0;
    this.sendStartedAt = Date.now();

    this.sendTimer = window.setInterval(() => {
      this.sendElapsedSec = Math.max(
        1,
        Math.round((Date.now() - this.sendStartedAt) / 1000)
      );

      if (this.bytesSent > 0) {
        this.sendSpeedBps = this.bytesSent / Math.max(this.sendElapsedSec, 1);
        const remaining = Math.max(totalBytes - this.bytesSent, 0);
        this.sendEtaSec = this.sendSpeedBps > 0 ? remaining / this.sendSpeedBps : 0;
      }
    }, 1000);
  }

  private stopSendMetrics(): void {
    if (this.sendTimer !== null) {
      window.clearInterval(this.sendTimer);
      this.sendTimer = null;
    }
  }

  private startReceiveMetrics(totalBytes: number): void {
    this.stopReceiveMetrics();
    this.receiveElapsedSec = 0;
    this.receiveEtaSec = 0;
    this.receiveSpeedBps = 0;
    this.receiveStartedAt = Date.now();

    this.receiveTimer = window.setInterval(() => {
      this.receiveElapsedSec = Math.max(
        1,
        Math.round((Date.now() - this.receiveStartedAt) / 1000)
      );

      if (this.bytesReceived > 0) {
        this.receiveSpeedBps = this.bytesReceived / Math.max(this.receiveElapsedSec, 1);
        const remaining = Math.max(totalBytes - this.bytesReceived, 0);
        this.receiveEtaSec = this.receiveSpeedBps > 0 ? remaining / this.receiveSpeedBps : 0;
      }
    }, 1000);
  }

  private stopReceiveMetrics(): void {
    if (this.receiveTimer !== null) {
      window.clearInterval(this.receiveTimer);
      this.receiveTimer = null;
    }
  }

  private startValidityTicker(): void {
    this.stopValidityTicker();
    this.validityNow = Date.now();

    this.validityTimer = window.setInterval(() => {
      this.validityNow = Date.now();

      if (this.requestExpiresAt && this.validityNow > this.requestExpiresAt) {
        this.stopValidityTicker();

        if (this.pendingIncomingMeta && this.modalMode === "incoming-request") {
          this.transferStatus =
            "The incoming file request expired. Ask the sender to send it again.";
          this.modalOpen = false;
          this.modalMode = null;
          this.pendingIncomingMeta = null;
        }

        if (this.pendingOutgoingMeta && !this.sending) {
          this.pendingOutgoingMeta = null;
          this.modalOpen = false;
          this.modalMode = null;
          this.transferStatus =
            "The file request expired before the receiver accepted it.";
          this.peerSaveStatus = "Receiver did not accept before expiry.";
        }
      }
    }, 1000);
  }

  private stopValidityTicker(): void {
    if (this.validityTimer !== null) {
      window.clearInterval(this.validityTimer);
      this.validityTimer = null;
    }
  }

  private startCallTimer(): void {
    this.stopCallTimer();
    this.callDurationSec = 0;
    this.callTimer = window.setInterval(() => {
      this.zone.run(() => {
        this.callDurationSec++;
      });
    }, 1000);
  }

  private stopCallTimer(): void {
    if (this.callTimer !== null) {
      window.clearInterval(this.callTimer);
      this.callTimer = null;
    }
    this.callDurationSec = 0;
  }

  private isRequestExpired(): boolean {
    return !!this.requestExpiresAt && Date.now() > this.requestExpiresAt;
  }

  private sendSignal(msg: SignalEnvelope): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private closeSocket(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  private async prepareLocalMedia(mode: CallMode): Promise<void> {
    await this.ensurePeer(this.role());
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: mode === "video",
    });

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => track.stop());
    }

    this.localStream = stream;
    this.localMicEnabled = true;
    this.localCamEnabled = mode === "video";

    if (this.pc) {
      const incomingKinds = new Set(stream.getTracks().map((track) => track.kind));

      for (const track of stream.getTracks()) {
        const sender = this.pc.getSenders().find((item) => item.track?.kind === track.kind);
        if (sender) {
          await sender.replaceTrack(track);
        } else {
          this.pc.addTrack(track, stream);
        }
      }

      for (const sender of this.pc.getSenders()) {
        const kind = sender.track?.kind;
        if ((kind === "audio" || kind === "video") && !incomingKinds.has(kind)) {
          try {
            await sender.replaceTrack(null);
          } catch {}
        }
      }
    }

    this.syncMediaElements();
  }

  private syncMediaElements(attempt = 0): void {
    const delay = attempt === 0 ? 150 : 300;
    window.setTimeout(() => {
      const localEl = this.localMediaRef?.nativeElement;
      const remoteEl = this.remoteMediaRef?.nativeElement;

      if ((!localEl || !remoteEl) && attempt < 12) {
        this.syncMediaElements(attempt + 1);
        return;
      }

      if (localEl && (localEl.srcObject !== this.localStream)) {
        localEl.srcObject = this.localStream;
        localEl.muted = true;
        void localEl.play().catch(() => undefined);
      }
      if (remoteEl && (remoteEl.srcObject !== this.remoteStream)) {
        remoteEl.srcObject = this.remoteStream;
        void remoteEl.play().catch(() => undefined);
      }
    }, delay);
  }

  private hasLocalMedia(): boolean {
    return !!this.localStream?.getTracks().length;
  }

  private hasRemoteMedia(): boolean {
    return this.remoteStream.getTracks().length > 0;
  }

  private stopActiveMedia(clearRemote: boolean): void {
    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => track.stop());
      this.localStream = null;
    }

    if (clearRemote) {
      this.remoteStream.getTracks().forEach((track) => {
        try { this.remoteStream.removeTrack(track); } catch {}
      });
    }

    if (this.pc) {
      this.pc.getSenders().forEach((sender) => {
        if (sender.track && (sender.track.kind === "audio" || sender.track.kind === "video")) {
          try { sender.replaceTrack(null); } catch {}
        }
      });
    }

    this.callState = "idle";
    this.activeCallMode = null;
    this.incomingCallMode = null;
    this.outgoingCallMode = null;
    this.localMicEnabled = true;
    this.localCamEnabled = true;
    this.stopCallTimer();
    this.syncMediaElements();
  }

  private cleanupRealtime(): void {
    this.clearChatOpenWatchdog();
    this.chatOfferRetryCount = 0;
    this.closeSocket();

    if (this.dataChannel) {
      this.dataChannel.close();
      this.dataChannel = null;
    }

    if (this.pc) {
      this.pc.close();
      this.pc = null;
    }
  }

  private async ensureNotificationsReady(): Promise<void> {
    if (typeof window === "undefined" || typeof Notification === "undefined") return;
    if (Notification.permission !== "default") return;
    if (this.notificationPermissionRequested) return;

    this.notificationPermissionRequested = true;

    try {
      await Notification.requestPermission();
    } catch {
      // Ignore browsers that reject background permission requests.
    }
  }

  private async showIncomingAlert(
    title: string,
    body: string,
    tag: string,
    requireInteraction = false
  ): Promise<void> {
    if (typeof window === "undefined" || typeof Notification === "undefined") return;
    if (Notification.permission !== "granted") return;
    if (document.visibilityState === "visible" && document.hasFocus()) return;

    const targetUrl = new URL(window.location.href);
    const payload = {
      title,
      body,
      tag,
      requireInteraction,
      icon: "/assets/favicon/android-chrome-192x192.png",
      badge: "/assets/favicon/favicon-32x32.png",
      data: { url: targetUrl.toString() },
    };

    try {
      const registration = await navigator.serviceWorker?.getRegistration();
      if (registration) {
        registration.active?.postMessage({
          type: "show-notification",
          payload,
        });
        return;
      }
    } catch {
      // Fall back to window notifications below.
    }

    try {
      new Notification(title, payload);
    } catch {
      // ignore unsupported fallback failures
    }
  }

  private restoreFromQuery(): void {
    const url = new URL(window.location.href);
    const room = url.searchParams.get("room");
    const signal = url.searchParams.get("signal");
    const role = url.searchParams.get("role");
    const source = url.searchParams.get("source");
    const autoCall = url.searchParams.get("autoCall");

    if (room) {
      this.roomId = this.cleanRoomCode(room);
      this.manualRoomCode = this.roomId;
    }
    if (signal) this.signalingUrl = signal;
    if (source === "car-connect") {
      this.sourceContext = "car-connect";
    }
    if (autoCall === "audio" || autoCall === "video") {
      this.autoStartCallMode = autoCall;
    }
    if (role === "receiver") {
      this.role.set("receiver");
      this.wizardStep.set(1);
    }
  }

  private pushLog(message: string): void {
    const now = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });

    this.logs.update((items) => [`${now} — ${message}`, ...items].slice(0, 30));
  }

  private getDefaultSignalingUrl(): string {
    return this.prodSignalUrl;
  }

  private cleanRoomCode(value: string): string {
    return String(value || "")
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, "")
      .slice(0, 12);
  }

  private createRoomId(): string {
    return Math.random().toString(36).slice(2, 8).toUpperCase();
  }

  private createMessageId(): string {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  private async handleAutoCarConnectReady(): Promise<void> {
    if (!this.isCarConnectMode() || !this.autoStartCallMode) return;
    if (!this.receiverView() || this.autoCarCallStarted) return;

    this.autoCarCallStarted = true;
    this.transferStatus = "Connected with the driver. Sending your intro and starting the call…";

    const introMessage: ChatTextMessage = {
      type: "chat",
      id: this.createMessageId(),
      text: "Hi, your car may be blocking me. Please connect.",
      sentAt: Date.now(),
      fromLabel: this.localDeviceLabel,
    };

    if (this.sendDataMessage(introMessage)) {
      this.chatMessages = [
        ...this.chatMessages,
        {
          id: introMessage.id,
          kind: "text",
          direction: "me",
          text: introMessage.text,
          createdAt: introMessage.sentAt,
          status: "sent",
        },
      ];
      this.scheduleScrollToBottom();
    }

    await this.requestCall(this.autoStartCallMode);
  }

  private async autoAcceptIncomingCarCall(): Promise<void> {
    if (!this.isCarConnectMode()) return;
    if (!this.incomingCallMode) return;

    this.transferStatus = `${this.peerDeviceLabel} is connecting. Preparing your car contact call…`;
    try {
      await this.acceptIncomingCall();
    } catch {
      // Keep normal incoming state if auto-accept cannot complete.
    }
  }

  protected selectAvatar(emoji: string): void {
    this.localAvatar = emoji;
    if (this.channelReady()) {
      this.sendProfile();
    }
  }

  protected randomizeProfile(): void {
    this.localDeviceLabel = this.createStarterName();
    this.localAvatar = this.pickRandomAvatar();
  }

  private normalizeDisplayName(name: string): string {
    const clean = (name || "").replace(/\s+/g, " ").trim().slice(0, 28);
    return clean || this.createStarterName();
  }

  private createStarterName(): string {
    const starts = ["Nova", "Pixel", "Cosmic", "Neon", "Echo", "Luna", "Turbo", "Vibe"];
    const ends = ["Fox", "Wave", "Star", "Drift", "Pulse", "Spark", "Cloud", "Link"];
    const first = starts[Math.floor(Math.random() * starts.length)];
    const second = ends[Math.floor(Math.random() * ends.length)];
    return `${first} ${second}`;
  }

  private pickRandomAvatar(): string {
    const choice =
      this.avatarOptions[Math.floor(Math.random() * this.avatarOptions.length)];
    return choice?.emoji || "✨";
  }

  private formatBytes(bytes: number): string {
    if (!bytes) return "0 B";

    const units = ["B", "KB", "MB", "GB", "TB"];
    let size = bytes;
    let unit = 0;

    while (size >= 1024 && unit < units.length - 1) {
      size /= 1024;
      unit++;
    }

    return `${size.toFixed(size >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`;
  }

  private formatDuration(totalSeconds: number): string {
    if (!isFinite(totalSeconds) || totalSeconds <= 0) return "0 sec";

    const seconds = Math.ceil(totalSeconds);
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;

    if (mins <= 0) return `${secs} sec`;
    return `${mins}m ${secs}s`;
  }

  private formatClock(timestamp: number): string {
    return new Date(timestamp).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : "Unknown error";
  }

  private sameDescription(
    current: RTCSessionDescription | null,
    next: RTCSessionDescriptionInit | null
  ): boolean {
    if (!current || !next) return false;
    return current.type === next.type && current.sdp === (next.sdp ?? null);
  }

  private async waitForIceGathering(): Promise<void> {
    const pc = this.pc;
    if (!pc) return;
    if (pc.iceGatheringState === "complete") return;

    await new Promise<void>((resolve) => {
      const checkState = () => {
        if (pc.iceGatheringState === "complete") {
          pc.removeEventListener("icegatheringstatechange", checkState);
          resolve();
        }
      };

      pc.addEventListener("icegatheringstatechange", checkState);

      setTimeout(() => {
        pc.removeEventListener("icegatheringstatechange", checkState);
        resolve();
      }, 8000);
    });
  }

  private async waitForChannelDrain(): Promise<void> {
    const channel = this.dataChannel;
    if (!channel) return;

    if (channel.bufferedAmount < 4 * 1024 * 1024) return;

    await new Promise<void>((resolve) => {
      const done = () => {
        channel.removeEventListener("bufferedamountlow", done);
        resolve();
      };
      channel.addEventListener("bufferedamountlow", done);
    });
  }

  private describeCurrentDevice(): string {
    const ua = navigator.userAgent;
    const isMobile = /Android|iPhone|iPad|iPod/i.test(ua);

    let browser = "Browser";
    if (/Edg\//.test(ua)) browser = "Edge";
    else if (/Chrome\//.test(ua)) browser = "Chrome";
    else if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) browser = "Safari";
    else if (/Firefox\//.test(ua)) browser = "Firefox";

    let os = "Unknown OS";
    if (/Windows/i.test(ua)) os = "Windows";
    else if (/Mac OS X/i.test(ua)) os = "macOS";
    else if (/Android/i.test(ua)) os = "Android";
    else if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
    else if (/Linux/i.test(ua)) os = "Linux";

    return `${isMobile ? "Mobile" : "Desktop"} • ${browser} on ${os}`;
  }

  private async detectLocalIp(): Promise<string> {
    try {
      return await new Promise<string>((resolve) => {
        let settled = false;
        const finish = (value: string) => {
          if (settled) return;
          settled = true;
          probe.onicecandidate = null;
          probe.close();
          resolve(value);
        };

        const probe = new RTCPeerConnection({ iceServers: [] });
        probe.createDataChannel("probe");
        probe.onicecandidate = (event) => {
          const candidate = event.candidate?.candidate || "";
          const match = candidate.match(/([0-9]{1,3}(?:\.[0-9]{1,3}){3})/);
          if (match?.[1]) {
            finish(match[1]);
          }
        };

        probe
          .createOffer()
          .then((offer) => probe.setLocalDescription(offer))
          .catch(() => finish("Hidden by browser"));

        window.setTimeout(() => finish("Hidden by browser"), 1500);
      });
    } catch {
      return "Hidden by browser";
    }
  }
  protected async joinWithManualCode(): Promise<void> {
  const code = this.cleanRoomCode(this.manualRoomCode || this.roomId);
  if (!code) {
    this.transferStatus = "Enter a room code to join the chat.";
    return;
  }

  this.manualRoomCode = code;
  this.roomId = code;
  this.role.set("receiver");
  await this.startReceiverFlow();
}
}
