import {
  Component,
  ElementRef,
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
  | { type: "sender-reset" };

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
  | { type: "offer"; roomId: string; payload: string }
  | { type: "answer"; roomId: string; payload: string }
  | { type: "connect-accepted"; roomId: string; label?: string; avatar?: string; meta?: string }
  | { type: "connect-rejected"; roomId: string; label?: string }
  | { type: "status"; message: string };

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

  private readonly localSignalUrl = "ws://localhost:8787";
  private readonly prodSignalUrl =
    "wss://smartutilitiesai-signal-server.onrender.com";

  roomId = this.createRoomId();
  signalingUrl = this.getDefaultSignalingUrl();
  pairLink = "";
  pairQrDataUrl = "";
  qrError = "";
  pairStarted = false;

  senderOfferText = "";
  receiverOfferText = "";
  senderAnswerText = "";
  receiverAnswerText = "";

  messageDraft = "";
  peerTyping = false;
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
  inviteHostLabel = "";
  inviteHostAvatar = "🫥";
  inviteHostMeta = "Room host";
  pendingJoinApproval = false;
  profileEditorOpen = false;
  peerLastSeenAt = 0;

  transferHistory: TransferHistoryItem[] = [];
  chatMessages: ChatBubble[] = [];

  private sendStartedAt = 0;
  private receiveStartedAt = 0;
  private sendTimer: number | null = null;
  private receiveTimer: number | null = null;
  private validityTimer: number | null = null;

  private pc: RTCPeerConnection | null = null;
  private dataChannel: RTCDataChannel | null = null;
  private ws: WebSocket | null = null;

  private incomingChunks: Uint8Array[] = [];
  private expectedIncomingBytes = 0;
  protected sending = false;
  private destroyed = false;
  protected pendingOutgoingMeta: TransferMeta | null = null;
  protected pendingIncomingMeta: TransferMeta | null = null;

  private readonly rtcConfig: RTCConfiguration = {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
    ],
  };

  private readonly beforeUnloadHandler = () => {
    this.notifyPeerLeaving();
  };

  async ngOnInit(): Promise<void> {
    this.restoreFromQuery();
    await this.initializeLocalProfile();
    await this.refreshPairLink();
    window.addEventListener("beforeunload", this.beforeUnloadHandler);

    this.addSystemMessage(
      this.role() === "receiver"
        ? "Invite opened. Pick your vibe, then wait for the host to request a secure chat."
        : "Pick your vibe and create a private room to start chatting."
    );

    if (this.role() === "receiver") {
      this.pairStarted = false;
      this.wizardStep.set(1);
      this.transferStatus =
        "Invite opened. Set your name and avatar, then join when you are ready.";
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    window.removeEventListener("beforeunload", this.beforeUnloadHandler);
    this.notifyPeerLeaving();
    this.stopSendMetrics();
    this.stopReceiveMetrics();
    this.stopValidityTicker();
    this.stopTypingNow();
    this.cleanupRealtime();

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
    this.role.set("sender");
    this.localDeviceLabel = this.normalizeDisplayName(this.localDeviceLabel);
    this.pairStarted = true;
    this.wizardStep.set(2);
    this.transferStatus =
      "Room is live. Share the QR so the other person can link up.";
    await this.refreshPairLink();
    await this.connectSignaling("sender");
    this.addSystemMessage(
      `${this.localDeviceLabel} created the room. Share the QR or invite link to link up.`
    );
  }

  protected async startReceiverFlow(): Promise<void> {
    this.role.set("receiver");
    this.localDeviceLabel = this.normalizeDisplayName(this.localDeviceLabel);
    this.pairStarted = true;
    this.pendingJoinApproval = false;
    this.wizardStep.set(2);
    this.transferStatus =
      "You are in the room. Waiting for the host to send a secure chat request.";
    await this.connectSignaling("receiver");
    this.addSystemMessage(
      `${this.localDeviceLabel} entered the room and is waiting for the host request.`
    );
  }

  protected senderView(): boolean {
    return this.role() === "sender";
  }

  protected receiverView(): boolean {
    return this.role() === "receiver";
  }

  protected channelReady(): boolean {
    return this.dataChannelState === "open";
  }
  protected activeStepTitle(): string {
    if (this.channelReady()) return "Go live";
    if (this.pairStarted) return "Link up";
    return "Set your vibe";
  }

  protected activeStepCopy(): string {
    if (this.channelReady()) {
      return "Live private chat, emoji, files, and browser-to-browser messaging.";
    }
    if (this.receiverView() && this.pendingJoinApproval) {
      return "Review the host details, accept or reject, then start the secure chat.";
    }
    if (this.pairStarted) {
      return "Share the invite, scan the QR, and approve the connection request.";
    }
    return "Choose your display name and avatar before you create or join the room.";
  }

  protected hasPendingJoinRequest(): boolean {
    return this.receiverView() && this.pendingJoinApproval && !this.channelReady();
  }

  protected senderPendingRequest(): boolean {
    return this.senderView() && !!this.senderOfferText && !this.channelReady();
  }

  protected peerPresenceText(): string {
    if (this.channelReady()) {
      if (this.peerTyping) return "typing…";
      return "online now";
    }

    if (this.hasPendingJoinRequest()) return "wants to connect";
    if (this.peerLastSeenAt) {
      return `last active ${this.messageClock(this.peerLastSeenAt)}`;
    }
    return "offline";
  }

  protected inviteHostName(): string {
    return this.inviteHostLabel || this.peerDeviceLabel || "Room host";
  }

  protected inviteHostFace(): string {
    return this.inviteHostAvatar || this.peerAvatar || "🫥";
  }

  protected inviteHostAbout(): string {
    return this.inviteHostMeta || this.peerDeviceMeta || "Room host";
  }

  protected toggleProfileEditor(): void {
    this.profileEditorOpen = !this.profileEditorOpen;
  }

  protected async applyProfileChanges(): Promise<void> {
    this.localDeviceLabel = this.normalizeDisplayName(this.localDeviceLabel);
    this.localAvatar = this.localAvatar || this.pickRandomAvatar();
    this.profileEditorOpen = false;

    if (this.senderView() && this.pairStarted && !this.channelReady()) {
      await this.refreshPairLink();
    }

    if (this.channelReady()) {
      this.sendProfile();
      this.addSystemMessage(`You updated your vibe to ${this.localDeviceLabel}.`);
    }
  }

  protected async acceptJoinRequest(): Promise<void> {
    if (!this.hasPendingJoinRequest()) return;
    this.pendingJoinApproval = false;
    this.transferStatus = `Accepted ${this.inviteHostName()}. Opening the secure chat…`;

    this.sendSignal({
      type: "connect-accepted",
      roomId: this.roomId.trim(),
      label: this.localDeviceLabel,
      avatar: this.localAvatar,
      meta: this.localDeviceMeta,
    });

    await this.createAnswerFromOffer(true);
  }

  protected rejectJoinRequest(): void {
    if (!this.receiverOfferText.trim()) return;

    this.sendSignal({
      type: "connect-rejected",
      roomId: this.roomId.trim(),
      label: this.localDeviceLabel,
    });

    this.addSystemMessage(`You rejected the connection request from ${this.inviteHostName()}.`);
    this.transferStatus = "Connection request rejected.";
    this.resetReceiverInviteState();
  }


  protected sessionPrimaryText(): string {
    if (this.channelReady()) {
      return `Locked in with ${this.peerDeviceLabel}. You’re live now.`;
    }

    if (this.signalState === "connected" && this.senderView() && this.pairStarted) {
      return "Your room is linked. Tap open secure chat when the other side is ready.";
    }

    if (this.signalState === "connected" && this.receiverView()) {
      return "You’re in. Waiting for the host to open the secure chat.";
    }

    return "Set your vibe and create or join a room to get started.";
  }

  protected connectionBadge(): string {
    if (this.dataChannelState === "open") return "Locked in";
    if (this.signalState === "connected") return "Linked";
    if (this.signalState === "connecting") return "Linking…";
    return "Waiting";
  }

  protected requestPairLabel(): string {
    if (!this.pairLink) return "Invite is still cooking";
    return "Scan the QR or open the invite link on the other browser.";
  }

  protected peerInitial(): string {
    const base = (this.peerDeviceLabel || "P").trim();
    return base.charAt(0).toUpperCase() || "P";
  }
  protected async refreshPairLink(): Promise<void> {
    const room = (this.roomId || "").trim() || this.createRoomId();
    this.roomId = room;

    const url = new URL(window.location.href);
    url.searchParams.set("room", room);
    url.searchParams.set("role", "receiver");
    url.searchParams.set("signal", this.signalingUrl.trim());
    url.searchParams.set("host", this.normalizeDisplayName(this.localDeviceLabel));
    url.searchParams.set("avatar", this.localAvatar || "✨");
    url.searchParams.set("meta", this.localDeviceMeta || "Private room host");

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
    this.stopTypingNow();
    this.sendDataMessage(message);
    this.scheduleScrollToBottom();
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
      };

      this.ws.onmessage = async (event) => {
        const text = typeof event.data === "string" ? event.data : "";
        if (!text) return;

        let payload: SignalEnvelope | null = null;
        try {
          payload = JSON.parse(text) as SignalEnvelope;
        } catch {
          this.pushLog("Invalid signaling message received.");
          return;
        }

        if (!payload) return;

        if (payload.type === "status") {
          this.pushLog(payload.message);
          return;
        }

        if (payload.type === "offer") {
          this.receiverOfferText = payload.payload;
          this.pushLog("Offer received through signaling server.");

          if (this.receiverView()) {
            this.pendingJoinApproval = true;
            this.transferStatus =
              `${this.inviteHostName()} wants to start a secure chat. Review the request and choose Join or Reject.`;
            this.addSystemMessage(`Connection request received from ${this.inviteHostName()}.`);
          }
          return;
        }

        if (payload.type === "connect-accepted") {
          this.transferStatus =
            `${payload.label || "Guest"} accepted your request. Finalizing secure chat…`;
          this.pushLog("Receiver accepted the secure chat request.");
          return;
        }

        if (payload.type === "connect-rejected") {
          this.transferStatus =
            `${payload.label || "The other person"} rejected the secure chat request.`;
          this.addSystemMessage(`${payload.label || "The other person"} rejected the secure chat request.`);
          this.pushLog("Receiver rejected the secure chat request.");
          this.resetPendingRtcKeepRoom();
          return;
        }

        if (payload.type === "answer") {
          this.senderAnswerText = payload.payload;
          this.pushLog("Answer received through signaling server.");
          if (this.senderView()) {
            await this.applyAnswer(true);
          }
        }
      };

      this.ws.onerror = () => {
        this.signalState = "error";
        this.transferStatus = "Could not connect to the signaling server.";
        this.pushLog("Could not connect to signaling server.");
      };

      this.ws.onclose = () => {
        if (this.signalState !== "error") {
          this.signalState = "disconnected";
        }
        this.pushLog("Signaling socket closed.");
      };
    } catch (error) {
      this.signalState = "error";
      this.transferStatus = "Failed to connect to signaling server.";
      this.pushLog(`Failed to connect: ${this.errorMessage(error)}`);
    }
  }

  protected async createOffer(): Promise<void> {
    await this.ensurePeer("sender");
    if (!this.pc) return;

    try {
      if (!this.dataChannel) {
        this.dataChannel = this.pc.createDataChannel("smartutilities-messenger", {
          ordered: true,
        });
        this.bindDataChannel(this.dataChannel);
      }

      const offer = await this.pc.createOffer();
      await this.pc.setLocalDescription(offer);
      await this.waitForIceGathering();

      this.senderOfferText = JSON.stringify(this.pc.localDescription);
      this.transferStatus = "Secure chat request sent. Waiting for the other person to accept or reject.";
      this.pushLog("Offer created.");

      if (this.ws?.readyState === WebSocket.OPEN) {
        this.sendSignal({
          type: "offer",
          roomId: this.roomId.trim(),
          payload: this.senderOfferText,
        });
        this.pushLog("Offer sent to signaling server.");
      }
    } catch (error) {
      this.transferStatus = "Failed to create secure channel.";
      this.pushLog(`Failed to create offer: ${this.errorMessage(error)}`);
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
      const remote = JSON.parse(this.receiverOfferText);

      if (!this.pc.currentRemoteDescription) {
        await this.pc.setRemoteDescription(new RTCSessionDescription(remote));
      }

      const answer = await this.pc.createAnswer();
      await this.pc.setLocalDescription(answer);
      await this.waitForIceGathering();

      this.receiverAnswerText = JSON.stringify(this.pc.localDescription);
      this.transferStatus = "Secure chat approved. Opening the direct connection…";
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
      const answer = JSON.parse(this.senderAnswerText);
      if (!this.pc.currentRemoteDescription) {
        await this.pc.setRemoteDescription(new RTCSessionDescription(answer));
      }
      this.transferStatus = "Secure chat answer applied.";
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

    this.sendDataMessage(meta);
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
    if (this.receiverView()) {
      void this.resetReceiverInviteState("Room reset.");
      return;
    }

    void this.resetSenderRoomState("Room reset.");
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
      this.connectionState = this.pc?.connectionState ?? "unknown";
      this.pushLog(`Peer connection: ${this.connectionState}`);
    };

    this.pc.oniceconnectionstatechange = () => {
      this.iceState = this.pc?.iceConnectionState ?? "unknown";
    };

    if (role === "receiver") {
      this.pc.ondatachannel = (event) => {
        this.dataChannel = event.channel;
        this.bindDataChannel(event.channel);
      };
    }
  }

  private bindDataChannel(channel: RTCDataChannel): void {
    this.dataChannel = channel;
    channel.binaryType = "arraybuffer";

    channel.onopen = () => {
      this.dataChannelState = "open";
      this.wizardStep.set(3);
      this.pendingJoinApproval = false;
      this.profileEditorOpen = false;
      this.peerLastSeenAt = Date.now();
      this.transferStatus = `Connected to ${this.peerDeviceLabel}. You can chat for real now.`;
      this.sendProfile();
      this.addSystemMessage(`Secure direct chat is now connected with ${this.peerDeviceLabel}.`);
      this.pushLog("Secure direct channel is ready.");
      this.scheduleScrollToBottom();
    };

    channel.onclose = () => {
      this.dataChannelState = "closed";
      this.stopSendMetrics();
      this.stopReceiveMetrics();
      this.stopValidityTicker();
      this.stopTypingNow();
      this.peerTyping = false;
      this.peerLastSeenAt = Date.now();
      this.transferStatus = "Direct connection closed.";
      this.addSystemMessage("Secure direct chat was closed.");
      this.pushLog("Data channel closed.");

      if (!this.destroyed) {
        if (this.receiverView()) {
          void this.resetReceiverInviteState("The other side left the room.");
        } else {
          void this.resetSenderRoomState("The guest left the room.");
        }
      }
    };

    channel.onerror = () => {
      this.dataChannelState = "error";
      this.transferStatus = "Data channel error.";
      this.pushLog("Data channel error.");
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

        switch (parsed.type) {
          case "profile":
            this.peerDeviceLabel = parsed.label || "Connected vibe";
            this.peerDeviceIp = parsed.ip || "Hidden by browser";
            this.peerAvatar = parsed.avatar || "🫥";
            this.peerDeviceMeta = parsed.meta || "Connected browser";
            this.peerLastSeenAt = Date.now();
            this.pushLog(`Peer profile received: ${this.peerDeviceLabel}.`);
            this.addSystemMessage(`Connected with ${this.peerDeviceLabel}.`);
            return;

          case "typing":
            this.peerTyping = parsed.active;
            this.peerLastSeenAt = Date.now();
            return;

          case "chat":
            this.peerTyping = false;
            this.peerLastSeenAt = Date.now();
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
            this.transferStatus = `${this.fileName || parsed.fileName || "The file"} transfer complete.`;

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
            this.modalOpen = false;
            this.modalMode = null;
            this.pendingIncomingMeta = null;
            this.remoteReady = false;
            this.requestExpiresAt = 0;
            this.stopValidityTicker();
            this.transferStatus = "The other side ended the session.";
            this.addSystemMessage("The other side ended the private session.");
            void this.resetReceiverInviteState("The other side ended the session.");
            return;

          case "meta":
            this.pendingIncomingMeta = parsed;
            this.requestExpiresAt = parsed.expiresAt;
            this.validityNow = Date.now();
            this.startValidityTicker();
            this.remoteFileName = parsed.name;
            this.remoteFileSize = parsed.size;
            this.remoteFileMime = parsed.mime;
            this.modalMode = "incoming-request";
            this.modalOpen = true;
            this.transferStatus = `Incoming file request: ${parsed.name}.`;
            this.addSystemMessage(`${this.peerDeviceLabel} wants to send ${parsed.name}.`);
            this.pushLog(`Incoming file request received: ${parsed.name}.`);
            this.scheduleScrollToBottom();
            return;

          case "done": {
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
      }

      let buffer: ArrayBuffer | null = null;

      if (data instanceof ArrayBuffer) {
        buffer = data;
      } else if (data instanceof Blob) {
        buffer = await data.arrayBuffer();
      }

      if (!buffer) return;

      const chunk = new Uint8Array(buffer);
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
    this.localDeviceLabel = this.normalizeDisplayName(this.localDeviceLabel);

    this.sendDataMessage({
      type: "profile",
      label: this.localDeviceLabel,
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

  private sendDataMessage(message: ChannelEnvelope): void {
    if (!this.dataChannel || this.dataChannel.readyState !== "open") return;

    try {
      this.dataChannel.send(JSON.stringify(message));
    } catch (error) {
      this.pushLog(`Channel message failed: ${this.errorMessage(error)}`);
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

  private cleanupRealtime(): void {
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

  private resetPendingRtcKeepRoom(): void {
    if (this.dataChannel) {
      try {
        this.dataChannel.close();
      } catch {}
      this.dataChannel = null;
    }

    if (this.pc) {
      try {
        this.pc.close();
      } catch {}
      this.pc = null;
    }

    this.senderOfferText = "";
    this.receiverOfferText = "";
    this.senderAnswerText = "";
    this.receiverAnswerText = "";
    this.dataChannelState = "closed";
    this.connectionState = "idle";
    this.iceState = "new";
    this.pendingJoinApproval = false;
    this.peerTyping = false;
  }

  private async resetSenderRoomState(reason = "Room reset."): Promise<void> {
    this.cleanupRealtime();
    this.stopSendMetrics();
    this.stopReceiveMetrics();
    this.stopValidityTicker();
    this.stopTypingNow();
    this.senderOfferText = "";
    this.receiverOfferText = "";
    this.senderAnswerText = "";
    this.receiverAnswerText = "";
    this.messageDraft = "";
    this.chatMessages = [];
    this.selectedFile = null;
    this.fileName = "";
    this.fileSizeLabel = "";
    this.pendingOutgoingMeta = null;
    this.pendingIncomingMeta = null;
    this.transferPercent = 0;
    this.receivingPercent = 0;
    this.bytesSent = 0;
    this.bytesReceived = 0;
    this.remoteReady = false;
    this.modalOpen = false;
    this.modalMode = null;
    this.requestExpiresAt = 0;
    this.pairStarted = false;
    this.pendingJoinApproval = false;
    this.showEmojiPicker = false;
    this.profileEditorOpen = false;
    this.role.set("sender");
    this.wizardStep.set(1);
    this.signalState = "disconnected";
    this.dataChannelState = "closed";
    this.connectionState = "idle";
    this.iceState = "new";
    this.transferStatus = reason;
    this.peerDeviceLabel = "No one joined yet";
    this.peerAvatar = "🫥";
    this.peerDeviceMeta = "Waiting for another browser";
    this.peerDeviceIp = "Not connected yet";
    this.roomId = this.createRoomId();
    await this.refreshPairLink();
    this.addSystemMessage(reason);
  }

  private async resetReceiverInviteState(reason = "Waiting for a new secure chat request."): Promise<void> {
    this.cleanupRealtime();
    this.stopSendMetrics();
    this.stopReceiveMetrics();
    this.stopValidityTicker();
    this.stopTypingNow();
    this.senderOfferText = "";
    this.receiverOfferText = "";
    this.senderAnswerText = "";
    this.receiverAnswerText = "";
    this.messageDraft = "";
    this.chatMessages = [];
    this.selectedFile = null;
    this.fileName = "";
    this.fileSizeLabel = "";
    this.pendingOutgoingMeta = null;
    this.pendingIncomingMeta = null;
    this.transferPercent = 0;
    this.receivingPercent = 0;
    this.bytesSent = 0;
    this.bytesReceived = 0;
    this.remoteReady = false;
    this.modalOpen = false;
    this.modalMode = null;
    this.requestExpiresAt = 0;
    this.pairStarted = false;
    this.pendingJoinApproval = false;
    this.showEmojiPicker = false;
    this.profileEditorOpen = false;
    this.role.set("receiver");
    this.wizardStep.set(1);
    this.signalState = "disconnected";
    this.dataChannelState = "closed";
    this.connectionState = "idle";
    this.iceState = "new";
    this.transferStatus = reason;
    this.peerDeviceLabel = this.inviteHostName();
    this.peerAvatar = this.inviteHostFace();
    this.peerDeviceMeta = this.inviteHostAbout();
    this.peerDeviceIp = "Not connected yet";
    await this.refreshPairLink();
    this.addSystemMessage(reason);
  }

  private notifyPeerLeaving(): void {
    try {
      if (this.dataChannel?.readyState === "open") {
        this.sendDataMessage({ type: "sender-reset" });
      }
    } catch {}
  }

  private restoreFromQuery(): void {
    const url = new URL(window.location.href);
    const room = url.searchParams.get("room");
    const signal = url.searchParams.get("signal");
    const role = url.searchParams.get("role");
    const host = url.searchParams.get("host");
    const avatar = url.searchParams.get("avatar");
    const meta = url.searchParams.get("meta");

    if (room) this.roomId = room;
    if (signal) this.signalingUrl = signal;

    if (host) this.inviteHostLabel = host;
    if (avatar) this.inviteHostAvatar = avatar;
    if (meta) this.inviteHostMeta = meta;

    if (role === "receiver") {
      this.role.set("receiver");
      this.wizardStep.set(1);
      this.peerDeviceLabel = this.inviteHostLabel || "Room host";
      this.peerAvatar = this.inviteHostAvatar || "🫥";
      this.peerDeviceMeta = this.inviteHostMeta || "Private room host";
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
    const host = window.location.hostname;

    if (host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0") {
      return this.localSignalUrl;
    }

    return this.prodSignalUrl;
  }

  private createRoomId(): string {
    return Math.random().toString(36).slice(2, 8).toUpperCase();
  }

  private createMessageId(): string {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  protected selectAvatar(emoji: string): void {
    this.localAvatar = emoji;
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
  showEmojiPicker = false;

protected readonly emojiOptions = ["😀", "😂", "😍", "🔥", "✨", "👍", "🙏", "🎉", "😎", "🤝", "💬", "❤️", "🚀", "🌙", "🥳", "👀"];

protected toggleEmojiPicker(): void {
  if (!this.channelReady()) return;
  this.showEmojiPicker = !this.showEmojiPicker;
}

protected appendEmoji(emoji: string): void {
  this.messageDraft = `${this.messageDraft || ""}${emoji}`;
  this.showEmojiPicker = false;
  this.emitTyping(true);
}

protected resizeComposer(event: Event): void {
  const textarea = event.target as HTMLTextAreaElement | null;
  if (!textarea) return;
  textarea.style.height = "auto";
  textarea.style.height = `${Math.min(Math.max(textarea.scrollHeight, 52), 160)}px`;
}
}
