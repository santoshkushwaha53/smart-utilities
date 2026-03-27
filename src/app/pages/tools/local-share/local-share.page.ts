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
type FlowMode = "signaling" | "manual";
type WizardStep = 1 | 2 | 3;

type TransferMeta = {
  type: "meta";
  name: string;
  size: number;
  mime: string;
  expiresAt: number;
};

type DownloadStatus = {
  type: "download-status";
  status: "started" | "completed" | "expired";
};

type TransferDone = {
  type: "done";
};

type DeviceInfo = {
  label: string;
  browser: string;
  platform: string;
  deviceType: string;
  ip: string;
  role?: ShareRole | null;
};

type DeviceHello = {
  type: "device";
  device: DeviceInfo;
};

type PeerState = {
  type: "state";
  action: ShareRole | "idle";
  status: string;
};

type ChannelEnvelope = TransferMeta | TransferDone | DeviceHello | PeerState | DownloadStatus;

type SignalEnvelope =
  | { type: "join"; roomId: string; role: ShareRole }
  | { type: "offer"; roomId: string; payload: string }
  | { type: "answer"; roomId: string; payload: string }
  | { type: "status"; message: string };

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
  protected readonly flowMode = signal<FlowMode>("signaling");
  protected readonly wizardStep = signal<WizardStep>(1);
  protected readonly logs = signal<string[]>([
    "Ready. No file bytes are uploaded to your server.",
  ]);

  sendElapsedSec = 0;
  receiveElapsedSec = 0;
  sendEtaSec = 0;
  receiveEtaSec = 0;
  sendSpeedBps = 0;
  receiveSpeedBps = 0;

  private sendStartedAt = 0;
  private receiveStartedAt = 0;
  private sendTimer: number | null = null;
  private receiveTimer: number | null = null;

  qrError = "";
  roomId = this.createRoomId();

  private readonly localSignalUrl = "ws://localhost:8787";
  private readonly prodSignalUrl =
    "wss://smartutilitiesai-signal-server.onrender.com";

  signalingUrl = this.getDefaultSignalingUrl();
  pairLink = "";
  pairQrDataUrl = "";

  selectedFile: File | null = null;
  fileName = "";
  fileSizeLabel = "";

  senderOfferText = "";
  senderAnswerText = "";
  receiverOfferText = "";
  receiverAnswerText = "";

  connectionState = "idle";
  iceState = "new";
  signalState = "disconnected";
  dataChannelState = "closed";

  transferPercent = 0;
  receivingPercent = 0;
  bytesSent = 0;
  bytesReceived = 0;

  remoteFileName = "";
  remoteFileSize = 0;
  remoteFileMime = "application/octet-stream";
  remoteDownloadUrl = "";
  remoteReady = false;
  transferExpiresAt = 0;
  private expiryTimer: number | null = null;

  deviceIntent: ShareRole | null = null;
  showIntentPrompt = false;
  transferStatus = "Waiting for connection…";
  peerLabel = "other device";
  localDevice: DeviceInfo = this.buildLocalDevice();
  peerDevice: DeviceInfo | null = null;
  peerTransferState = "Waiting for the other device to connect…";
  senderAwaitingReceiverSave = false;
  receiverDownloadStatus = "No file received yet.";
  peerSaveStatus = "Waiting for receiver to save the file.";
  modalOpen = false;
  modalMode: "receiver-ready" | "sender-waiting" | "transfer-complete" | null = null;

  private pc: RTCPeerConnection | null = null;
  private dataChannel: RTCDataChannel | null = null;
  private ws: WebSocket | null = null;

  private incomingChunks: Uint8Array[] = [];
  private expectedIncomingBytes = 0;
  private sending = false;
  private destroyed = false;
  private readonly downloadWindowMs = 10 * 60 * 1000;

  private readonly rtcConfig: RTCConfiguration = {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
    ],
  };

  async ngOnInit(): Promise<void> {
    this.restoreFromQuery();
    await this.refreshPairLink();
    void this.populateLocalIp();

    if (this.role() === "receiver" && this.flowMode() === "signaling") {
      this.showIntentPrompt = true;
      this.wizardStep.set(2);
      this.deviceIntent = "receiver";
      await this.connectSignaling("receiver");
      this.transferStatus = "Receiver mode opened from QR. Waiting for sender…";
      this.peerTransferState = "Waiting for sender device to join…";
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.stopSendMetrics();
    this.stopReceiveMetrics();
    this.clearExpiryTimer();
    this.cleanupRealtime();

    if (this.remoteDownloadUrl) {
      URL.revokeObjectURL(this.remoteDownloadUrl);
    }
  }

  protected goToStep(step: WizardStep): void {
    this.wizardStep.set(step);
  }

  protected continueToSetup(): void {
    this.wizardStep.set(2);
    this.pushLog("Pairing confirmed. Continue to setup.");
  }

  protected backToPair(): void {
    this.wizardStep.set(1);
  }

  protected openTransferStep(): void {
    this.wizardStep.set(3);
  }

  protected channelReady(): boolean {
    return this.dataChannelState === "open";
  }

  protected senderView(): boolean {
    return this.deviceIntent === "sender";
  }

  protected receiverView(): boolean {
    return this.deviceIntent === "receiver" || this.role() === "receiver";
  }

  protected async chooseDeviceIntent(intent: ShareRole): Promise<void> {
    this.deviceIntent = intent;
    this.role.set(intent);
    this.showIntentPrompt = false;
    this.wizardStep.set(2);

    if (this.flowMode() === "signaling") {
      await this.connectSignaling(intent);
    }

    if (intent === "sender") {
      this.transferStatus = this.selectedFile
        ? this.dataChannelState === "open"
          ? `${this.fileName} is ready to send.`
          : `${this.fileName} is ready. Waiting for receiver connection…`
        : "Choose a file to get ready for transfer.";
    } else {
      this.transferStatus =
        this.dataChannelState === "open"
          ? `Connected to ${this.peerLabel}. Waiting for file…`
          : "This device is ready to receive. Waiting for sender…";
    }
  }

  protected setupChecklist(): { label: string; done: boolean }[] {
    return [
      { label: "Signaling connected", done: this.signalState === "connected" },
      { label: "Action selected", done: !!this.deviceIntent },
      { label: "File selected", done: !!this.selectedFile || this.receiverView() },
      { label: "Secure channel ready", done: this.dataChannelState === "open" },
    ];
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
    if (this.dataChannelState === "open") return "Connected";
    if (this.signalState === "connected") return "Joined room";
    if (this.signalState === "connecting") return "Connecting";
    return "Waiting";
  }

  protected senderPrimaryText(): string {
    if (this.sending) {
      return this.fileName
        ? `Sending ${this.fileName} to ${this.peerLabel}…`
        : `Sending file to ${this.peerLabel}…`;
    }

    if (!this.selectedFile) {
      return "Choose a file to get ready for transfer.";
    }

    if (this.dataChannelState !== "open") {
      return `${this.fileName} is ready. Waiting for receiver connection…`;
    }

    if (this.transferPercent >= 100) {
      return `${this.fileName} sent successfully.`;
    }

    return `${this.fileName} is ready to send.`;
  }

  protected receiverPrimaryText(): string {
    if (this.remoteReady && this.remoteFileName) {
      return `${this.remoteFileName} received. Ready to download.`;
    }

    if (this.receivingPercent > 0 && this.receivingPercent < 100) {
      return this.remoteFileName
        ? `Receiving ${this.remoteFileName} from ${this.peerLabel}…`
        : `Receiving file from ${this.peerLabel}…`;
    }

    if (this.dataChannelState === "open") {
      return `Connected to ${this.peerLabel}. Waiting for sender to start transfer…`;
    }

    return "Waiting for sender to connect…";
  }

  protected receiverStandbyText(): string {
    if (this.dataChannelState === "open") {
      return "Connected. Waiting for a file to arrive.";
    }
    return "Waiting for sender connection and file transfer.";
  }

  protected humanBytes(bytes: number): string {
    return this.formatBytes(bytes);
  }


  protected localRoleLabel(): string {
    if (this.deviceIntent === "sender") return "Transfer";
    if (this.deviceIntent === "receiver") return "Receive";
    return "Not selected";
  }

  protected localDeviceTitle(): string {
    return this.localDevice.label;
  }

  protected localDeviceIp(): string {
    return this.localDevice.ip || "Hidden by browser";
  }

  protected peerDeviceTitle(): string {
    return this.peerDevice?.label || "Waiting for other device";
  }

  protected peerDeviceBrowser(): string {
    return this.peerDevice?.browser || "Waiting";
  }

  protected peerDevicePlatform(): string {
    return this.peerDevice?.platform || "Waiting";
  }

  protected peerDeviceIp(): string {
    return this.peerDevice?.ip || "Hidden by browser";
  }

  protected validityLabel(): string {
    if (!this.transferExpiresAt) return "Valid while this transfer is active.";
    const now = Date.now();
    if (this.transferExpiresAt <= now) return "Download expired.";
    const until = new Date(this.transferExpiresAt).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    return `Valid until ${until} (${this.formatDuration((this.transferExpiresAt - now) / 1000)} left)`;
  }

  protected showReceiveNowButton(): boolean {
    return this.modalOpen && this.modalMode === "receiver-ready" && !!this.remoteDownloadUrl && !this.isDownloadExpired();
  }

  protected modalTitle(): string {
    if (this.modalMode === "receiver-ready") return "File received";
    if (this.modalMode === "sender-waiting") return "Waiting for receiver";
    if (this.modalMode === "transfer-complete") return "Transfer complete";
    return "Transfer update";
  }

  protected modalMessage(): string {
    if (this.modalMode === "receiver-ready") {
      const name = this.remoteFileName || "your file";
      return `${name} is ready on this device. Tap Receive now to save it before the download link expires.`;
    }

    if (this.modalMode === "sender-waiting") {
      const name = this.fileName || "the file";
      return `${name} has been delivered to the receiver browser. Waiting for the receiver to save it on their device.`;
    }

    if (this.modalMode === "transfer-complete") {
      return "The transfer session finished. You can close this message and send another file.";
    }

    return "Status updated.";
  }

  protected closeModal(): void {
    this.modalOpen = false;
    if (this.modalMode === "transfer-complete") {
      this.modalMode = null;
    }
  }

  protected async receiveNow(): Promise<void> {
    if (!this.remoteReady || !this.remoteDownloadUrl || this.isDownloadExpired()) {
      this.transferStatus = this.isDownloadExpired()
        ? "Download link expired. Ask sender to send the file again."
        : "File is not ready yet.";
      return;
    }

    this.receiverDownloadStatus = "Saving file on this device…";
    this.transferStatus = `Saving ${this.remoteFileName} on this device…`;
    this.sendChannelControl({ type: "download-status", status: "started" });

    const link = document.createElement("a");
    link.href = this.remoteDownloadUrl;
    link.download = this.remoteFileName || "download";
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();

    window.setTimeout(() => {
      this.receiverDownloadStatus = "File saved on this device.";
      this.transferStatus = `${this.remoteFileName} saved successfully.`;
      this.modalMode = "transfer-complete";
      this.modalOpen = true;
      this.sendChannelControl({ type: "download-status", status: "completed" });
    }, 600);
  }

  protected finishTransfer(): void {
    this.closeModal();
    this.selectedFile = null;
    this.fileName = "";
    this.fileSizeLabel = "";
    this.remoteFileName = "";
    this.remoteFileSize = 0;
    this.remoteFileMime = "application/octet-stream";
    this.remoteReady = false;
    this.transferPercent = 0;
    this.receivingPercent = 0;
    this.bytesSent = 0;
    this.bytesReceived = 0;
    this.senderAwaitingReceiverSave = false;
    this.peerSaveStatus = "Waiting for receiver to save the file.";
    this.receiverDownloadStatus = "No file received yet.";
    this.transferStatus = this.receiverView()
      ? "Ready to receive another file."
      : "Ready to send another file.";

    if (this.remoteDownloadUrl) {
      URL.revokeObjectURL(this.remoteDownloadUrl);
      this.remoteDownloadUrl = "";
    }

    this.clearExpiryTimer();
    this.transferExpiresAt = 0;
  }

  protected async sharePairLink(): Promise<void> {
    if (!this.pairLink) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Direct Device Share",
          text: "Open this secure local share link on the other device.",
          url: this.pairLink,
        });
        return;
      } catch {}
    }

    await this.copy(this.pairLink);
  }

  protected openWhatsAppShare(): void {
    if (!this.pairLink) return;
    const text = encodeURIComponent(`Open this Direct Device Share link on the other device: ${this.pairLink}`);
    window.open(`https://wa.me/?text=${text}`, "_blank", "noopener,noreferrer");
  }

  protected copyPairLink(): Promise<void> {
    return this.copy(this.pairLink);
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
        color: {
          dark: "#0f172a",
          light: "#ffffff",
        },
      });

      this.pushLog("QR pair code generated.");
    } catch (error) {
      console.error("QR generation failed:", error);
      this.pairQrDataUrl = "";
      this.qrError =
        error instanceof Error ? error.message : "Unknown QR generation error";
      this.pushLog(`QR generation failed: ${this.qrError}`);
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

    if (file) {
      this.deviceIntent = "sender";
      this.role.set("sender");
      this.wizardStep.set(2);
      this.transferStatus =
        this.dataChannelState === "open"
          ? `${file.name} is ready to send.`
          : `${file.name} is ready. Waiting for receiver connection…`;

      this.pushLog(`Selected file: ${file.name} (${this.formatBytes(file.size)})`);
      this.syncPeerState();
    }
  }

  protected triggerFilePicker(): void {
    this.filePicker?.nativeElement.click();
  }

  protected async connectSignaling(role: ShareRole): Promise<void> {
    this.role.set(role);
    this.flowMode.set("signaling");

    const url = this.signalingUrl.trim();
    if (!url) {
      this.signalState = "error";
      this.pushLog("Enter a signaling server URL first.");
      return;
    }

    this.closeSocket();
    this.signalState = "connecting";

    try {
      this.ws = new WebSocket(url);

      this.ws.onopen = () => {
        this.signalState = "connected";
        this.localDevice.role = role;
        this.peerLabel = role === "sender" ? "receiver device" : "sender device";
        this.pushLog(`Connected to signaling server as ${role}.`);

        if (role === "receiver") {
          this.transferStatus = "This device is connected. Ready to receive?";
          this.showIntentPrompt = true;
        } else {
          this.transferStatus = this.selectedFile
            ? `${this.fileName} is ready. Waiting for receiver connection…`
            : "This device is connected. Choose a file to transfer.";
        }

        this.sendSignal({
          type: "join",
          roomId: this.roomId.trim(),
          role,
        });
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
          if (this.role() === "receiver") {
            await this.createAnswerFromOffer(true);
          }
          return;
        }

        if (payload.type === "answer") {
          this.senderAnswerText = payload.payload;
          this.pushLog("Answer received through signaling server.");
          if (this.role() === "sender") {
            await this.applyAnswer(true);
          }
        }
      };

      this.ws.onerror = () => {
        this.signalState = "error";
        this.transferStatus = "Could not connect to signaling server.";
        this.pushLog(`Could not connect to signaling server: ${url}`);
      };

      this.ws.onclose = () => {
        if (this.signalState !== "error") {
          this.signalState = "disconnected";
        }
        this.pushLog("Signaling socket closed.");
      };
    } catch (error) {
      this.signalState = "error";
      this.transferStatus = "Failed to connect.";
      this.pushLog(`Failed to connect: ${this.errorMessage(error)}`);
    }
  }

  protected async createOffer(): Promise<void> {
    this.role.set("sender");
    this.deviceIntent = "sender";

    if (!this.selectedFile) {
      this.transferStatus = "Choose a file first.";
      this.pushLog("Choose a file first.");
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

      this.senderOfferText = JSON.stringify(this.pc.localDescription);
      this.transferStatus = `Secure channel request created for ${this.peerLabel}.`;
      this.pushLog("Offer created.");

      if (this.flowMode() === "signaling" && this.ws?.readyState === WebSocket.OPEN) {
        this.sendSignal({
          type: "offer",
          roomId: this.roomId.trim(),
          payload: this.senderOfferText,
        });
        this.pushLog("Offer sent to signaling server.");
      }

      this.syncPeerState();
    } catch (error) {
      this.transferStatus = "Failed to create secure channel.";
      this.pushLog(`Failed to create offer: ${this.errorMessage(error)}`);
    }
  }

  protected async createAnswerFromOffer(auto = false): Promise<void> {
    this.role.set("receiver");
    this.deviceIntent = "receiver";

    const offerText = this.receiverOfferText;

    if (!offerText.trim()) {
      this.pushLog("Paste or receive an offer first.");
      return;
    }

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

      this.receiverAnswerText = JSON.stringify(this.pc.localDescription);
      this.transferStatus = "Receiver is ready. Waiting for direct channel…";
      this.pushLog(auto ? "Answer created automatically." : "Answer created.");

      if (this.flowMode() === "signaling" && this.ws?.readyState === WebSocket.OPEN) {
        this.sendSignal({
          type: "answer",
          roomId: this.roomId.trim(),
          payload: this.receiverAnswerText,
        });
        this.pushLog("Answer sent to signaling server.");
      }

      this.syncPeerState();
    } catch (error) {
      this.transferStatus = "Failed to create answer.";
      this.pushLog(`Failed to create answer: ${this.errorMessage(error)}`);
    }
  }

  protected async applyAnswer(auto = false): Promise<void> {
    if (!this.senderAnswerText.trim()) {
      this.pushLog("Paste or receive an answer first.");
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

      this.transferStatus = "Secure channel answer applied.";
      this.pushLog(auto ? "Answer applied automatically." : "Answer applied.");
    } catch (error) {
      this.transferStatus = "Failed to apply answer.";
      this.pushLog(`Failed to apply answer: ${this.errorMessage(error)}`);
    }
  }

  protected async sendFile(): Promise<void> {
    if (!this.selectedFile) {
      this.transferStatus = "Choose a file first.";
      this.pushLog("Choose a file first.");
      return;
    }

    if (!this.dataChannel || this.dataChannel.readyState !== "open") {
      this.transferStatus = "Waiting for receiver connection…";
      this.pushLog("Data channel is not open yet.");
      return;
    }

    if (this.sending) {
      this.pushLog("Transfer already in progress.");
      return;
    }

    this.sending = true;
    this.wizardStep.set(3);
    this.transferPercent = 0;
    this.bytesSent = 0;
    this.startSendMetrics(this.selectedFile.size);
    this.transferStatus = `Sending ${this.selectedFile.name} to ${this.peerLabel}…`;

    try {
      const meta: TransferMeta = {
        type: "meta",
        name: this.selectedFile.name,
        size: this.selectedFile.size,
        mime: this.selectedFile.type || "application/octet-stream",
        expiresAt: Date.now() + this.downloadWindowMs,
      };

      this.transferExpiresAt = meta.expiresAt;
      this.dataChannel.send(JSON.stringify(meta));
      this.pushLog(`Sending ${meta.name}...`);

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
      this.senderAwaitingReceiverSave = true;
      this.peerSaveStatus = "File delivered to receiver browser. Waiting for receiver to save it.";
      this.transferStatus = `${this.selectedFile.name} sent. Waiting for receiver to save the file…`;
      this.modalMode = "sender-waiting";
      this.modalOpen = true;
      this.pushLog("Transfer completed. Waiting for receiver save confirmation.");
    } catch (error) {
      this.stopSendMetrics();
      this.transferStatus = "Transfer failed.";
      this.pushLog(`Transfer failed: ${this.errorMessage(error)}`);
    } finally {
      this.sending = false;
    }
  }

  protected resetAll(): void {
    this.cleanupRealtime();
    this.stopSendMetrics();
    this.stopReceiveMetrics();

    this.senderOfferText = "";
    this.senderAnswerText = "";
    this.receiverOfferText = "";
    this.receiverAnswerText = "";
    this.connectionState = "idle";
    this.iceState = "new";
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

    this.deviceIntent = null;
    this.showIntentPrompt = false;
    this.transferStatus = "Waiting for connection…";
    this.peerLabel = "other device";
    this.peerDevice = null;
    this.peerTransferState = "Waiting for the other device to connect…";
    this.senderAwaitingReceiverSave = false;
    this.receiverDownloadStatus = "No file received yet.";
    this.peerSaveStatus = "Waiting for receiver to save the file.";
    this.modalOpen = false;
    this.modalMode = null;
    this.clearExpiryTimer();
    this.transferExpiresAt = 0;

    this.selectedFile = null;
    this.fileName = "";
    this.fileSizeLabel = "";
    this.remoteFileName = "";
    this.remoteFileSize = 0;
    this.remoteFileMime = "application/octet-stream";
    this.remoteReady = false;
    this.expectedIncomingBytes = 0;
    this.incomingChunks = [];
    this.wizardStep.set(1);

    if (this.remoteDownloadUrl) {
      URL.revokeObjectURL(this.remoteDownloadUrl);
      this.remoteDownloadUrl = "";
    }

    this.pushLog("Session reset.");
  }

  protected async copy(text: string): Promise<void> {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    this.pushLog("Copied to clipboard.");
  }

  protected async useManualMode(): Promise<void> {
    this.flowMode.set("manual");
    this.closeSocket();
    this.signalState = "disconnected";
    this.transferStatus = "Manual SDP mode enabled.";
    await this.refreshPairLink();
    this.pushLog("Switched to manual SDP exchange mode.");
  }

  protected async useSignalingMode(): Promise<void> {
    this.flowMode.set("signaling");
    this.transferStatus = "QR + signaling mode enabled.";
    await this.refreshPairLink();
    this.pushLog("Switched to QR + signaling mode.");
  }

  protected canSendNow(): boolean {
    return !!this.selectedFile && this.dataChannel?.readyState === "open" && !this.sending;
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

      if (this.receiverView()) {
        this.transferStatus = `Connected to ${this.peerLabel}. Waiting for file…`;
      } else {
        this.transferStatus = this.selectedFile
          ? `${this.fileName} is ready to send.`
          : `Connected to ${this.peerLabel}. Choose a file to send.`;
      }

      this.announceLocalDevice();
      this.syncPeerState();
      this.pushLog("Secure direct channel is ready.");
    };

    channel.onclose = () => {
      this.dataChannelState = "closed";
      this.stopSendMetrics();
      this.stopReceiveMetrics();
      this.transferStatus = "Connection closed.";
      this.peerTransferState = "Other device disconnected.";
      this.pushLog("Data channel closed.");
    };

    channel.onerror = () => {
      this.dataChannelState = "error";
      this.transferStatus = "Data channel error.";
      this.pushLog("Data channel error.");
    };

    channel.onmessage = async (event) => {
      const data = event.data;

      if (typeof data === "string") {
        try {
          const msg = JSON.parse(data) as ChannelEnvelope;

          if (msg.type === "device") {
            this.peerDevice = msg.device;
            this.peerLabel = msg.device.label || "other device";
            this.peerTransferState = `${this.peerLabel} connected.`;
            return;
          }

          if (msg.type === "state") {
            this.peerTransferState = msg.status;
            return;
          }

          if (msg.type === "download-status") {
            if (msg.status === "started") {
              this.peerSaveStatus = "Receiver started saving the file.";
              this.transferStatus = `${this.fileName} is being saved on the receiver device…`;
            } else if (msg.status === "completed") {
              this.peerSaveStatus = "Receiver saved the file successfully.";
              this.transferStatus = `${this.fileName} transfer complete.`;
              this.senderAwaitingReceiverSave = false;
              this.modalMode = "transfer-complete";
              this.modalOpen = true;
            } else if (msg.status === "expired") {
              this.peerSaveStatus = "Receiver link expired before save.";
              this.transferStatus = "Receiver download link expired. Send the file again if needed.";
              this.senderAwaitingReceiverSave = false;
            }
            return;
          }

          if (msg.type === "meta") {
            this.remoteFileName = msg.name;
            this.remoteFileSize = msg.size;
            this.remoteFileMime = msg.mime;
            this.expectedIncomingBytes = msg.size;
            this.incomingChunks = [];
            this.bytesReceived = 0;
            this.receivingPercent = 0;
            this.remoteReady = false;
            this.transferExpiresAt = msg.expiresAt || 0;
            this.clearExpiryTimer();
            this.wizardStep.set(3);
            this.startReceiveMetrics(msg.size);
            this.transferStatus = `Receiving ${msg.name} from ${this.peerLabel}…`;
            this.receiverDownloadStatus = "Receiving file into browser…";
            this.pushLog(`Receiving ${msg.name}...`);
            return;
          }

          if (msg.type === "done") {
            const blob = new Blob(this.incomingChunks, {
              type: this.remoteFileMime || "application/octet-stream",
            });

            if (this.remoteDownloadUrl) {
              URL.revokeObjectURL(this.remoteDownloadUrl);
            }

            this.remoteDownloadUrl = URL.createObjectURL(blob);
            this.remoteReady = true;
            this.receivingPercent = 100;
            this.receiveEtaSec = 0;
            this.stopReceiveMetrics();
            this.receiverDownloadStatus = "File received. Tap Receive now to save it.";
            this.transferStatus = `${this.remoteFileName} received successfully.`;
            this.startExpiryTimer(this.transferExpiresAt);
            this.modalMode = "receiver-ready";
            this.modalOpen = true;
            this.pushLog(`Received ${this.remoteFileName}.`);
            return;
          }
        } catch {
          return;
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

  private announceLocalDevice(): void {
    this.sendChannelControl({
      type: "device",
      device: this.localDevice,
    });
  }

  private syncPeerState(): void {
    const status = this.senderView()
      ? this.selectedFile
        ? this.dataChannelState === "open"
          ? `Sender ready with ${this.fileName}.`
          : `Sender selected ${this.fileName}. Waiting for receiver.`
        : "Sender has not selected a file yet."
      : this.receiverView()
      ? this.remoteReady
        ? `Receiver got ${this.remoteFileName}.`
        : this.dataChannelState === "open"
        ? "Receiver is ready for incoming file."
        : "Receiver is waiting to connect."
      : "Device action not selected.";

    this.sendChannelControl({
      type: "state",
      action: this.deviceIntent || "idle",
      status,
    });
  }

  private sendChannelControl(msg: ChannelEnvelope): void {
    if (this.dataChannel?.readyState === "open") {
      this.dataChannel.send(JSON.stringify(msg));
    }
  }

  private buildLocalDevice(): DeviceInfo {
    const ua = navigator.userAgent;
    const browser = /Edg\//.test(ua)
      ? "Edge"
      : /Chrome\//.test(ua)
      ? "Chrome"
      : /Safari\//.test(ua) && !/Chrome\//.test(ua)
      ? "Safari"
      : /Firefox\//.test(ua)
      ? "Firefox"
      : "Browser";

    const platform = /Windows/.test(ua)
      ? "Windows"
      : /Mac OS X/.test(ua)
      ? "macOS"
      : /Android/.test(ua)
      ? "Android"
      : /iPhone|iPad|iPod/.test(ua)
      ? "iOS"
      : /Linux/.test(ua)
      ? "Linux"
      : "Device";

    const deviceType = /Mobi|Android|iPhone|iPad|iPod/.test(ua) ? "Mobile" : "Desktop";

    return {
      label: `${deviceType} • ${browser} on ${platform}`,
      browser,
      platform,
      deviceType,
      ip: "Hidden by browser",
      role: this.deviceIntent || this.role(),
    };
  }

  private async populateLocalIp(): Promise<void> {
    try {
      const pc = new RTCPeerConnection({ iceServers: [] });
      pc.createDataChannel("probe");
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      await new Promise<void>((resolve) => {
        const timeout = window.setTimeout(() => resolve(), 1500);
        pc.onicecandidate = (event) => {
          const candidate = event.candidate?.candidate || "";
          const match = candidate.match(/(\d{1,3}(?:\.\d{1,3}){3})/);
          if (match && !match[1].startsWith("0.")) {
            this.localDevice.ip = match[1];
            window.clearTimeout(timeout);
            resolve();
          }
          if (!event.candidate) {
            window.clearTimeout(timeout);
            resolve();
          }
        };
      });

      pc.close();
    } catch {}
  }

  private startExpiryTimer(expiresAt: number): void {
    this.clearExpiryTimer();
    if (!expiresAt) return;
    this.transferExpiresAt = expiresAt;

    this.expiryTimer = window.setInterval(() => {
      if (Date.now() >= expiresAt) {
        this.clearExpiryTimer();
        if (this.remoteReady) {
          this.remoteReady = false;
          this.receiverDownloadStatus = "Download link expired.";
          this.transferStatus = "Download expired. Ask sender to send the file again.";
          this.modalMode = "receiver-ready";
          this.modalOpen = true;
          this.sendChannelControl({ type: "download-status", status: "expired" });
        }
      }
    }, 1000);
  }

  private clearExpiryTimer(): void {
    if (this.expiryTimer !== null) {
      window.clearInterval(this.expiryTimer);
      this.expiryTimer = null;
    }
  }

  protected isDownloadExpired(): boolean {
    return !!this.transferExpiresAt && Date.now() >= this.transferExpiresAt;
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

  private restoreFromQuery(): void {
    const url = new URL(window.location.href);
    const room = url.searchParams.get("room");
    const signal = url.searchParams.get("signal");
    const role = url.searchParams.get("role");
    const mode = url.searchParams.get("mode");

    if (room) this.roomId = room;
    if (signal) this.signalingUrl = signal;
    if (role === "sender" || role === "receiver") this.role.set(role);
    if (mode === "manual" || mode === "signaling") this.flowMode.set(mode);

    if (role === "receiver" && room) {
      this.wizardStep.set(2);
      this.showIntentPrompt = true;
    }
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
