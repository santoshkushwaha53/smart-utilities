import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  ViewChild,
  signal,
} from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";

// ─── types ────────────────────────────────────────────────────────────────────

type ShareRole = "sender" | "receiver";
type WizardStep = 1 | 2 | 3;
type ModalMode =
  | "incoming-request"
  | "receiving"
  | "sender-waiting"
  | "sender-complete"
  | "receiver-complete"
  | null;

/** States shown in the connection badge. */
export type BadgeState =
  | "Idle"
  | "Discovering"
  | "Connecting"
  | "Local Direct"
  | "Internet Direct"
  | "Relay Fallback"
  | "Sending"
  | "Receiving"
  | "Complete"
  | "Failed";

type TransferMeta = {
  type: "meta";
  name: string;
  size: number;
  mime: string;
  sentAt: number;
  expiresAt: number;
  fromLabel: string;
  fromIp: string;
  checksum?: string;     // SHA-256 hex, sent ahead if quick to compute
  batchIndex?: number;   // 1-based position in batch
  batchTotal?: number;   // total files in this batch
};

type TransferDone = {
  type: "done";
  checksum: string; // SHA-256 hex of full file bytes
};

type ChannelControlMessage =
  | { type: "profile"; label: string; ip: string }
  | { type: "receiver-accepted"; fileName?: string }
  | { type: "receiver-declined"; fileName?: string }
  | { type: "receiver-finished"; fileName?: string }
  | { type: "receiver-ready" }
  | { type: "sender-reset" }
  | { type: "transfer-cancel" }
  | { type: "transfer-pause" }
  | { type: "transfer-resume" };

type SignalEnvelope =
  | { type: "join"; roomId: string; role: ShareRole }
  | { type: "offer"; roomId: string; payload: string }
  | { type: "answer"; roomId: string; payload: string }
  | { type: "ice-candidate"; roomId: string; candidate: RTCIceCandidateInit | null }
  | { type: "status"; message: string }
  | { type: "error"; message: string }
  | { type: "joined"; roomId: string; role: ShareRole; participants: number; message: string }
  | { type: "peer-joined"; roomId: string; role: ShareRole }
  | { type: "peer-left"; roomId: string; role: ShareRole };

type TransferHistoryItem = {
  direction: "sent" | "received";
  name: string;
  size: number;
  when: string;
  url?: string;
};

// ─── component ────────────────────────────────────────────────────────────────

@Component({
  selector: "app-local-share-page",
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: "./local-share.page.html",
  styleUrl: "./local-share.page.scss",
})
export class LocalSharePage implements OnInit, OnDestroy {
  @ViewChild("filePicker") filePicker?: ElementRef<HTMLInputElement>;
  @ViewChild("scannerVideo") scannerVideo?: ElementRef<HTMLVideoElement>;

  protected readonly role = signal<ShareRole>("sender");
  protected readonly wizardStep = signal<WizardStep>(1);
  protected readonly logs = signal<string[]>([
    "Ready. Files stay device-to-device and are not stored on your backend.",
  ]);
  protected isCompactMobile = false;

  private readonly localSignalUrl = "ws://localhost:8787";
  private readonly prodSignalUrl =
    "wss://smartutilitiesai-signal-server.onrender.com";

  roomId = this.createRoomId();
  signalingUrl = this.getDefaultSignalingUrl();
  pairLink = "";
  pairQrDataUrl = "";
  qrError = "";
  pairStarted = false;
  receiverJoinSubmitted = false;
  receiveCodeInput = "";
  scanningQr = false;
  scanError = "";

  senderOfferText = "";
  receiverOfferText = "";
  senderAnswerText = "";
  receiverAnswerText = "";

  selectedFile: File | null = null;
  fileName = "";
  fileSizeLabel = "";

  /** Files queued to send after the current one. */
  fileQueue: File[] = [];

  connectionState = "idle";
  iceState = "new";
  signalState = "disconnected";
  dataChannelState = "closed";
  badgeState: BadgeState = "Idle";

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

  /** True while a send is paused by the user. */
  paused = false;
  /** True once the user cancels an in-progress send. */
  cancelRequested = false;

  remoteFileName = "";
  remoteFileSize = 0;
  remoteFileMime = "application/octet-stream";
  remoteDownloadUrl = "";
  remoteReady = false;
  receiverDownloadStatus = "Waiting for incoming file.";
  receiverDownloaded = false;
  checksumValid: boolean | null = null; // null = not checked, true/false = result

  private receivedBlob: Blob | null = null;
  /** Stored only for potential manual inspection; validation result is in checksumValid. */
  private _receivedChecksum = "";

  /** Batch transfer tracking (sender) */
  batchIndex = 0;
  batchTotal = 0;
  private allSentFileNames: string[] = [];

  /** Toast notifications */
  toasts: Array<{ id: number; message: string; type: 'success' | 'info' | 'warn' }> = [];
  private toastIdCounter = 0;

  /** Receiver-side batch tracking */
  remoteBatchTotal = 0;
  remoteBatchIndex = 0;
  totalReceivedInSession = 0;

  modalOpen = false;
  modalMode: ModalMode = null;
  validityNow = Date.now();
  requestExpiresAt = 0;

  localDeviceLabel = "This device";
  localDeviceIp = "Detecting…";
  peerDeviceLabel = "Waiting for other device";
  peerDeviceIp = "Not connected yet";

  transferHistory: TransferHistoryItem[] = [];

  private sendStartedAt = 0;
  private receiveStartedAt = 0;
  private sendTimer: number | null = null;
  private receiveTimer: number | null = null;
  private validityTimer: number | null = null;

  private pc: RTCPeerConnection | null = null;
  private dataChannel: RTCDataChannel | null = null;
  private ws: WebSocket | null = null;
  private scannerStream: MediaStream | null = null;
  private scannerTimer: number | null = null;

  private incomingChunks: Uint8Array[] = [];
  private expectedIncomingBytes = 0;
  protected sending = false;
  protected creatingOffer = false;
  autoSendAfterChannelReady = false;
  private batchSendActive = false;
  private destroyed = false;
  protected pendingOutgoingMeta: TransferMeta | null = null;
  protected pendingIncomingMeta: TransferMeta | null = null;

  /** Buffered ICE candidates that arrived before remote description was set. */
  private pendingIceCandidates: RTCIceCandidateInit[] = [];

  private readonly rtcConfig: RTCConfiguration = {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      { urls: "stun:stun.cloudflare.com:3478" },
      // Uncomment and fill in for TURN relay support:
      // { urls: "turn:YOUR_TURN_SERVER:3478", username: "user", credential: "pass" },
    ],
    iceCandidatePoolSize: 10,
  };

  // ─── lifecycle ─────────────────────────────────────────────────────────────

  async ngOnInit(): Promise<void> {
    this.updateViewportMode();
    this.restoreFromQuery();
    await this.initializeLocalProfile();
    await this.refreshPairLink();

    if (this.role() === "receiver") {
      this.pairStarted = true;
      this.wizardStep.set(2);
      this.transferStatus =
        "Receiver opened from QR. Waiting for sender to prepare the transfer.";
      await this.connectSignaling("receiver");
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.stopSendMetrics();
    this.stopReceiveMetrics();
    this.stopValidityTicker();
    this.cleanupRealtime();
    this.stopQrScanner();

    if (this.remoteDownloadUrl) {
      URL.revokeObjectURL(this.remoteDownloadUrl);
    }
    this.receivedBlob = null;

    for (const item of this.transferHistory) {
      if (item.url) URL.revokeObjectURL(item.url);
    }
  }

  // ─── public flow ───────────────────────────────────────────────────────────

  protected async startSenderFlow(): Promise<void> {
    this.stopQrScanner();
    this.role.set("sender");
    this.receiverJoinSubmitted = false;
    this.receiveCodeInput = "";
    this.scanError = "";
    this.pairStarted = true;
    this.wizardStep.set(1);
    this.transferStatus =
      "QR ready. Ask the receiver to scan it or share the link.";
    await this.refreshPairLink();
    await this.connectSignaling("sender");
  }

  protected startReceiverFlow(): void {
    this.stopQrScanner();
    this.role.set("receiver");
    this.pairStarted = false;
    this.receiverJoinSubmitted = false;
    this.receiveCodeInput = "";
    this.scanError = "";
    this.transferStatus = "Scan the sender QR or enter the code to receive files.";
    this.wizardStep.set(1);
  }

  protected receiveJoinReady(): boolean {
    return this.receiverView() && this.receiverJoinSubmitted;
  }

  protected scanSupported(): boolean {
    const detector = (window as any).BarcodeDetector;
    return !!detector && !!navigator.mediaDevices?.getUserMedia;
  }

  protected async startQrScanner(): Promise<void> {
    this.scanError = "";

    if (!this.scanSupported()) {
      this.scanError = "QR scanning is not supported on this browser. Enter the code instead.";
      return;
    }

    try {
      this.stopQrScanner();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      this.scannerStream = stream;
      this.scanningQr = true;

      window.setTimeout(async () => {
        const video = this.scannerVideo?.nativeElement;
        if (!video || !this.scannerStream) {
          this.scanError = "Unable to start the QR scanner.";
          return;
        }

        video.srcObject = this.scannerStream;
        video.setAttribute("playsinline", "true");
        try { await video.play(); } catch {}
        this.beginQrDetectionLoop(video);
      }, 0);
    } catch (error) {
      this.scanningQr = false;
      this.scanError = `Camera access failed. ${this.errorMessage(error)}`;
    }
  }

  protected stopQrScanner(): void {
    this.scanningQr = false;
    if (this.scannerTimer !== null) {
      window.clearInterval(this.scannerTimer);
      this.scannerTimer = null;
    }
    if (this.scannerStream) {
      for (const track of this.scannerStream.getTracks()) {
        track.stop();
      }
      this.scannerStream = null;
    }
    const video = this.scannerVideo?.nativeElement;
    if (video) {
      video.pause();
      (video as any).srcObject = null;
    }
  }

  protected async joinWithReceiveCode(): Promise<void> {
    const input = (this.receiveCodeInput || "").trim();
    if (!input) {
      this.scanError = "Enter the room code or paste the receive link.";
      return;
    }

    const resolved = this.parseReceiveCode(input);
    if (!resolved.roomId) {
      this.scanError = "Invalid code. Enter the room code or paste the full receive link.";
      return;
    }

    this.stopQrScanner();
    this.scanError = "";
    this.roomId = resolved.roomId;
    if (resolved.signalUrl) {
      this.signalingUrl = resolved.signalUrl;
    }

    this.receiverJoinSubmitted = true;
    this.transferStatus = "Connecting...";
    await this.connectSignaling("receiver");
  }

  protected goToStep(step: WizardStep): void {
    this.wizardStep.set(step);
  }

  protected continueToSetup(): void {
    this.stopQrScanner();
    this.wizardStep.set(2);
  }

  @HostListener("window:resize")
  protected onWindowResize(): void {
    this.updateViewportMode();
  }

  protected mobileWizardStep(): 1 | 2 {
    return this.wizardStep() === 1 ? 1 : 2;
  }

  protected goToMobileStep(step: 1 | 2): void {
    if (step === 1) {
      this.wizardStep.set(1);
      return;
    }
    this.wizardStep.set(this.wizardStep() === 3 ? 3 : 2);
  }

  protected mobilePairStatusTitle(): string {
    if (this.dataChannelState === "open") return "✅ Connected and ready";
    if (this.signalState === "connected") return "🟢 Link is ready";
    if (this.signalState === "connecting") return "⏳ Preparing link";
    return "📱 Show the QR";
  }

  protected mobileTransferStatusTitle(): string {
    if (this.senderView()) {
      if (this.sending && this.paused) return "⏸ Transfer paused";
      if (this.sending) return "🚀 Sending...";
      if (this.pendingOutgoingMeta) return "🚀 Sending...";
      if (this.creatingOffer || this.signalState === "connecting") return "⏳ Connecting...";
      if (this.selectedFile && !this.channelReady()) return "🚀 Tap Send";
      if (this.canSendNow()) return "✅ Ready";
      if (!this.selectedFile) return "📁 Choose files";
    }
    if (this.pendingIncomingMeta && !this.remoteReady) return "⬇️ Incoming file";
    return this.dataChannelState === "open"
      ? "⬇️ Waiting for sender"
      : "⌛ Waiting";
  }

  protected canTapMobileSend(): boolean {
    return (
      this.senderView() &&
      !!this.selectedFile &&
      !this.sending &&
      !this.pendingOutgoingMeta
    );
  }

  protected mobileReadyBusy(): boolean {
    return this.creatingOffer || this.sending || !!this.pendingOutgoingMeta;
  }

  protected async sendNowFromMobile(): Promise<void> {
    await this.startSecureSendFlow();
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

  protected canSendNow(): boolean {
    return (
      this.senderView() &&
      !!this.selectedFile &&
      this.dataChannel?.readyState === "open" &&
      !this.sending &&
      !this.pendingOutgoingMeta
    );
  }

  protected queuedFileCount(): number {
    return this.selectedFile ? 1 + this.fileQueue.length : 0;
  }

  protected selectedFilesLabel(): string {
    const count = this.queuedFileCount();
    if (!count) return "No files selected";
    return count === 1 ? "1 file selected" : `${count} files selected`;
  }

  protected secureSendButtonText(): string {
    if (this.sending) return "Sending...";
    if (this.pendingOutgoingMeta) return "Sending...";
    if (this.creatingOffer || this.signalState === "connecting") return "Connecting...";
    return this.queuedFileCount() > 1 ? `Send ${this.queuedFileCount()} files` : "Send";
  }

  protected senderActionHint(): string {
    if (!this.selectedFile) return "Choose up to 30 files";
    if (this.sending || this.pendingOutgoingMeta) return "Transfer in progress";
    if (this.creatingOffer || this.signalState === "connecting") return "Connecting...";
    return "Tap Send";
  }

  protected receiverActionHint(): string {
    if (this.remoteReady) return "Save the received file";
    if (this.pendingIncomingMeta) return "Approve the incoming file";
    return "Keep this page open";
  }

  protected async startSecureSendFlow(): Promise<void> {
    if (!this.selectedFile) {
      this.triggerFilePicker();
      return;
    }

    this.openTransferStep();

    if (this.pendingOutgoingMeta || this.sending) {
      return;
    }

    if (this.canSendNow()) {
      this.autoSendAfterChannelReady = false;
      this.transferStatus = "Sending...";
      await this.sendFile();
      return;
    }

    this.autoSendAfterChannelReady = true;
    this.badgeState = "Connecting";
    this.transferStatus = "Connecting...";

    if (this.signalState !== "connected" && this.signalState !== "connecting") {
      await this.connectSignaling("sender");
    }

    if (!this.channelReady() && !this.creatingOffer) {
      await this.createOffer();
    }
  }

  protected senderPrimaryText(): string {
    if (!this.selectedFile) return "Choose up to 30 files, then tap Send.";
    if (this.pendingOutgoingMeta && !this.sending) return "Connecting...";
    if (this.sending && this.paused)
      return `Transfer paused at ${this.transferPercent}%. Tap Resume to continue.`;
    if (this.sending) return `Sending ${this.fileName}...`;
    if (this.transferPercent >= 100) return "Transfer complete.";
    if (this.creatingOffer || this.signalState === "connecting") return "Connecting...";
    return `${this.selectedFilesLabel()}. Tap Send when ready.`;
  }

  protected receiverPrimaryText(): string {
    if (this.pendingIncomingMeta && !this.remoteReady && this.receivingPercent <= 0)
      return `${this.pendingIncomingMeta.name} is ready to receive.`;
    if (this.receivingPercent > 0 && this.receivingPercent < 100)
      return `Receiving ${this.remoteFileName || this.pendingIncomingMeta?.name || "file"}...`;
    if (this.remoteReady && this.remoteFileName)
      return `${this.remoteFileName} is ready. Tap Save / Download.`;
    if (this.dataChannelState === "open")
      return "Waiting for the sender to start the transfer...";
    return "Waiting for sender...";
  }

  protected localDeviceMeta(): string {
    return `${this.localDeviceLabel} • ${this.localDeviceIp}`;
  }

  protected peerDeviceMeta(): string {
    return `${this.peerDeviceLabel} • ${this.peerDeviceIp}`;
  }

  protected requestValidityLabel(): string {
    if (!this.requestExpiresAt) return "—";
    const leftMs = this.requestExpiresAt - this.validityNow;
    if (leftMs <= 0) return "Expired";
    return `Valid until ${this.formatClock(this.requestExpiresAt)} (${this.formatDuration(Math.ceil(leftMs / 1000))} left)`;
  }

  protected modalTitle(): string {
    switch (this.modalMode) {
      case "incoming-request": return "Incoming file";
      case "receiving":
        return this.receivingPercent >= 100 ? "File saved" : "Receiving file";
      case "sender-waiting":
        return this.sending
          ? this.paused ? "Transfer paused" : "Sending to receiver"
          : "Waiting for receiver";
      case "sender-complete": return "Transfer complete";
      case "receiver-complete": return "Download ready";
      default: return "Transfer";
    }
  }

  protected modalMessage(): string {
    if (this.modalMode === "incoming-request" && this.pendingIncomingMeta)
      return `${this.pendingIncomingMeta.name} is being offered by ${this.peerDeviceLabel}. Do you want to receive it?`;

    if (this.modalMode === "receiving") {
      if (this.receivingPercent >= 100) {
        const cs = this.checksumValid === true
          ? " ✅ Checksum verified."
          : this.checksumValid === false
          ? " ⚠️ Checksum mismatch — file may be corrupt."
          : "";
        return `${this.remoteFileName} has been received and saved on this device.${cs}`;
      }
      return `Receiving ${this.pendingIncomingMeta?.name || this.remoteFileName || "file"} from ${this.peerDeviceLabel}…`;
    }

    if (this.modalMode === "sender-waiting") {
      if (this.sending && this.paused)
        return `Transfer paused at ${this.transferPercent}%. Tap Resume to continue or Cancel to abort.`;
      if (this.sending)
        return `Sending ${this.fileName} to ${this.peerDeviceLabel}. Keep this page open until the receiver confirms the save.`;
      return `${this.fileName || "File"} has been offered to the receiver. Waiting for them to tap Receive.`;
    }

    if (this.modalMode === "sender-complete")
      return `${this.fileName || "The file"} was saved by the receiver. Send another file or finish this session.`;

    if (this.modalMode === "receiver-complete") {
      const cs = this.checksumValid === true
        ? " ✅ File integrity verified."
        : this.checksumValid === false
        ? " ⚠️ Checksum mismatch — verify the file manually."
        : "";
      return `${this.remoteFileName || "The file"} is ready.${cs} Tap Save / Download to keep it on this device, then Finish.`;
    }

    return "";
  }

  // ─── pair link + QR ────────────────────────────────────────────────────────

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

      if (!qrApi?.toDataURL) throw new Error("qrcode module did not expose toDataURL");

      this.pairQrDataUrl = await qrApi.toDataURL(this.pairLink, {
        errorCorrectionLevel: "M",
        margin: 1,
        width: 320,
        color: { dark: "#0f172a", light: "#ffffff" },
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

  protected async sharePairLink(): Promise<void> {
    if (!this.pairLink) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Direct Device Share",
          text: "Open this link on the receiving device to join the transfer.",
          url: this.pairLink,
        });
        this.pushLog("Shared pair link.");
        return;
      } catch { /* fall through */ }
    }
    await this.copyPairLink();
  }

  protected sharePairLinkOnWhatsApp(): void {
    if (!this.pairLink) return;
    const text = encodeURIComponent(
      `Open this link on the receiving device to join my direct transfer: ${this.pairLink}`
    );
    window.open(`https://wa.me/?text=${text}`, "_blank", "noopener,noreferrer");
  }

  // ─── file picker ───────────────────────────────────────────────────────────

  protected triggerFilePicker(): void {
    this.filePicker?.nativeElement.click();
  }

  protected async onFilePicked(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement | null;
    const pickedFiles = Array.from(input?.files ?? []);
    const files = pickedFiles.slice(0, 30);
    const file = files[0] ?? null;

    this.selectedFile = file;
    this.fileQueue = files.slice(1);
    this.batchSendActive = files.length > 1;
    this.batchTotal = files.length;
    this.batchIndex = files.length > 0 ? 1 : 0;
    this.allSentFileNames = [];
    this.fileName = file?.name ?? "";
    this.fileSizeLabel = file ? this.formatBytes(file.size) : "";
    this.transferPercent = 0;
    this.bytesSent = 0;
    this.sendElapsedSec = 0;
    this.sendEtaSec = 0;
    this.sendSpeedBps = 0;
    this.pendingOutgoingMeta = null;
    this.autoSendAfterChannelReady = false;

    if (!file) return;

    if (pickedFiles.length > 30) {
      this.pushLog(`Selected ${pickedFiles.length} files. Only the first 30 will be sent.`);
    }

    this.transferStatus = files.length > 1
      ? `${files.length} files selected. Tap Send to start.`
      : `${file.name} selected. Tap Send to start.`;

    if (files.length > 1) {
      this.pushLog(`Selected ${files.length} files for batch sending.`);
    } else {
      this.pushLog(`Selected file: ${file.name} (${this.formatBytes(file.size)})`);
    }

    // Auto-start the send flow immediately — no separate "Send" tap needed.
    // startSecureSendFlow handles both "already connected → send now" and
    // "not connected yet → connect then auto-send when ready".
    if (this.senderView()) {
      void this.startSecureSendFlow();
    }
  }

  // ─── signaling ─────────────────────────────────────────────────────────────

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
    this.badgeState = "Discovering";

    try {
      this.ws = new WebSocket(url);

      this.ws.onopen = () => {
        this.signalState = "connected";
        this.badgeState = "Connecting";
        this.pushLog(`Connected to signaling server as ${role}.`);
        this.sendSignal({ type: "join", roomId: this.roomId.trim(), role });

        if (role === "receiver") {
          this.transferStatus = "Waiting for sender...";
        } else {
          this.transferStatus = this.autoSendAfterChannelReady && this.selectedFile
            ? "Connecting..."
            : this.pairStarted
            ? "Ready to connect the receiver."
            : "Ready.";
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

        if (payload.type === "error") {
          this.signalState = "error";
          this.badgeState = "Failed";
          this.transferStatus = payload.message;
          this.pushLog(`Signal error: ${payload.message}`);
          return;
        }

        if (payload.type === "joined") {
          this.pushLog(payload.message);
          return;
        }

        if (payload.type === "peer-joined") {
          this.pushLog(`Peer joined as ${payload.role}.`);
          if (this.senderView()) {
            this.transferStatus = this.selectedFile
              ? (this.autoSendAfterChannelReady ? "Connecting..." : "Receiver joined. Tap Send when ready.")
              : "Receiver joined. Choose files to send.";

            if (!this.channelReady() && !this.creatingOffer && (this.autoSendAfterChannelReady || !!this.selectedFile)) {
              await this.createOffer();
            }
          } else {
            this.transferStatus = "Waiting for sender...";
          }
          return;
        }

        if (payload.type === "peer-left") {
          this.pushLog(`Peer left (${payload.role}).`);
          this.badgeState = "Connecting";
          this.transferStatus = this.receiverView()
            ? "Sender disconnected. Waiting for a new sender…"
            : "Receiver disconnected. Show the QR again or wait for reconnect.";
          return;
        }

        if (payload.type === "offer") {
          this.receiverOfferText = payload.payload;
          this.pushLog("Offer received through signaling server.");
          if (this.receiverView()) {
            await this.createAnswerFromOffer(true);
          }
          return;
        }

        if (payload.type === "answer") {
          this.senderAnswerText = payload.payload;
          this.pushLog("Answer received through signaling server.");
          if (this.senderView()) {
            await this.applyAnswer(true);
          }
          return;
        }

        // ★ FIX: trickle ICE — apply or buffer
        if (payload.type === "ice-candidate") {
          if (!this.pc) {
            // store until peer connection exists
            if (payload.candidate) {
              this.pendingIceCandidates.push(payload.candidate);
            }
            return;
          }
          try {
            if (payload.candidate) {
              await this.pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
            } else {
              await this.pc.addIceCandidate(undefined); // end-of-candidates
            }
          } catch (e) {
            this.pushLog(`ICE add failed: ${this.errorMessage(e)}`);
          }
          return;
        }
      };

      this.ws.onerror = () => {
        this.signalState = "error";
        this.badgeState = "Failed";
        this.transferStatus = "Transfer failed";
        this.pushLog("Could not connect to signaling server.");
      };

      this.ws.onclose = () => {
        if (this.signalState !== "error") this.signalState = "disconnected";
        this.pushLog("Signaling socket closed.");
      };
    } catch (error) {
      this.signalState = "error";
      this.badgeState = "Failed";
      this.transferStatus = "Transfer failed";
      this.pushLog(`Failed to connect: ${this.errorMessage(error)}`);
    }
  }

  // ─── WebRTC offer / answer ──────────────────────────────────────────────────

  protected async createOffer(): Promise<void> {
    if (!this.selectedFile) {
      // No file yet — create the channel anyway so it's ready when file is picked
    }

    if (this.channelReady()) {
      this.transferStatus = this.selectedFile
        ? `${this.selectedFilesLabel()}. Tap Send when ready.`
        : "Ready.";
      return;
    }

    if (this.creatingOffer) return;
    this.creatingOffer = true;
    this.transferStatus = "Connecting...";

    if (this.ws?.readyState !== WebSocket.OPEN) {
      if (this.signalState !== "connected" && this.signalState !== "connecting") {
        await this.connectSignaling("sender");
      }
      const ready = await this.waitForSignalingReady();
      if (!ready) {
        this.creatingOffer = false;
        this.transferStatus = "Transfer failed";
        return;
      }
    }

    await this.ensurePeer("sender");
    if (!this.pc) {
      this.creatingOffer = false;
      return;
    }

    try {
      if (!this.dataChannel) {
        this.dataChannel = this.pc.createDataChannel("smartutilities-transfer", {
          ordered: true,
        });
        this.bindDataChannel(this.dataChannel);
      }

      const offer = await this.pc.createOffer();
      await this.pc.setLocalDescription(offer);
      await this.waitForIceGathering();

      this.senderOfferText = JSON.stringify(this.pc.localDescription);
      this.transferStatus = this.autoSendAfterChannelReady ? "Connecting..." : "Ready."; 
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
      this.transferStatus = "Transfer failed";
      this.pushLog(`Failed to create offer: ${this.errorMessage(error)}`);
    } finally {
      this.creatingOffer = false;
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
        // flush buffered ICE candidates
        await this.flushPendingIceCandidates();
      }

      const answer = await this.pc.createAnswer();
      await this.pc.setLocalDescription(answer);
      await this.waitForIceGathering();

      this.receiverAnswerText = JSON.stringify(this.pc.localDescription);
      this.transferStatus = "Waiting for sender...";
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
      this.transferStatus = "Transfer failed";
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
        await this.flushPendingIceCandidates();
      }
      this.transferStatus = this.autoSendAfterChannelReady ? "Connecting..." : "Ready."; 
      this.pushLog(auto ? "Answer applied automatically." : "Answer applied.");
    } catch (error) {
      this.transferStatus = "Transfer failed";
      this.pushLog(`Failed to apply answer: ${this.errorMessage(error)}`);
    }
  }

  // ─── file transfer ─────────────────────────────────────────────────────────

  protected async sendFile(): Promise<void> {
    if (!this.selectedFile) {
      this.transferStatus = "Choose files first.";
      return;
    }
    if (!this.dataChannel || this.dataChannel.readyState !== "open") {
      this.transferStatus = "Connecting...";
      return;
    }
    if (this.pendingOutgoingMeta || this.sending) return;

    const meta: TransferMeta = {
      type: "meta",
      name: this.selectedFile.name,
      size: this.selectedFile.size,
      mime: this.selectedFile.type || "application/octet-stream",
      sentAt: Date.now(),
      expiresAt: Date.now() + 10 * 60 * 1000,
      fromLabel: this.localDeviceLabel,
      fromIp: this.localDeviceIp,
      batchIndex: this.batchIndex,
      batchTotal: this.batchTotal,
    };

    this.pendingOutgoingMeta = meta;
    this.requestExpiresAt = meta.expiresAt;
    this.startValidityTicker();
    this.modalMode = "sender-waiting";
    this.modalOpen = true;
    this.peerSaveStatus = "Preparing transfer...";
    this.transferStatus = "Sending...";

    try {
      this.dataChannel.send(JSON.stringify(meta));
      this.pushLog(`Transfer offer sent for ${meta.name}.`);
    } catch (error) {
      this.pendingOutgoingMeta = null;
      this.modalOpen = false;
      this.modalMode = null;
      this.transferStatus = "Transfer failed";
      this.pushLog(`Failed to send transfer offer: ${this.errorMessage(error)}`);
    }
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
    this.checksumValid = null;
    this._receivedChecksum = "";
    this.receiverDownloadStatus = "Receiving file…";
    this.modalMode = "receiving";
    this.modalOpen = true;
    this.transferStatus = `Receiving ${this.pendingIncomingMeta.name} from ${this.peerDeviceLabel}…`;
    this.startReceiveMetrics(this.pendingIncomingMeta.size);

    this.sendChannelControl({
      type: "receiver-accepted",
      fileName: this.pendingIncomingMeta.name,
    });
    this.pushLog(`Receiver accepted ${this.pendingIncomingMeta.name}.`);
  }

  protected declineIncomingTransfer(): void {
    if (!this.pendingIncomingMeta) return;
    this.sendChannelControl({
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

  /** Pause the current send. */
  protected pauseTransfer(): void {
    this.paused = true;
    this.transferStatus = `Transfer paused at ${this.transferPercent}%.`;
    this.sendChannelControl({ type: "transfer-pause" });
    this.pushLog("Transfer paused by sender.");
  }

  /** Resume a paused send. */
  protected resumeTransfer(): void {
    this.paused = false;
    this.transferStatus = `Resuming transfer of ${this.fileName}…`;
    this.sendChannelControl({ type: "transfer-resume" });
    this.pushLog("Transfer resumed.");
  }

  /** Cancel the current send. */
  protected cancelTransfer(): void {
    this.cancelRequested = true;
    this.paused = false;
    this.sendChannelControl({ type: "transfer-cancel" });
    this.pushLog("Transfer cancelled by sender.");
    this.transferStatus = "Transfer cancelled.";
    this.modalOpen = false;
    this.modalMode = null;
    this.pendingOutgoingMeta = null;
    this.stopValidityTicker();
  }

  protected finishReceiverTransfer(): void {
    this.modalOpen = false;
    this.modalMode = null;
    this.pendingIncomingMeta = null;
    this.requestExpiresAt = 0;
    this.stopValidityTicker();
    this.remoteReady = false;
    this.receiverDownloaded = false;
    this.receivedBlob = null;
    this.checksumValid = null;
    this.receiverDownloadStatus = "Waiting for incoming file.";
    this.transferStatus =
      this.dataChannelState === "open"
        ? "Waiting for sender..."
        : "Waiting for sender...";
    this.wizardStep.set(2);
  }

  protected chooseNextFile(autoContinue = false): void {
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
    this.paused = false;
    this.cancelRequested = false;

    if (this.fileQueue.length > 0) {
      if (this.selectedFile) {
        this.allSentFileNames.push(this.selectedFile.name);
      }
      this.batchIndex++;
      const next = this.fileQueue.shift()!;
      this.selectedFile = next;
      this.fileName = next.name;
      this.fileSizeLabel = this.formatBytes(next.size);
      this.transferStatus = autoContinue ? "Sending..." : `Next file ready: ${next.name}`;
      return;
    }

    this.batchSendActive = false;
    this.allSentFileNames = [];
    this.batchIndex = 0;
    this.batchTotal = 0;
    this.selectedFile = null;
    this.fileName = "";
    this.fileSizeLabel = "";
    this.creatingOffer = false;
    this.autoSendAfterChannelReady = false;
    if (this.filePicker?.nativeElement) {
      this.filePicker.nativeElement.value = "";
    }
    this.transferStatus = "Choose files to continue.";
    this.wizardStep.set(2);
  }

  protected completeSenderSession(): void {
    this.sendChannelControl({ type: "sender-reset" });
    this.resetAll();
  }

  protected dismissModal(): void {
    this.modalOpen = false;
  }

  protected openTransferStep(): void {
    this.wizardStep.set(3);
  }

  // ─── display helpers ───────────────────────────────────────────────────────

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

  protected connectionBadge(): string {
    if (this.badgeState === "Failed") return "Transfer failed";
    if (this.remoteReady || this.transferPercent >= 100 || this.badgeState === "Complete") {
      return "Transfer complete";
    }
    if (this.sending || (this.pendingOutgoingMeta && this.senderView())) return "Sending...";
    if ((this.receivingPercent > 0 && !this.remoteReady) || this.badgeState === "Receiving") {
      return "Receiving...";
    }
    if (
      this.creatingOffer ||
      this.signalState === "connecting" ||
      this.badgeState === "Connecting" ||
      this.badgeState === "Discovering" ||
      (this.senderView() && !!this.selectedFile && !this.channelReady())
    ) {
      return "Connecting...";
    }
    if (this.channelReady()) return "Ready";
    return "Idle";
  }

  protected badgeCssClass(): string {
    const label = this.connectionBadge();
    switch (label) {
      case "Transfer complete":
        return "badge-complete";
      case "Transfer failed":
        return "badge-failed";
      case "Sending...":
        return "badge-sending";
      case "Receiving...":
        return "badge-receiving";
      case "Connecting...":
        return "badge-connecting";
      case "Ready":
        return "badge-local";
      default:
        return "badge-idle";
    }
  }

  protected async copy(text: string): Promise<void> {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    this.pushLog("Copied to clipboard.");
  }

  protected resetAll(): void {
    this.cleanupRealtime();
    this.stopQrScanner();
    this.stopSendMetrics();
    this.stopReceiveMetrics();
    this.stopValidityTicker();

    this.senderOfferText = "";
    this.receiverOfferText = "";
    this.senderAnswerText = "";
    this.receiverAnswerText = "";
    this.connectionState = "idle";
    this.iceState = "new";
    this.signalState = "disconnected";
    this.dataChannelState = "closed";
    this.badgeState = "Idle";
    this.transferStatus = "Start sender mode to generate a QR for the receiver.";
    this.peerSaveStatus = "Waiting for receiver action.";

    this.selectedFile = null;
    this.fileName = "";
    this.fileSizeLabel = "";
    this.fileQueue = [];
    this.batchIndex = 0;
    this.batchTotal = 0;
    this.allSentFileNames = [];
    this.creatingOffer = false;
    this.autoSendAfterChannelReady = false;
    this.batchSendActive = false;
    this.paused = false;
    this.cancelRequested = false;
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
    this.checksumValid = null;
    this._receivedChecksum = "";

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
    this.receiverDownloaded = false;
    this.expectedIncomingBytes = 0;
    this.incomingChunks = [];
    this.pendingIceCandidates = [];

    if (this.remoteDownloadUrl) {
      URL.revokeObjectURL(this.remoteDownloadUrl);
      this.remoteDownloadUrl = "";
    }

    this.peerDeviceLabel = "Waiting for other device";
    this.peerDeviceIp = "Not connected yet";
    this.remoteBatchTotal = 0;
    this.remoteBatchIndex = 0;
    this.totalReceivedInSession = 0;
    this.toasts = [];
    this.pushLog("Session reset.");
  }

  // ─── toast notifications ──────────────────────────────────────────────────

  protected pushToast(message: string, type: 'success' | 'info' | 'warn' = 'success'): void {
    const id = ++this.toastIdCounter;
    this.toasts = [...this.toasts, { id, message, type }];
    window.setTimeout(() => {
      this.toasts = this.toasts.filter(t => t.id !== id);
    }, 4000);
  }

  // ─── batch + network helpers ──────────────────────────────────────────────

  protected getFileExt(name: string): string {
    const ext = (name.split('.').pop() || '').toLowerCase();
    return ext.length > 5 ? ext.slice(0, 4) : ext || '?';
  }

  protected networkTypeLabel(): string {
    if (this.badgeState === 'Local Direct') return 'Local';
    if (this.badgeState === 'Internet Direct') return 'Internet';
    if (this.badgeState === 'Relay Fallback') return 'Relay';
    return '';
  }

  protected networkTypeCss(): string {
    if (this.badgeState === 'Local Direct') return 'net-local';
    if (this.badgeState === 'Internet Direct') return 'net-internet';
    if (this.badgeState === 'Relay Fallback') return 'net-relay';
    return '';
  }

  protected batchProgressLabel(): string {
    if (this.batchTotal <= 1) return '';
    return `${this.batchIndex} of ${this.batchTotal} files`;
  }

  protected overallBatchPercent(): number {
    if (!this.batchTotal || this.batchTotal <= 1) return this.transferPercent;
    const done = Math.max(0, this.batchIndex - 1);
    return Math.round(((done + this.transferPercent / 100) / this.batchTotal) * 100);
  }

  protected displayFileList(): Array<{ name: string; size: number; state: 'sent' | 'active' | 'queued' }> {
    const list: Array<{ name: string; size: number; state: 'sent' | 'active' | 'queued' }> = [];
    for (const name of this.allSentFileNames) {
      list.push({ name, size: 0, state: 'sent' });
    }
    if (this.selectedFile) {
      list.push({ name: this.selectedFile.name, size: this.selectedFile.size, state: 'active' });
    }
    for (const f of this.fileQueue) {
      list.push({ name: f.name, size: f.size, state: 'queued' });
    }
    return list;
  }

  // ─── private: peer connection ───────────────────────────────────────────────

  private updateViewportMode(): void {
    this.isCompactMobile = window.innerWidth <= 720;
  }

  private async initializeLocalProfile(): Promise<void> {
    this.localDeviceLabel = this.describeCurrentDevice();
    this.localDeviceIp = await this.detectLocalIp();
  }

  private async ensurePeer(role: ShareRole): Promise<void> {
    if (this.pc) return;

    this.pc = new RTCPeerConnection(this.rtcConfig);

    this.pc.onconnectionstatechange = () => {
      this.connectionState = this.pc?.connectionState ?? "unknown";
      this.pushLog(`Peer connection: ${this.connectionState}`);

      if (this.connectionState === "connected") {
        void this.updateBadgeFromStats();
      } else if (this.connectionState === "failed") {
        this.badgeState = "Failed";
      } else if (this.connectionState === "disconnected") {
        this.badgeState = "Connecting";
      }
    };

    this.pc.oniceconnectionstatechange = () => {
      this.iceState = this.pc?.iceConnectionState ?? "unknown";
    };

    // ★ FIX: send trickle ICE candidates via signaling
    this.pc.onicecandidate = (event) => {
      this.sendSignal({
        type: "ice-candidate",
        roomId: this.roomId.trim(),
        candidate: event.candidate ? event.candidate.toJSON() : null,
      });
    };

    if (role === "receiver") {
      this.pc.ondatachannel = (event) => {
        this.dataChannel = event.channel;
        this.bindDataChannel(event.channel);
      };
    }
  }

  private async updateBadgeFromStats(): Promise<void> {
    if (!this.pc) return;
    try {
      const stats = await this.pc.getStats();
      for (const [, report] of stats) {
        if (
          report.type === "candidate-pair" &&
          (report as any).state === "succeeded" &&
          (report as any).selected !== false
        ) {
          const local  = stats.get((report as any).localCandidateId);
          const remote = stats.get((report as any).remoteCandidateId);
          const localType  = (local as any)?.candidateType;
          const remoteType = (remote as any)?.candidateType;

          if (localType === "relay" || remoteType === "relay") {
            this.badgeState = "Relay Fallback";
          } else if (localType === "host" && remoteType === "host") {
            this.badgeState = "Local Direct";
          } else {
            this.badgeState = "Internet Direct";
          }
          return;
        }
      }
    } catch { /* stats not available */ }
  }

  private bindDataChannel(channel: RTCDataChannel): void {
    this.dataChannel = channel;
    channel.binaryType = "arraybuffer";

    channel.onopen = () => {
      this.dataChannelState = "open";
      this.wizardStep.set(3);
      this.transferStatus = this.senderView()
        ? this.autoSendAfterChannelReady && this.selectedFile
          ? "Connecting..."
          : this.selectedFile
          ? `${this.selectedFilesLabel()}. Tap Send when ready.`
          : "Choose files to send."
        : "Waiting for sender...";
      this.sendProfile();
      this.pushLog("Secure direct channel is ready.");

      if (this.senderView() && this.autoSendAfterChannelReady && this.selectedFile) {
        this.autoSendAfterChannelReady = false;
        this.openTransferStep();
        window.setTimeout(() => { void this.sendFile(); }, 180);
      }
    };

    channel.onclose = () => {
      this.dataChannelState = "closed";
      this.stopSendMetrics();
      this.stopReceiveMetrics();
      this.stopValidityTicker();
      this.transferStatus = "Connection closed.";
      this.pushLog("Data channel closed.");
    };

    channel.onerror = (e) => {
      this.dataChannelState = "error";
      this.badgeState = "Failed";
      this.transferStatus = "Transfer failed";
      this.pushLog(`Data channel error: ${(e as RTCErrorEvent)?.error?.message ?? "unknown"}`);
    };

    channel.onmessage = async (event) => {
      const data = event.data;

      // ── control / meta messages (string) ──
      if (typeof data === "string") {
        let parsed: TransferMeta | TransferDone | ChannelControlMessage | null = null;
        try { parsed = JSON.parse(data); } catch { return; }
        if (!parsed) return;

        if (parsed.type === "profile") {
          this.peerDeviceLabel = parsed.label || "Connected device";
          this.peerDeviceIp    = parsed.ip   || "Hidden by browser";
          this.pushLog(`Peer profile received: ${this.peerDeviceLabel}.`);
          return;
        }

        if (parsed.type === "receiver-ready") {
          this.transferStatus = "Ready.";
          this.pushLog("Receiver signalled ready.");
          return;
        }

        if (parsed.type === "receiver-accepted") {
          this.peerSaveStatus = "Transfer in progress.";
          this.transferStatus = "Sending...";
          this.badgeState = "Sending";
          void this.performFileTransfer();
          return;
        }

        if (parsed.type === "receiver-declined") {
          this.pendingOutgoingMeta = null;
          this.modalOpen = false;
          this.modalMode = null;
          this.requestExpiresAt = 0;
          this.stopValidityTicker();
          this.peerSaveStatus = "Receiver declined the file.";
          this.transferStatus =
            "Receiver declined the transfer. Choose another file or send again.";
          this.pushLog("Receiver declined the file.");
          return;
        }

        if (parsed.type === "receiver-finished") {
          this.pendingOutgoingMeta = null;
          this.requestExpiresAt = 0;
          this.stopValidityTicker();
          this.badgeState = "Complete";
          this.peerSaveStatus = "Transfer complete.";
          this.transferStatus = "Transfer complete";

          if (this.selectedFile) {
            this.pushHistory({ direction: "sent", name: this.selectedFile.name, size: this.selectedFile.size });
          }

          if (this.batchSendActive && this.fileQueue.length > 0) {
            this.chooseNextFile(true);
            window.setTimeout(() => { void this.startSecureSendFlow(); }, 180);
          } else {
            this.modalOpen = true;
            this.modalMode = "sender-complete";
          }

          this.pushLog("Receiver confirmed the save action.");
          return;
        }

        if (parsed.type === "sender-reset") {
          this.modalOpen = false;
          this.modalMode = null;
          this.pendingIncomingMeta = null;
          this.remoteReady = false;
          this.requestExpiresAt = 0;
          this.stopValidityTicker();
          if (this.totalReceivedInSession > 0) {
            this.pushToast(
              `✅ Session complete — ${this.totalReceivedInSession} file${this.totalReceivedInSession > 1 ? 's' : ''} saved`,
              'success'
            );
          }
          this.totalReceivedInSession = 0;
          this.remoteBatchTotal = 0;
          this.transferStatus = "Waiting for sender...";
          this.wizardStep.set(2);
          return;
        }

        if (parsed.type === "transfer-cancel") {
          this.stopReceiveMetrics();
          this.incomingChunks = [];
          this.bytesReceived = 0;
          this.receivingPercent = 0;
          this.pendingIncomingMeta = null;
          this.modalOpen = false;
          this.modalMode = null;
          this.transferStatus = "Transfer failed";
          this.pushLog("Transfer cancelled by sender.");
          return;
        }

        if (parsed.type === "transfer-pause") {
          this.transferStatus = "Transfer paused.";
          this.pushLog("Transfer paused by sender.");
          return;
        }

        if (parsed.type === "transfer-resume") {
          this.transferStatus = "Receiving...";
          this.pushLog("Transfer resumed by sender.");
          return;
        }

        if (parsed.type === "meta") {
          this.pendingIncomingMeta = parsed;
          this.requestExpiresAt   = parsed.expiresAt;
          this.validityNow        = Date.now();
          this.startValidityTicker();
          this.remoteFileName = parsed.name;
          this.remoteFileSize = parsed.size;
          this.remoteFileMime = parsed.mime;
          // Capture batch info from sender
          if (parsed.batchTotal) {
            this.remoteBatchTotal = parsed.batchTotal;
            this.remoteBatchIndex = parsed.batchIndex ?? 1;
          }
          this.wizardStep.set(3);

          // Auto-accept on ALL platforms — receiver intentionally joined this session
          this.transferStatus = `Receiving ${parsed.name}…`;
          this.pushLog(`Incoming file: ${parsed.name}. Auto-accepting.`);
          window.setTimeout(() => {
            if (this.pendingIncomingMeta?.name === parsed.name && !this.remoteReady) {
              this.acceptIncomingTransfer();
            }
          }, 80);
          return;
        }

        if (parsed.type === "done") {
          const blob = new Blob(this.incomingChunks, {
            type: this.remoteFileMime || "application/octet-stream",
          });
          this.receivedBlob = blob;

          this.stopReceiveMetrics();
          this.receivingPercent   = 100;
          this.receiveEtaSec      = 0;
          this.remoteReady        = true;
          this.receiverDownloaded = false;
          this.badgeState         = "Complete";

          if (this.remoteDownloadUrl) URL.revokeObjectURL(this.remoteDownloadUrl);
          this.remoteDownloadUrl = URL.createObjectURL(blob);

          // Checksum validation (non-blocking)
          if (parsed.checksum) {
            this._receivedChecksum = parsed.checksum;
            void this.validateChecksum(blob, parsed.checksum);
          }

          this.receiverDownloadStatus = "Saving…";
          this.transferStatus         = "Saving file…";
          this.pushLog(`Received ${this.remoteFileName}. Auto-saving to downloads.`);

          // Auto-save — no user tap needed
          void this.triggerAutoSave(blob, this.remoteFileName);
          return;
        }

        return; // unknown string message
      }

      // ── binary chunk ──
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
      this.badgeState = "Receiving";

      if (this.expectedIncomingBytes > 0) {
        this.receivingPercent = Math.min(
          100,
          Math.round((this.bytesReceived / this.expectedIncomingBytes) * 100)
        );

        if (this.receiveElapsedSec > 0) {
          this.receiveSpeedBps =
            this.bytesReceived / Math.max(this.receiveElapsedSec, 1);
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
    if (!this.selectedFile || !this.dataChannel || this.dataChannel.readyState !== "open") return;
    if (this.sending) return;

    this.sending         = true;
    this.paused          = false;
    this.cancelRequested = false;
    this.transferPercent = 0;
    this.bytesSent       = 0;
    this.startSendMetrics(this.selectedFile.size);
    this.modalMode = "sender-waiting";
    this.modalOpen = true;

    // Only compute checksum for small files; large files would load the entire
    // file into RAM as an ArrayBuffer concurrently with sending, which doubles
    // memory usage and crashes the browser tab for files over ~500 MB.
    const MAX_CHECKSUM_BYTES = 100 * 1024 * 1024; // 100 MB
    const checksumPromise = this.selectedFile.size <= MAX_CHECKSUM_BYTES
      ? this.computeChecksum(this.selectedFile)
      : Promise.resolve("");

    try {
      // Adaptive chunk & buffer: 1 MB / 4 MB on local LAN, 256 KB / 1 MB over internet
      const isLocal = this.badgeState === 'Local Direct';
      const chunkSize = isLocal ? 1024 * 1024 : 256 * 1024;
      this.dataChannel.bufferedAmountLowThreshold = isLocal ? 4 * 1024 * 1024 : 1 * 1024 * 1024;

      let offset = 0;
      while (offset < this.selectedFile.size && !this.destroyed && !this.cancelRequested) {
        // pause support
        while (this.paused && !this.cancelRequested && !this.destroyed) {
          await this.sleep(200);
        }
        if (this.cancelRequested || this.destroyed) break;

        const slice  = this.selectedFile.slice(offset, offset + chunkSize);
        const buffer = await slice.arrayBuffer();

        await this.waitForChannelDrain();
        if (this.cancelRequested || this.destroyed) break;

        this.dataChannel.send(buffer);
        offset        += buffer.byteLength;
        this.bytesSent = offset;
        this.transferPercent = Math.min(
          100,
          Math.round((offset / this.selectedFile.size) * 100)
        );

        if (this.sendElapsedSec > 0) {
          this.sendSpeedBps = this.bytesSent / Math.max(this.sendElapsedSec, 1);
          const remaining   = Math.max(this.selectedFile.size - this.bytesSent, 0);
          this.sendEtaSec   = this.sendSpeedBps > 0 ? remaining / this.sendSpeedBps : 0;
        }
      }

      if (!this.cancelRequested && !this.destroyed) {
        const checksum = await checksumPromise;
        const done: TransferDone = { type: "done", checksum };
        this.dataChannel.send(JSON.stringify(done));
        this.transferPercent = 100;
        this.sendEtaSec      = 0;
        this.stopSendMetrics();
        this.transferStatus  = "Sending...";
        this.peerSaveStatus  = "Waiting for receiver to finish saving.";
        this.pushLog("Binary transfer completed. Waiting for receiver confirmation.");
      }
    } catch (error) {
      this.stopSendMetrics();
      this.pendingOutgoingMeta = null;
      this.modalOpen  = false;
      this.modalMode  = null;
      this.badgeState = "Failed";
      this.transferStatus = "Transfer failed.";
      this.pushLog(`Transfer failed: ${this.errorMessage(error)}`);
    } finally {
      this.sending         = false;
      this.paused          = false;
      this.cancelRequested = false;
    }
  }

  // ─── auto-save (receiver, no user gesture required) ───────────────────────

  private async triggerAutoSave(blob: Blob, name: string): Promise<void> {
    const objectUrl = this.ensureRemoteDownloadUrl(blob);

    try {
      if (this.isIosLike()) {
        // iOS Safari: opening in a new tab is the closest we get to silent save
        window.open(objectUrl, '_blank', 'noopener,noreferrer');
      } else {
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = name;
        link.rel = 'noopener';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
    } catch (e) {
      window.open(objectUrl, '_blank', 'noopener,noreferrer');
      this.pushLog(`Auto-save fallback: ${this.errorMessage(e)}`);
    }

    this.totalReceivedInSession++;
    this.markReceiverDownloadComplete(`${name} auto-saved.`);

    // Per-file toast
    const batchSuffix = this.remoteBatchTotal > 1
      ? ` (${this.totalReceivedInSession}/${this.remoteBatchTotal})`
      : '';
    this.pushToast(`✅ ${name} saved${batchSuffix}`, 'success');

    // All-done toast when batch is complete
    if (this.remoteBatchTotal > 0 && this.totalReceivedInSession >= this.remoteBatchTotal) {
      window.setTimeout(() => {
        this.pushToast(`🎉 All ${this.remoteBatchTotal} file${this.remoteBatchTotal > 1 ? 's' : ''} saved!`, 'success');
      }, 600);
    }

    // Reset receive state so receiver is ready for the next file in batch
    window.setTimeout(() => { this.autoResetForNextFile(); }, 1000);
  }

  /** Reset receive-side state without navigating away (stays on step 3 for batch). */
  private autoResetForNextFile(): void {
    if (this.receivingPercent > 0 && this.receivingPercent < 100) return; // mid-receive — leave alone
    this.pendingIncomingMeta = null;
    this.requestExpiresAt = 0;
    this.stopValidityTicker();
    this.remoteReady = false;
    this.receiverDownloaded = false;
    this.receivedBlob = null;
    this.checksumValid = null;
    this.receivingPercent = 0;
    this.bytesReceived = 0;
    this.receiveElapsedSec = 0;
    this.receiveEtaSec = 0;
    this.receiveSpeedBps = 0;
    this.remoteBatchIndex = 0;
    this.receiverDownloadStatus = 'Waiting for next file…';
    this.transferStatus = this.dataChannelState === 'open'
      ? 'Waiting for sender…'
      : 'Waiting for sender…';
  }

  // ─── download ──────────────────────────────────────────────────────────────

  protected async downloadReceivedFile(): Promise<void> {
    if (!this.remoteFileName) return;

    const blob =
      this.receivedBlob ??
      (this.remoteDownloadUrl
        ? await fetch(this.remoteDownloadUrl).then((r) => r.blob()).catch(() => null)
        : null);

    if (!blob) {
      this.transferStatus = "Download file is not ready yet.";
      this.pushLog("Receiver download requested before blob was ready.");
      return;
    }

    const file = this.createDownloadableFile(blob, this.remoteFileName, this.remoteFileMime);

    // Try native share (best on mobile)
    try {
      if (this.canNativeShareFile(file)) {
        await navigator.share({ files: [file], title: this.remoteFileName });
        this.markReceiverDownloadComplete("Opened the phone save/share sheet.");
        return;
      }
    } catch (error) {
      this.pushLog(`Native share fallback: ${this.errorMessage(error)}`);
    }

    const objectUrl = this.ensureRemoteDownloadUrl(blob);

    // iOS: open in new tab (anchor download not supported)
    if (this.isIosLike()) {
      const opened = window.open(objectUrl, "_blank", "noopener,noreferrer");
      if (opened) {
        this.markReceiverDownloadComplete(
          "Opened file preview. Use Share or Save on your phone to keep the file."
        );
        return;
      }
    }

    // Standard anchor download
    try {
      const link = document.createElement("a");
      link.href     = objectUrl;
      link.download = this.remoteFileName;
      link.rel      = "noopener";
      link.target   = "_blank";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      this.markReceiverDownloadComplete("Download started.");
      return;
    } catch (error) {
      this.pushLog(`Anchor download failed: ${this.errorMessage(error)}`);
    }

    window.open(objectUrl, "_blank", "noopener,noreferrer");
    this.markReceiverDownloadComplete("Opened file in new tab. Use browser menu to save it.");
  }

  // ─── checksum ──────────────────────────────────────────────────────────────

  private async computeChecksum(file: File): Promise<string> {
    try {
      const buffer = await file.arrayBuffer();
      const hash   = await crypto.subtle.digest("SHA-256", buffer);
      return Array.from(new Uint8Array(hash))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    } catch {
      return "";
    }
  }

  private async validateChecksum(blob: Blob, expected: string): Promise<void> {
    if (!expected) return;
    // Skip validation for large blobs: blob.arrayBuffer() loads everything into RAM
    // and would double memory usage (chunks array already holds the full file data).
    const MAX_CHECKSUM_BYTES = 100 * 1024 * 1024; // 100 MB
    if (blob.size > MAX_CHECKSUM_BYTES) {
      this.checksumValid = null;
      return;
    }
    try {
      const buffer = await blob.arrayBuffer();
      const hash   = await crypto.subtle.digest("SHA-256", buffer);
      const hex    = Array.from(new Uint8Array(hash))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      this.checksumValid = hex === expected;
      this.pushLog(
        this.checksumValid
          ? "Checksum verified ✅"
          : `Checksum MISMATCH ⚠️ (expected ${expected.slice(0, 8)}…, got ${hex.slice(0, 8)}…)`
      );
    } catch {
      this.checksumValid = null;
    }
  }

  // ─── private helpers ───────────────────────────────────────────────────────

  private createDownloadableFile(blob: Blob, name: string, mime: string): File {
    try {
      return new File([blob], name, {
        type: mime || blob.type || "application/octet-stream",
        lastModified: Date.now(),
      });
    } catch {
      return blob as File;
    }
  }

  private canNativeShareFile(file: File): boolean {
    const nav = navigator as Navigator & { canShare?: (d?: ShareData) => boolean };
    if (!navigator.share || !file || typeof nav.canShare !== "function") return false;
    try { return nav.canShare({ files: [file] }); } catch { return false; }
  }

  private ensureRemoteDownloadUrl(blob: Blob): string {
    if (this.remoteDownloadUrl) return this.remoteDownloadUrl;
    this.remoteDownloadUrl = URL.createObjectURL(blob);
    return this.remoteDownloadUrl;
  }

  private isIosLike(): boolean {
    const ua = navigator.userAgent || "";
    // navigator.platform is deprecated; use maxTouchPoints + UA heuristic instead
    const touchMac =
      /Mac/i.test(ua) &&
      typeof navigator.maxTouchPoints === "number" &&
      navigator.maxTouchPoints > 1;
    return /iPad|iPhone|iPod/i.test(ua) || touchMac;
  }

  private markReceiverDownloadComplete(message: string): void {
    this.receiverDownloaded     = true;
    this.receiverDownloadStatus = "Saved / download started.";
    this.transferStatus         = "Transfer complete";

    this.pushHistory({
      direction: "received",
      name: this.remoteFileName,
      size: this.remoteFileSize,
      url:  this.remoteDownloadUrl || undefined,
    });

    this.sendChannelControl({
      type:     "receiver-finished",
      fileName: this.remoteFileName,
    });
  }

  private pushHistory(item: Omit<TransferHistoryItem, "when">): void {
    const exists = this.transferHistory.find(
      (e) =>
        e.direction === item.direction &&
        e.name === item.name &&
        e.size === item.size
    );
    if (exists) return;
    this.transferHistory = [
      {
        ...item,
        when: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      },
      ...this.transferHistory,
    ].slice(0, 8);
  }

  private sendProfile(): void {
    this.sendChannelControl({ type: "profile", label: this.localDeviceLabel, ip: this.localDeviceIp });
    // ★ tell sender the receiver's channel is open
    if (this.receiverView()) {
      this.sendChannelControl({ type: "receiver-ready" });
    }
  }

  private sendChannelControl(message: ChannelControlMessage): void {
    if (!this.dataChannel || this.dataChannel.readyState !== "open") return;
    try { this.dataChannel.send(JSON.stringify(message)); }
    catch (error) { this.pushLog(`Control message failed: ${this.errorMessage(error)}`); }
  }

  private async flushPendingIceCandidates(): Promise<void> {
    if (!this.pc || this.pendingIceCandidates.length === 0) return;
    const candidates = [...this.pendingIceCandidates];
    this.pendingIceCandidates = [];
    for (const c of candidates) {
      try { await this.pc.addIceCandidate(new RTCIceCandidate(c)); } catch (_) {}
    }
  }

  private async waitForSignalingReady(timeoutMs = 8000): Promise<boolean> {
    const startedAt = Date.now();
    while (Date.now() - startedAt < timeoutMs) {
      if (this.ws?.readyState === WebSocket.OPEN && this.signalState === "connected") return true;
      await this.sleep(120);
    }
    return this.ws?.readyState === WebSocket.OPEN && this.signalState === "connected";
  }

  private async waitForIceGathering(): Promise<void> {
    const pc = this.pc;
    if (!pc || pc.iceGatheringState === "complete") return;
    await new Promise<void>((resolve) => {
      const check = () => {
        if (pc.iceGatheringState === "complete") {
          pc.removeEventListener("icegatheringstatechange", check);
          resolve();
        }
      };
      pc.addEventListener("icegatheringstatechange", check);
      setTimeout(() => { pc.removeEventListener("icegatheringstatechange", check); resolve(); }, 8000);
    });
  }

  private async waitForChannelDrain(): Promise<void> {
    const channel = this.dataChannel;
    if (!channel) return;
    const drainAt = this.badgeState === 'Local Direct' ? 8 * 1024 * 1024 : 4 * 1024 * 1024;
    if (channel.bufferedAmount < drainAt) return;
    await new Promise<void>((resolve) => {
      let resolved = false;
      const finish = () => {
        if (resolved) return;
        resolved = true;
        channel.removeEventListener("bufferedamountlow", onLow);
        resolve();
      };
      const onLow = () => finish();
      channel.addEventListener("bufferedamountlow", onLow);
      // Timeout: prevent hanging forever if bufferedamountlow never fires
      // (channel error, slow connection, or connection drop during large transfer)
      setTimeout(finish, 30000);
    });
  }

  // ─── metrics ───────────────────────────────────────────────────────────────

  private startSendMetrics(totalBytes: number): void {
    this.stopSendMetrics();
    this.sendElapsedSec = 0;
    this.sendEtaSec     = 0;
    this.sendSpeedBps   = 0;
    this.sendStartedAt  = Date.now();

    this.sendTimer = window.setInterval(() => {
      this.sendElapsedSec = Math.max(1, Math.round((Date.now() - this.sendStartedAt) / 1000));
      if (this.bytesSent > 0) {
        this.sendSpeedBps = this.bytesSent / Math.max(this.sendElapsedSec, 1);
        const remaining   = Math.max(totalBytes - this.bytesSent, 0);
        this.sendEtaSec   = this.sendSpeedBps > 0 ? remaining / this.sendSpeedBps : 0;
      }
    }, 1000);
  }

  private stopSendMetrics(): void {
    if (this.sendTimer !== null) { window.clearInterval(this.sendTimer); this.sendTimer = null; }
  }

  private startReceiveMetrics(totalBytes: number): void {
    this.stopReceiveMetrics();
    this.receiveElapsedSec = 0;
    this.receiveEtaSec     = 0;
    this.receiveSpeedBps   = 0;
    this.receiveStartedAt  = Date.now();

    this.receiveTimer = window.setInterval(() => {
      this.receiveElapsedSec = Math.max(1, Math.round((Date.now() - this.receiveStartedAt) / 1000));
      if (this.bytesReceived > 0) {
        this.receiveSpeedBps = this.bytesReceived / Math.max(this.receiveElapsedSec, 1);
        const remaining       = Math.max(totalBytes - this.bytesReceived, 0);
        this.receiveEtaSec    = this.receiveSpeedBps > 0 ? remaining / this.receiveSpeedBps : 0;
      }
    }, 1000);
  }

  private stopReceiveMetrics(): void {
    if (this.receiveTimer !== null) { window.clearInterval(this.receiveTimer); this.receiveTimer = null; }
  }

  private startValidityTicker(): void {
    this.stopValidityTicker();
    this.validityNow = Date.now();

    this.validityTimer = window.setInterval(() => {
      this.validityNow = Date.now();
      if (this.requestExpiresAt && this.validityNow > this.requestExpiresAt) {
        this.stopValidityTicker();
        if (this.pendingIncomingMeta && this.modalMode === "incoming-request") {
          this.transferStatus = "The incoming file request expired. Ask the sender to send it again.";
          this.modalOpen = false;
          this.modalMode = null;
          this.pendingIncomingMeta = null;
        }
        if (this.pendingOutgoingMeta && !this.sending) {
          this.pendingOutgoingMeta = null;
          this.modalOpen = false;
          this.modalMode = null;
          this.transferStatus  = "The file request expired before the receiver accepted it.";
          this.peerSaveStatus  = "Receiver did not accept before expiry.";
        }
      }
    }, 1000);
  }

  private stopValidityTicker(): void {
    if (this.validityTimer !== null) { window.clearInterval(this.validityTimer); this.validityTimer = null; }
  }

  private isRequestExpired(): boolean {
    return !!this.requestExpiresAt && Date.now() > this.requestExpiresAt;
  }

  private beginQrDetectionLoop(video: HTMLVideoElement): void {
    const BarcodeDetectorCtor = (window as any).BarcodeDetector;
    if (!BarcodeDetectorCtor) {
      this.scanError = "QR scanning is not supported on this browser. Enter the code instead.";
      this.stopQrScanner();
      return;
    }

    const detector = new BarcodeDetectorCtor({ formats: ["qr_code"] });
    if (this.scannerTimer !== null) {
      window.clearInterval(this.scannerTimer);
    }

    this.scannerTimer = window.setInterval(async () => {
      if (!this.scanningQr || video.readyState < 2) return;
      try {
        const codes = await detector.detect(video);
        const rawValue = codes?.[0]?.rawValue;
        if (!rawValue) return;

        this.receiveCodeInput = rawValue;
        this.stopQrScanner();
        await this.joinWithReceiveCode();
      } catch {
        // keep scanning silently
      }
    }, 500);
  }

  private parseReceiveCode(input: string): { roomId: string; signalUrl?: string } {
    const trimmed = input.trim();

    try {
      const url = new URL(trimmed);
      return {
        roomId: (url.searchParams.get("room") || "").trim().toUpperCase(),
        signalUrl: (url.searchParams.get("signal") || "").trim() || undefined,
      };
    } catch {
      // continue with plain room code parsing
    }

    const normalized = trimmed.toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    return { roomId: normalized };
  }

  // ─── signaling helpers ─────────────────────────────────────────────────────

  private sendSignal(msg: SignalEnvelope): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private closeSocket(): void {
    if (this.ws) { this.ws.close(); this.ws = null; }
  }

  private cleanupRealtime(): void {
    this.closeSocket();
    if (this.dataChannel) { this.dataChannel.close(); this.dataChannel = null; }
    if (this.pc)          { this.pc.close();           this.pc = null; }
    this.pendingIceCandidates = [];
  }

  private restoreFromQuery(): void {
    const url    = new URL(window.location.href);
    const room   = url.searchParams.get("room");
    const signal = url.searchParams.get("signal");
    const role   = url.searchParams.get("role");

    if (room)             this.roomId       = room;
    if (signal)           this.signalingUrl = signal;
    if (role === "receiver") {
      this.role.set("receiver");
      this.receiverJoinSubmitted = true;
      this.wizardStep.set(2);
    }
  }

  private pushLog(message: string): void {
    const now = new Date().toLocaleTimeString([], {
      hour: "2-digit", minute: "2-digit", second: "2-digit",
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

  private formatBytes(bytes: number): string {
    if (!bytes) return "0 B";
    const units = ["B", "KB", "MB", "GB", "TB"];
    let size = bytes, unit = 0;
    while (size >= 1024 && unit < units.length - 1) { size /= 1024; unit++; }
    return `${size.toFixed(size >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`;
  }

  private formatDuration(totalSeconds: number): string {
    if (!isFinite(totalSeconds) || totalSeconds <= 0) return "0 sec";
    const seconds = Math.ceil(totalSeconds);
    const mins    = Math.floor(seconds / 60);
    const secs    = seconds % 60;
    if (mins <= 0) return `${secs} sec`;
    return `${mins}m ${secs}s`;
  }

  private formatClock(timestamp: number): string {
    return new Date(timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : "Unknown error";
  }

  private describeCurrentDevice(): string {
    const ua       = navigator.userAgent;
    const isMobile = /Android|iPhone|iPad|iPod/i.test(ua);
    let browser = "Browser";
    if (/Edg\//.test(ua))                              browser = "Edge";
    else if (/Chrome\//.test(ua))                      browser = "Chrome";
    else if (/Safari\//.test(ua) && !/Chrome/.test(ua)) browser = "Safari";
    else if (/Firefox\//.test(ua))                     browser = "Firefox";
    let os = "Unknown OS";
    if (/Windows/i.test(ua))          os = "Windows";
    else if (/Mac OS X/i.test(ua))    os = "macOS";
    else if (/Android/i.test(ua))     os = "Android";
    else if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
    else if (/Linux/i.test(ua))       os = "Linux";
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
          const match = event.candidate?.candidate?.match(/([0-9]{1,3}(?:\.[0-9]{1,3}){3})/);
          if (match?.[1]) finish(match[1]);
        };
        probe.createOffer()
          .then((offer) => probe.setLocalDescription(offer))
          .catch(() => finish("Hidden by browser"));
        window.setTimeout(() => finish("Hidden by browser"), 1500);
      });
    } catch {
      return "Hidden by browser";
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }
}
