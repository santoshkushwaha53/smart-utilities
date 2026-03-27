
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
type SignalEnvelope =
  | { type: "join"; roomId: string; role: ShareRole }
  | { type: "offer"; roomId: string; payload: string }
  | { type: "answer"; roomId: string; payload: string }
  | { type: "status"; message: string };

type DeviceInfo = {
  label: string;
  browser: string;
  platform: string;
  deviceType: string;
  ip: string;
  role: ShareRole;
};

type FileOfferMessage = {
  type: "file-offer";
  fileName: string;
  fileSize: number;
  fileMime: string;
  expiresAt: number;
  maxDownloads: number;
  fileIndex: number;
  totalFiles: number;
};

type ProfileMessage = {
  type: "profile";
  device: DeviceInfo;
};

type FileAcceptMessage = {
  type: "file-accept";
  fileName: string;
};

type FileDeclineMessage = {
  type: "file-decline";
  fileName?: string;
};

type FileSavedMessage = {
  type: "file-saved";
  fileName: string;
};

type SessionResetMessage = {
  type: "session-reset";
};

type MetaMessage = {
  type: "meta";
  name: string;
  size: number;
  mime: string;
  expiresAt: number;
  maxDownloads: number;
  fileIndex: number;
  totalFiles: number;
};

type DoneMessage = {
  type: "done";
};

type ChannelMessage =
  | ProfileMessage
  | FileOfferMessage
  | FileAcceptMessage
  | FileDeclineMessage
  | FileSavedMessage
  | SessionResetMessage
  | MetaMessage
  | DoneMessage;

type HistoryItem = {
  direction: "sent" | "received";
  name: string;
  size: number;
  mime: string;
  when: string;
  url?: string;
};

type ModalMode =
  | "incoming-offer"
  | "receiving"
  | "sender-wait"
  | "sender-complete"
  | "receiver-complete"
  | null;

@Component({
  selector: "app-local-share-page",
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: "./local-share.page.html",
  styleUrl: "./local-share.page.scss",
})
export class LocalSharePage implements OnInit, OnDestroy {
  @ViewChild("filePicker") filePicker?: ElementRef<HTMLInputElement>;

  protected readonly role = signal<ShareRole>("sender");
  protected readonly wizardStep = signal<WizardStep>(1);
  protected readonly logs = signal<string[]>([
    "Ready. Files stay direct device-to-device in the browser.",
  ]);

  private readonly localSignalUrl = "ws://localhost:8787";
  private readonly prodSignalUrl =
    "wss://smartutilitiesai-signal-server.onrender.com";

  private readonly rtcConfig: RTCConfiguration = {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
    ],
  };

  roomId = this.createRoomId();
  signalingUrl = this.getDefaultSignalingUrl();
  pairLink = "";
  pairQrDataUrl = "";
  qrError = "";
  pairStarted = false;

  selectedFiles: File[] = [];
  currentFileIndex = 0;
  selectedCount = 0;
  fileName = "";
  fileSizeLabel = "";

  expiryMinutes = 10;
  maxDownloads = 1;

  connectionState = "idle";
  signalState = "disconnected";
  dataChannelState = "closed";

  transferStatus = "Tap Send from this device to begin.";
  transferPercent = 0;
  receivingPercent = 0;
  bytesSent = 0;
  bytesReceived = 0;
  sendElapsedSec = 0;
  receiveElapsedSec = 0;
  sendEtaSec = 0;
  receiveEtaSec = 0;
  sendSpeedBps = 0;
  receiveSpeedBps = 0;

  peerSaveStatus = "Waiting for receiver action.";
  receiverDownloadStatus = "Waiting for incoming file.";

  transferExpiresAt = 0;
  currentDownloadCount = 0;

  remoteFileName = "";
  remoteFileSize = 0;
  remoteFileMime = "application/octet-stream";
  remoteDownloadUrl = "";
  remoteReady = false;

  localDevice: DeviceInfo = {
    label: "This device",
    browser: "Browser",
    platform: "Unknown OS",
    deviceType: "Desktop",
    ip: "Detecting…",
    role: "sender",
  };

  peerDevice: DeviceInfo | null = null;

  modalOpen = false;
  modalMode: ModalMode = null;

  transferHistory: HistoryItem[] = [];

  private pc: RTCPeerConnection | null = null;
  private dataChannel: RTCDataChannel | null = null;
  private ws: WebSocket | null = null;
  private destroyed = false;
  private sending = false;
  private incomingChunks: Uint8Array[] = [];
  private expectedIncomingBytes = 0;
  protected pendingIncomingOffer: FileOfferMessage | null = null;
  private lastReceivedBlob: Blob | null = null;

  private sendStartedAt = 0;
  private receiveStartedAt = 0;
  private sendTimer: number | null = null;
  private receiveTimer: number | null = null;
  private validityTimer: number | null = null;
  private fileSelectionTimer: number | null = null;

  async ngOnInit(): Promise<void> {
    this.restoreFromQuery();
    this.initializeLocalDevice();
    await this.refreshPairLink();

    if (this.role() === "receiver") {
      this.pairStarted = true;
      this.wizardStep.set(2);
      this.transferStatus = "Receiver opened from QR. Waiting for sender file offer…";
      await this.connectSignaling("receiver");
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.stopSendMetrics();
    this.stopReceiveMetrics();
    this.stopValidityTicker();
    this.stopFileSelectionTimer();
    this.cleanupRealtime();
    this.revokePreviewUrls();
    if (this.remoteDownloadUrl) {
      URL.revokeObjectURL(this.remoteDownloadUrl);
    }
  }

  protected async startSenderFlow(): Promise<void> {
    this.resetStateKeepRole(false);
    this.role.set("sender");
    this.localDevice.role = "sender";
    this.pairStarted = true;
    this.wizardStep.set(1);
    this.transferStatus = "QR ready. Let the receiver scan it or share the link.";
    await this.refreshPairLink();
    await this.connectSignaling("sender");
    this.startFileSelectionTimer();
  }

  protected connectionBadge(): string {
    if (this.dataChannelState === "open") return "Connected";
    if (this.signalState === "connected") return "Waiting for receiver";
    if (this.signalState === "connecting") return "Connecting";
    return "Not connected";
  }

  protected peerSummary(): string {
    if (!this.peerDevice) return "No receiver connected yet";
    return `${this.peerDevice.label} • ${this.peerDevice.ip}`;
  }

  protected selectedSummary(): string {
    if (!this.selectedCount) return "No files selected yet";
    if (this.selectedCount === 1) {
      return `${this.fileName} • ${this.fileSizeLabel}`;
    }
    return `${this.selectedCount} files selected • current ${this.currentFileIndex + 1}/${this.selectedCount}`;
  }

  protected remainingFilesCount(): number {
    return Math.max(this.selectedCount - this.currentFileIndex - 1, 0);
  }

  protected hasSelection(): boolean {
    return this.selectedCount > 0;
  }

  protected canSendNow(): boolean {
    return (
      this.senderView() &&
      this.dataChannel?.readyState === "open" &&
      !!this.currentQueuedFile() &&
      !this.sending
    );
  }

  protected senderView(): boolean {
    return this.role() === "sender";
  }

  protected receiverView(): boolean {
    return this.role() === "receiver";
  }

  protected sendElapsedLabel(): string {
    return this.sendElapsedSec > 0 ? this.formatDuration(this.sendElapsedSec) : "0 sec";
  }

  protected receiveElapsedLabel(): string {
    return this.receiveElapsedSec > 0 ? this.formatDuration(this.receiveElapsedSec) : "0 sec";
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


  protected humanBytes(bytes: number): string {
    return this.formatBytes(bytes);
  }

  protected validityLabel(): string {
    if (!this.transferExpiresAt) return "Not started";
    const remaining = this.transferExpiresAt - Date.now();
    if (remaining <= 0) return "Expired";
    const expires = new Date(this.transferExpiresAt).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    return `Valid until ${expires} (${this.formatDuration(Math.ceil(remaining / 1000))} left)`;
  }

  protected modalTitle(): string {
    switch (this.modalMode) {
      case "incoming-offer":
        return "File received";
      case "receiving":
        return "Receiving file";
      case "sender-wait":
        return "Waiting for receiver";
      case "sender-complete":
        return "Receiver saved the file";
      case "receiver-complete":
        return "Transfer complete";
      default:
        return "Transfer";
    }
  }

  protected modalText(): string {
    switch (this.modalMode) {
      case "incoming-offer":
        return `${this.pendingIncomingOffer?.fileName || "A file"} is ready to be received on this device.`;
      case "receiving":
        return this.remoteFileName
          ? `Receiving ${this.remoteFileName} from ${this.peerDevice?.label || "sender"}…`
          : "Receiving file…";
      case "sender-wait":
        return `${this.fileName || "File"} has been delivered to the receiver browser. Waiting for the receiver to save it.`;
      case "sender-complete":
        return this.remainingFilesCount() > 0
          ? "The receiver saved the current file. Send the next file or complete this session."
          : "The receiver saved the file. Complete the session or choose more files.";
      case "receiver-complete":
        return "The file was saved on this device. You can wait for the next file or complete the session.";
      default:
        return "";
    }
  }

  protected historyHasPreview(item: HistoryItem): boolean {
    return !!item.url && item.mime.startsWith("image/");
  }

  protected triggerFilePicker(): void {
    this.filePicker?.nativeElement.click();
  }

  protected async onFilePicked(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement | null;
    const files = Array.from(input?.files || []);
    if (!files.length) return;

    this.stopFileSelectionTimer();

    this.selectedFiles = files;
    this.selectedCount = files.length;
    this.currentFileIndex = 0;
    this.applyCurrentFileSummary();
    this.transferPercent = 0;
    this.bytesSent = 0;
    this.sendElapsedSec = 0;
    this.sendEtaSec = 0;
    this.sendSpeedBps = 0;
    this.transferStatus = `${this.selectedSummary()} ready. Creating the secure channel…`;
    this.pushLog(`${files.length} file(s) selected.`);

    if (this.signalState !== "connected") {
      await this.connectSignaling("sender");
    }

    if (this.dataChannelState !== "open") {
      await this.createOffer();
    }

    if (this.dataChannelState === "open") {
      this.transferStatus = `${this.selectedSummary()} ready. Tap transfer to start.`;
      this.wizardStep.set(3);
    } else {
      this.transferStatus = `${this.selectedSummary()} selected. Waiting for receiver connection…`;
      this.wizardStep.set(2);
    }

    if (input) {
      input.value = "";
    }
  }

  protected async refreshPairLink(): Promise<void> {
    const room = (this.roomId || "").trim() || this.createRoomId();
    this.roomId = room;

    const url = new URL(window.location.href);
    url.searchParams.set("room", room);
    url.searchParams.set("role", "receiver");
    url.searchParams.set("mode", "signaling");

    const signal = (this.signalingUrl || "").trim();
    if (signal) {
      url.searchParams.set("signal", signal);
    } else {
      url.searchParams.delete("signal");
    }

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
        color: { dark: "#0f172a", light: "#ffffff" },
      });

      this.pushLog("QR pair code generated.");
    } catch (error) {
      this.qrError =
        error instanceof Error ? error.message : "Unknown QR generation error";
      this.pushLog(`QR generation failed: ${this.qrError}`);
    }
  }

  protected async copyPairLink(): Promise<void> {
    if (!this.pairLink) return;
    await navigator.clipboard.writeText(this.pairLink);
    this.pushLog("Pair link copied.");
  }

  protected async sharePairLink(): Promise<void> {
    if (!this.pairLink) return;
    const nav = navigator as Navigator & {
      share?: (data: { title?: string; text?: string; url?: string }) => Promise<void>;
    };

    if (nav.share) {
      await nav.share({
        title: "Direct Device Share",
        text: "Open this on the receiver device to join the local share session.",
        url: this.pairLink,
      });
      return;
    }

    await this.copyPairLink();
  }

  protected shareViaWhatsApp(): void {
    if (!this.pairLink) return;
    const text = encodeURIComponent(
      `Open this on the receiver device to join the local share session: ${this.pairLink}`
    );
    window.open(`https://wa.me/?text=${text}`, "_blank", "noopener,noreferrer");
  }

  protected async createOffer(): Promise<void> {
    if (!this.currentQueuedFile()) {
      this.transferStatus = "Choose files first.";
      return;
    }

    await this.ensurePeer("sender");
    if (!this.pc) return;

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

      const payload = JSON.stringify(this.pc.localDescription);
      this.transferStatus = "Secure channel request created. Waiting for receiver…";
      this.pushLog("Offer created.");

      if (this.ws?.readyState === WebSocket.OPEN) {
        this.sendSignal({
          type: "offer",
          roomId: this.roomId.trim(),
          payload,
        });
        this.pushLog("Offer sent to signaling server.");
      }
    } catch (error) {
      this.transferStatus = "Failed to create secure channel.";
      this.pushLog(`Failed to create offer: ${this.errorMessage(error)}`);
    }
  }

  private async createAnswerFromOffer(offerText: string): Promise<void> {
    await this.ensurePeer("receiver");
    if (!this.pc) return;

    try {
      const remote = JSON.parse(offerText);
      if (!this.pc.currentRemoteDescription) {
        await this.pc.setRemoteDescription(new RTCSessionDescription(remote));
      }

      const answer = await this.pc.createAnswer();
      await this.pc.setLocalDescription(answer);
      await this.waitForIceGathering();

      const payload = JSON.stringify(this.pc.localDescription);
      this.transferStatus = "Receiver is ready. Waiting for direct channel…";
      this.pushLog("Receiver answer created.");

      if (this.ws?.readyState === WebSocket.OPEN) {
        this.sendSignal({
          type: "answer",
          roomId: this.roomId.trim(),
          payload,
        });
        this.pushLog("Answer sent to signaling server.");
      }
    } catch (error) {
      this.transferStatus = "Failed to create receiver answer.";
      this.pushLog(`Failed to create answer: ${this.errorMessage(error)}`);
    }
  }

  private async applyAnswer(answerText: string): Promise<void> {
    if (!this.pc) {
      this.pushLog("Create an offer first.");
      return;
    }

    try {
      const answer = JSON.parse(answerText);
      if (!this.pc.currentRemoteDescription) {
        await this.pc.setRemoteDescription(new RTCSessionDescription(answer));
      }
      this.transferStatus = this.hasSelection()
        ? `${this.selectedSummary()} ready. Tap transfer to start.`
        : "Secure direct channel ready.";
      this.pushLog("Answer applied.");
    } catch (error) {
      this.transferStatus = "Failed to apply receiver answer.";
      this.pushLog(`Failed to apply answer: ${this.errorMessage(error)}`);
    }
  }

  protected async sendCurrentOffer(): Promise<void> {
    const file = this.currentQueuedFile();
    if (!file) {
      this.transferStatus = "Choose files first.";
      return;
    }

    if (this.dataChannel?.readyState !== "open") {
      this.transferStatus = "Waiting for the secure direct channel…";
      return;
    }

    this.transferExpiresAt = Date.now() + this.expiryMinutes * 60 * 1000;
    this.currentDownloadCount = 0;
    this.remoteReady = false;

    const offer: FileOfferMessage = {
      type: "file-offer",
      fileName: file.name,
      fileSize: file.size,
      fileMime: file.type || "application/octet-stream",
      expiresAt: this.transferExpiresAt,
      maxDownloads: Math.max(1, this.maxDownloads || 1),
      fileIndex: this.currentFileIndex + 1,
      totalFiles: this.selectedCount,
    };

    this.modalMode = "sender-wait";
    this.modalOpen = true;
    this.peerSaveStatus = "Waiting for receiver to accept.";
    this.transferStatus = `Waiting for the receiver to accept ${file.name}…`;
    this.startValidityTicker(this.transferExpiresAt);
    this.sendChannelJson(offer);
    this.pushLog(`File offer sent for ${file.name}.`);
  }

  protected acceptIncomingFile(): void {
    if (!this.pendingIncomingOffer) return;

    if (Date.now() > this.pendingIncomingOffer.expiresAt) {
      this.receiverDownloadStatus = "Download request expired.";
      this.transferStatus = "The sender offer expired. Ask the sender to send again.";
      this.sendChannelJson({
        type: "file-decline",
        fileName: this.pendingIncomingOffer.fileName,
      } satisfies FileDeclineMessage);
      this.modalOpen = false;
      this.modalMode = null;
      return;
    }

    this.currentDownloadCount = 0;
    this.remoteFileName = this.pendingIncomingOffer.fileName;
    this.remoteFileSize = this.pendingIncomingOffer.fileSize;
    this.remoteFileMime = this.pendingIncomingOffer.fileMime;
    this.transferExpiresAt = this.pendingIncomingOffer.expiresAt;
    this.expectedIncomingBytes = this.pendingIncomingOffer.fileSize;
    this.incomingChunks = [];
    this.bytesReceived = 0;
    this.receivingPercent = 0;
    this.remoteReady = false;
    this.receiverDownloadStatus = "Receiving on this device…";
    this.modalMode = "receiving";
    this.modalOpen = true;
    this.startValidityTicker(this.transferExpiresAt);
    this.startReceiveMetrics(this.remoteFileSize);
    this.sendChannelJson({
      type: "file-accept",
      fileName: this.pendingIncomingOffer.fileName,
    } satisfies FileAcceptMessage);
    this.transferStatus = `Receiving ${this.pendingIncomingOffer.fileName}…`;
    this.pushLog(`Receiver accepted ${this.pendingIncomingOffer.fileName}.`);
  }

  protected declineIncomingFile(): void {
    if (!this.pendingIncomingOffer) return;

    this.sendChannelJson({
      type: "file-decline",
      fileName: this.pendingIncomingOffer.fileName,
    } satisfies FileDeclineMessage);
    this.modalOpen = false;
    this.modalMode = null;
    this.transferStatus = "Incoming file declined.";
    this.pendingIncomingOffer = null;
    this.pushLog("Incoming file declined.");
  }

  protected saveReceivedFile(): void {
    if (!this.remoteReady || !this.lastReceivedBlob || !this.remoteFileName) return;

    if (Date.now() > this.transferExpiresAt) {
      this.receiverDownloadStatus = "Download expired.";
      this.transferStatus = "The download link expired. Ask the sender to send the file again.";
      return;
    }

    if (this.currentDownloadCount >= Math.max(1, this.maxDownloads || 1)) {
      this.receiverDownloadStatus = "Download limit reached.";
      return;
    }

    const previewUrl = URL.createObjectURL(this.lastReceivedBlob);

    const link = document.createElement("a");
    link.href = previewUrl;
    link.download = this.remoteFileName;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    this.currentDownloadCount += 1;
    this.receiverDownloadStatus = "File saved on this device.";
    this.transferStatus = `${this.remoteFileName} saved successfully.`;
    this.transferHistory.unshift({
      direction: "received",
      name: this.remoteFileName,
      size: this.remoteFileSize,
      mime: this.remoteFileMime,
      when: this.nowLabel(),
      url: previewUrl,
    });
    this.transferHistory = this.transferHistory.slice(0, 8);
    this.modalMode = "receiver-complete";
    this.modalOpen = true;

    this.sendChannelJson({
      type: "file-saved",
      fileName: this.remoteFileName,
    } satisfies FileSavedMessage);

    this.pushLog(`Receiver saved ${this.remoteFileName}.`);
  }

  protected waitForNextFile(): void {
    this.modalOpen = false;
    this.modalMode = null;
    this.remoteReady = false;
    this.lastReceivedBlob = null;
    this.remoteDownloadUrl = "";
    this.transferStatus = "Waiting for the next file from sender…";
  }

  protected async sendNextOrBrowse(): Promise<void> {
    if (this.remainingFilesCount() > 0) {
      this.currentFileIndex += 1;
      this.applyCurrentFileSummary();
      this.transferPercent = 0;
      this.bytesSent = 0;
      this.sendElapsedSec = 0;
      this.sendEtaSec = 0;
      this.sendSpeedBps = 0;
      this.modalMode = "sender-wait";
      this.modalOpen = false;
      await this.sendCurrentOffer();
      return;
    }

    this.modalOpen = false;
    this.modalMode = null;
    this.triggerFilePicker();
  }

  protected finishAndReset(): void {
    this.sendSessionReset();
    this.resetStateKeepRole(false);
    this.pushLog("Session completed and reset.");
  }

  protected resetAll(): void {
    this.sendSessionReset();
    this.resetStateKeepRole(false);
    this.pushLog("Session reset.");
  }

  protected async connectSignaling(role: ShareRole): Promise<void> {
    this.role.set(role);
    this.localDevice.role = role;
    const url = this.signalingUrl.trim();
    if (!url) {
      this.signalState = "error";
      this.transferStatus = "Signaling URL is missing.";
      return;
    }

    this.closeSocket();
    this.signalState = "connecting";

    try {
      this.ws = new WebSocket(url);

      this.ws.onopen = () => {
        this.signalState = "connected";
        this.transferStatus =
          role === "sender"
            ? "Sender connected. Choose files when you are ready."
            : "Receiver connected. Waiting for sender file offer…";

        this.sendSignal({ type: "join", roomId: this.roomId.trim(), role });
        this.pushLog(`Connected to signaling server as ${role}.`);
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

        if (payload.type === "offer" && this.role() === "receiver") {
          this.pushLog("Offer received through signaling server.");
          await this.createAnswerFromOffer(payload.payload);
          return;
        }

        if (payload.type === "answer" && this.role() === "sender") {
          this.pushLog("Answer received through signaling server.");
          await this.applyAnswer(payload.payload);
        }
      };

      this.ws.onerror = () => {
        this.signalState = "error";
        this.transferStatus = "Could not connect to the signaling server.";
        this.pushLog(`Could not connect to signaling server: ${url}`);
      };

      this.ws.onclose = () => {
        if (this.signalState !== "error") {
          this.signalState = "disconnected";
        }
      };
    } catch (error) {
      this.signalState = "error";
      this.transferStatus = "Failed to connect.";
      this.pushLog(`Failed to connect: ${this.errorMessage(error)}`);
    }
  }

  private async ensurePeer(role: ShareRole): Promise<void> {
    if (this.pc) return;

    this.pc = new RTCPeerConnection(this.rtcConfig);

    this.pc.onconnectionstatechange = () => {
      this.connectionState = this.pc?.connectionState ?? "unknown";
      if (this.connectionState === "connected") {
        this.transferStatus = this.senderView()
          ? `${this.selectedSummary()} ready. Tap transfer to start.`
          : "Receiver connected. Waiting for sender file offer…";
      }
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
      this.sendDeviceProfile();

      this.transferStatus = this.senderView()
        ? this.hasSelection()
          ? `${this.selectedSummary()} ready. Tap transfer to start.`
          : "Direct channel ready. Choose files to send."
        : "Receiver connected. Waiting for sender file offer…";

      this.pushLog("Secure direct channel is ready.");
    };

    channel.onclose = () => {
      this.dataChannelState = "closed";
      this.transferStatus = "Direct channel closed.";
      this.stopSendMetrics();
      this.stopReceiveMetrics();
      this.modalOpen = false;
      this.modalMode = null;
      this.pushLog("Data channel closed.");
    };

    channel.onerror = () => {
      this.dataChannelState = "error";
      this.transferStatus = "Direct channel error.";
      this.pushLog("Data channel error.");
    };

    channel.onmessage = async (event) => {
      const data = event.data;

      if (typeof data === "string") {
        let msg: ChannelMessage | null = null;
        try {
          msg = JSON.parse(data) as ChannelMessage;
        } catch {
          msg = null;
        }

        if (msg) {
          if (msg.type === "profile") {
            this.peerDevice = msg.device;
            return;
          }

          if (msg.type === "file-offer") {
            this.pendingIncomingOffer = msg;
            this.transferExpiresAt = msg.expiresAt;
            this.maxDownloads = msg.maxDownloads;
            this.modalMode = "incoming-offer";
            this.modalOpen = true;
            this.transferStatus = `${msg.fileName} is waiting on this device.`;
            this.startValidityTicker(msg.expiresAt);
            this.pushLog(`Incoming offer: ${msg.fileName}.`);
            return;
          }

          if (msg.type === "file-accept") {
            this.peerSaveStatus = "Receiver accepted. Sending now…";
            this.modalMode = "sender-wait";
            this.modalOpen = true;
            await this.sendCurrentFileBytes();
            return;
          }

          if (msg.type === "file-decline") {
            this.modalOpen = false;
            this.modalMode = null;
            this.peerSaveStatus = "Receiver declined the file.";
            this.transferStatus = "Receiver declined the file offer.";
            this.pushLog("Receiver declined the file.");
            return;
          }

          if (msg.type === "file-saved") {
            this.modalMode = "sender-complete";
            this.modalOpen = true;
            this.peerSaveStatus = "Receiver saved the file.";
            this.transferStatus = `${msg.fileName} saved by receiver.`;
            this.pushLog(`Receiver saved ${msg.fileName}.`);
            return;
          }

          if (msg.type === "session-reset") {
            this.resetStateKeepRole(false);
            this.pushLog("Peer completed the session and reset both sides.");
            return;
          }

          if (msg.type === "meta") {
            this.remoteFileName = msg.name;
            this.remoteFileSize = msg.size;
            this.remoteFileMime = msg.mime;
            this.transferExpiresAt = msg.expiresAt;
            this.expectedIncomingBytes = msg.size;
            this.incomingChunks = [];
            this.bytesReceived = 0;
            this.receivingPercent = 0;
            this.remoteReady = false;
            this.lastReceivedBlob = null;
            this.startValidityTicker(msg.expiresAt);
            this.modalMode = "receiving";
            this.modalOpen = true;
            this.startReceiveMetrics(msg.size);
            this.transferStatus = `Receiving ${msg.name}…`;
            this.pushLog(`Receiving ${msg.name}.`);
            return;
          }

          if (msg.type === "done") {
            const blob = new Blob(this.incomingChunks, {
              type: this.remoteFileMime || "application/octet-stream",
            });
            if (this.remoteDownloadUrl) {
              URL.revokeObjectURL(this.remoteDownloadUrl);
            }
            this.lastReceivedBlob = blob;
            this.remoteDownloadUrl = URL.createObjectURL(blob);
            this.remoteReady = true;
            this.receivingPercent = 100;
            this.receiveEtaSec = 0;
            this.stopReceiveMetrics();
            this.receiverDownloadStatus = "Ready to save on this device.";
            this.modalMode = "receiver-complete";
            this.modalOpen = true;
            this.transferStatus = `${this.remoteFileName} received. Tap Save to download it.`;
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
    };
  }

  private async sendCurrentFileBytes(): Promise<void> {
    const file = this.currentQueuedFile();
    if (!file || !this.dataChannel || this.dataChannel.readyState !== "open") return;

    this.sending = true;
    this.transferPercent = 0;
    this.bytesSent = 0;
    this.startSendMetrics(file.size);
    this.transferStatus = `Sending ${file.name} to ${this.peerDevice?.label || "receiver"}…`;
    this.peerSaveStatus = "Transfer in progress…";
    this.modalMode = "sender-wait";
    this.modalOpen = true;

    try {
      const meta: MetaMessage = {
        type: "meta",
        name: file.name,
        size: file.size,
        mime: file.type || "application/octet-stream",
        expiresAt: this.transferExpiresAt,
        maxDownloads: Math.max(1, this.maxDownloads || 1),
        fileIndex: this.currentFileIndex + 1,
        totalFiles: this.selectedCount,
      };

      this.sendChannelJson(meta);

      const chunkSize = 64 * 1024;
      this.dataChannel.bufferedAmountLowThreshold = 512 * 1024;

      let offset = 0;
      while (offset < file.size && !this.destroyed) {
        const slice = file.slice(offset, offset + chunkSize);
        const buffer = await slice.arrayBuffer();

        await this.waitForChannelDrain();
        this.dataChannel.send(buffer);

        offset += buffer.byteLength;
        this.bytesSent = offset;
        this.transferPercent = Math.min(100, Math.round((offset / file.size) * 100));

        if (this.sendElapsedSec > 0) {
          this.sendSpeedBps = this.bytesSent / Math.max(this.sendElapsedSec, 1);
          const remaining = Math.max(file.size - this.bytesSent, 0);
          this.sendEtaSec = this.sendSpeedBps > 0 ? remaining / this.sendSpeedBps : 0;
        }
      }

      this.sendChannelJson({ type: "done" } satisfies DoneMessage);
      this.transferPercent = 100;
      this.sendEtaSec = 0;
      this.stopSendMetrics();
      this.peerSaveStatus = "Delivered to receiver browser. Waiting for save.";
      this.transferStatus = `${file.name} delivered. Waiting for receiver save.`;
      this.transferHistory.unshift({
        direction: "sent",
        name: file.name,
        size: file.size,
        mime: file.type || "application/octet-stream",
        when: this.nowLabel(),
      });
      this.transferHistory = this.transferHistory.slice(0, 8);
      this.pushLog(`Delivered ${file.name} to receiver browser.`);
    } catch (error) {
      this.stopSendMetrics();
      this.transferStatus = "Transfer failed.";
      this.peerSaveStatus = "Transfer failed.";
      this.pushLog(`Transfer failed: ${this.errorMessage(error)}`);
    } finally {
      this.sending = false;
    }
  }

  private sendDeviceProfile(): void {
    this.sendChannelJson({
      type: "profile",
      device: this.localDevice,
    } satisfies ProfileMessage);
  }

  private sendChannelJson(message: ChannelMessage): void {
    if (!this.dataChannel || this.dataChannel.readyState !== "open") return;
    this.dataChannel.send(JSON.stringify(message));
  }

  private sendSessionReset(): void {
    if (this.dataChannel?.readyState === "open") {
      this.sendChannelJson({ type: "session-reset" } satisfies SessionResetMessage);
    }
  }

  private initializeLocalDevice(): void {
    this.localDevice = this.buildLocalDevice();
    this.populateLocalIp().catch(() => {
      this.localDevice = {
        ...this.localDevice,
        ip: "Hidden by browser",
      };
    });
  }

  private async populateLocalIp(): Promise<void> {
    const ip = await this.tryGetLocalIp();
    this.localDevice = {
      ...this.localDevice,
      ip,
    };
  }

  private buildLocalDevice(): DeviceInfo {
    const nav = navigator as Navigator & {
      userAgentData?: {
        brands?: Array<{ brand: string; version: string }>;
        platform?: string;
        mobile?: boolean;
      };
    };

    const browser = this.detectBrowser(nav);
    const platform = this.detectPlatform(nav);
    const deviceType = this.detectDeviceType(nav);

    return {
      label: `${deviceType} • ${browser} on ${platform}`,
      browser,
      platform,
      deviceType,
      ip: "Detecting…",
      role: this.role(),
    };
  }

  private detectBrowser(nav: Navigator & {
    userAgentData?: { brands?: Array<{ brand: string; version: string }> };
  }): string {
    const brands = nav.userAgentData?.brands?.map((item) => item.brand).join(" ") || "";
    const ua = `${brands} ${nav.userAgent}`.toLowerCase();
    if (ua.includes("edg")) return "Edge";
    if (ua.includes("opr") || ua.includes("opera")) return "Opera";
    if (ua.includes("firefox")) return "Firefox";
    if (ua.includes("chrome") || ua.includes("chromium")) return "Chrome";
    if (ua.includes("safari")) return "Safari";
    return "Browser";
  }

  private detectPlatform(nav: Navigator & {
    userAgentData?: { platform?: string };
  }): string {
    const hinted = nav.userAgentData?.platform;
    if (hinted) return hinted;
    const ua = nav.userAgent.toLowerCase();
    if (ua.includes("windows")) return "Windows";
    if (ua.includes("mac os") || ua.includes("macintosh")) return "macOS";
    if (ua.includes("android")) return "Android";
    if (ua.includes("iphone") || ua.includes("ipad") || ua.includes("ios")) return "iOS";
    if (ua.includes("linux")) return "Linux";
    return "Unknown OS";
  }

  private detectDeviceType(nav: Navigator & {
    userAgentData?: { mobile?: boolean };
  }): string {
    if (nav.userAgentData?.mobile) return "Mobile";
    const ua = nav.userAgent.toLowerCase();
    if (ua.includes("ipad") || ua.includes("tablet")) return "Tablet";
    if (ua.includes("mobi") || ua.includes("android") || ua.includes("iphone")) {
      return "Mobile";
    }
    return "Desktop";
  }

  private async tryGetLocalIp(): Promise<string> {
    return await new Promise<string>((resolve) => {
      const pc = new RTCPeerConnection({ iceServers: [] });
      let settled = false;

      const finish = (value: string) => {
        if (settled) return;
        settled = true;
        try {
          pc.close();
        } catch {
          // ignore
        }
        resolve(value);
      };

      pc.createDataChannel("ip-probe");
      pc.onicecandidate = (event) => {
        const candidate = event.candidate?.candidate || "";
        const ip = this.extractCandidateIp(candidate);
        if (ip) {
          finish(ip);
          return;
        }
        if (!event.candidate) {
          finish("Hidden by browser");
        }
      };

      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .catch(() => finish("Hidden by browser"));

      window.setTimeout(() => finish("Hidden by browser"), 2500);
    });
  }

  private extractCandidateIp(candidate: string): string | null {
    if (!candidate) return null;
    if (candidate.includes(".local")) return "Hidden by browser";

    const ipv4 = candidate.match(/(\d{1,3}(?:\.\d{1,3}){3})/);
    if (ipv4?.[1] && ipv4[1] !== "0.0.0.0") {
      return ipv4[1];
    }

    const ipv6 = candidate.match(/([a-f0-9:]{2,})/i);
    if (ipv6?.[1] && ipv6[1] !== "::") {
      return ipv6[1];
    }

    return null;
  }

  private applyCurrentFileSummary(): void {
    const file = this.currentQueuedFile();
    this.fileName = file?.name || "";
    this.fileSizeLabel = file ? this.formatBytes(file.size) : "";
  }

  private currentQueuedFile(): File | null {
    return this.selectedFiles[this.currentFileIndex] || null;
  }

  private startFileSelectionTimer(): void {
    this.stopFileSelectionTimer();
    this.fileSelectionTimer = window.setTimeout(() => {
      if (!this.selectedFiles.length) {
        this.resetStateKeepRole(false);
        this.pushLog("Session reset because no file was selected within 5 minutes.");
      }
    }, 5 * 60 * 1000);
  }

  private stopFileSelectionTimer(): void {
    if (this.fileSelectionTimer !== null) {
      window.clearTimeout(this.fileSelectionTimer);
      this.fileSelectionTimer = null;
    }
  }

  private startValidityTicker(expiresAt: number): void {
    this.stopValidityTicker();
    this.transferExpiresAt = expiresAt;

    this.validityTimer = window.setInterval(() => {
      if (Date.now() >= expiresAt) {
        this.stopValidityTicker();
        if (this.receiverView() && !this.remoteReady) {
          this.transferStatus = "Incoming file offer expired.";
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

  private startSendMetrics(totalBytes: number): void {
    this.stopSendMetrics();
    this.sendElapsedSec = 0;
    this.sendEtaSec = 0;
    this.sendSpeedBps = 0;
    this.sendStartedAt = Date.now();

    this.sendTimer = window.setInterval(() => {
      this.sendElapsedSec = Math.max(1, Math.round((Date.now() - this.sendStartedAt) / 1000));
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
      window.setTimeout(() => {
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

  private resetStateKeepRole(preserveRole: boolean): void {
    const keepRole = preserveRole ? this.role() : "sender";
    this.cleanupRealtime();
    this.stopSendMetrics();
    this.stopReceiveMetrics();
    this.stopValidityTicker();
    this.stopFileSelectionTimer();

    this.connectionState = "idle";
    this.signalState = "disconnected";
    this.dataChannelState = "closed";
    this.transferPercent = 0;
    this.receivingPercent = 0;
    this.bytesSent = 0;
    this.bytesReceived = 0;
    this.sendElapsedSec = 0;
    this.receiveElapsedSec = 0;
    this.sendEtaSec = 0;
    this.receiveEtaSec = 0;
    this.sendSpeedBps = 0;
    this.receiveSpeedBps = 0;

    this.selectedFiles = [];
    this.selectedCount = 0;
    this.currentFileIndex = 0;
    this.fileName = "";
    this.fileSizeLabel = "";
    this.remoteFileName = "";
    this.remoteFileSize = 0;
    this.remoteFileMime = "application/octet-stream";
    this.expectedIncomingBytes = 0;
    this.incomingChunks = [];
    this.lastReceivedBlob = null;
    this.remoteReady = false;
    this.peerSaveStatus = "Waiting for receiver action.";
    this.receiverDownloadStatus = "Waiting for incoming file.";
    this.transferStatus = "Tap Send from this device to begin.";
    this.pairStarted = false;
    this.modalOpen = false;
    this.modalMode = null;
    this.pendingIncomingOffer = null;
    this.transferExpiresAt = 0;
    this.currentDownloadCount = 0;
    this.role.set(keepRole);
    this.localDevice.role = keepRole;
    this.peerDevice = null;
    this.wizardStep.set(1);
    this.roomId = this.createRoomId();
    this.refreshPairLink().catch(() => {
      // ignore
    });

    if (this.remoteDownloadUrl) {
      URL.revokeObjectURL(this.remoteDownloadUrl);
      this.remoteDownloadUrl = "";
    }
  }

  private revokePreviewUrls(): void {
    for (const item of this.transferHistory) {
      if (item.url) {
        URL.revokeObjectURL(item.url);
      }
    }
  }

  private restoreFromQuery(): void {
    const url = new URL(window.location.href);
    const room = url.searchParams.get("room");
    const signal = url.searchParams.get("signal");
    const role = url.searchParams.get("role");

    if (room) this.roomId = room;
    if (signal) this.signalingUrl = signal;
    if (role === "receiver") {
      this.role.set("receiver");
      this.localDevice.role = "receiver";
      this.wizardStep.set(2);
    }
  }

  private nowLabel(): string {
    return new Date().toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  private pushLog(message: string): void {
    const now = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    this.logs.update((items) => [`${now} — ${message}`, ...items].slice(0, 24));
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

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : "Unknown error";
  }
}
