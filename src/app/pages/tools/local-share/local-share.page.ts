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

type TransferMeta = {
  type: "meta";
  name: string;
  size: number;
  mime: string;
};

type TransferDone = {
  type: "done";
};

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

  protected readonly logs = signal<string[]>([
    "Ready. No file bytes are uploaded to your server.",
  ]);
    qrError = "";
  roomId = this.createRoomId();
 private readonly localSignalUrl = "ws://localhost:8787";
private readonly prodSignalUrl = "wss://smartutilitiesai-signal-server.onrender.com"; 
// or use: "wss://smartutilitiesai-signal-server.onrender.com"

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

  private pc: RTCPeerConnection | null = null;
  private dataChannel: RTCDataChannel | null = null;
  private ws: WebSocket | null = null;

  private incomingChunks: Uint8Array[] = [];
  private expectedIncomingBytes = 0;
  private sending = false;
  private destroyed = false;

  private readonly rtcConfig: RTCConfiguration = {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
    ],
  };

 async ngOnInit(): Promise<void> {
  this.restoreFromQuery();
  await this.refreshPairLink();
}

  ngOnDestroy(): void {
    this.destroyed = true;
    this.cleanupRealtime();
    if (this.remoteDownloadUrl) {
      URL.revokeObjectURL(this.remoteDownloadUrl);
    }
  }
private getDefaultSignalingUrl(): string {
  const host = window.location.hostname;

  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0"
  ) {
    return this.localSignalUrl;
  }

  return this.prodSignalUrl;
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

    if (file) {
      this.pushLog(`Selected file: ${file.name} (${this.formatBytes(file.size)})`);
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
      this.pushLog(`Connected to signaling server as ${role}.`);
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
    this.pushLog(`Failed to connect: ${this.errorMessage(error)}`);
  }
}
  protected async createOffer(): Promise<void> {
    this.role.set("sender");

    if (!this.selectedFile) {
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
      this.pushLog("Offer created.");

      if (this.flowMode() === "signaling" && this.ws?.readyState === WebSocket.OPEN) {
        this.sendSignal({
          type: "offer",
          roomId: this.roomId.trim(),
          payload: this.senderOfferText,
        });
        this.pushLog("Offer sent to signaling server.");
      }
    } catch (error) {
      this.pushLog(`Failed to create offer: ${this.errorMessage(error)}`);
    }
  }

  protected async createAnswerFromOffer(auto = false): Promise<void> {
    this.role.set("receiver");

    const offerText =
      this.flowMode() === "signaling" ? this.receiverOfferText : this.receiverOfferText;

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
      this.pushLog(auto ? "Answer created automatically." : "Answer created.");

      if (this.flowMode() === "signaling" && this.ws?.readyState === WebSocket.OPEN) {
        this.sendSignal({
          type: "answer",
          roomId: this.roomId.trim(),
          payload: this.receiverAnswerText,
        });
        this.pushLog("Answer sent to signaling server.");
      }
    } catch (error) {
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
      this.pushLog(auto ? "Answer applied automatically." : "Answer applied.");
    } catch (error) {
      this.pushLog(`Failed to apply answer: ${this.errorMessage(error)}`);
    }
  }

  protected async sendFile(): Promise<void> {
    if (!this.selectedFile) {
      this.pushLog("Choose a file first.");
      return;
    }

    if (!this.dataChannel || this.dataChannel.readyState !== "open") {
      this.pushLog("Data channel is not open yet.");
      return;
    }

    if (this.sending) {
      this.pushLog("Transfer already in progress.");
      return;
    }

    this.sending = true;
    this.transferPercent = 0;
    this.bytesSent = 0;

    try {
      const meta: TransferMeta = {
        type: "meta",
        name: this.selectedFile.name,
        size: this.selectedFile.size,
        mime: this.selectedFile.type || "application/octet-stream",
      };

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
      }

      const done: TransferDone = { type: "done" };
      this.dataChannel.send(JSON.stringify(done));
      this.transferPercent = 100;
      this.pushLog("Transfer completed.");
    } catch (error) {
      this.pushLog(`Transfer failed: ${this.errorMessage(error)}`);
    } finally {
      this.sending = false;
    }
  }

  protected resetAll(): void {
    this.cleanupRealtime();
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
    this.remoteFileName = "";
    this.remoteFileSize = 0;
    this.remoteFileMime = "application/octet-stream";
    this.remoteReady = false;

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
    await this.refreshPairLink();
    this.pushLog("Switched to manual SDP exchange mode.");
  }

  protected async useSignalingMode(): Promise<void> {
    this.flowMode.set("signaling");
    await this.refreshPairLink();
    this.pushLog("Switched to QR + signaling mode.");
  }

  protected canSendNow(): boolean {
    return !!this.selectedFile && this.dataChannel?.readyState === "open" && !this.sending;
  }

  protected downloadLabel(): string {
    if (!this.remoteReady) return "Waiting for file";
    return `Download ${this.remoteFileName}`;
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
      this.pushLog("Secure direct channel is ready.");
    };

    channel.onclose = () => {
      this.dataChannelState = "closed";
      this.pushLog("Data channel closed.");
    };

    channel.onerror = () => {
      this.dataChannelState = "error";
      this.pushLog("Data channel error.");
    };

    channel.onmessage = async (event) => {
      const data = event.data;

      if (typeof data === "string") {
        try {
          const msg = JSON.parse(data) as TransferMeta | TransferDone;

          if (msg.type === "meta") {
            this.remoteFileName = msg.name;
            this.remoteFileSize = msg.size;
            this.remoteFileMime = msg.mime;
            this.expectedIncomingBytes = msg.size;
            this.incomingChunks = [];
            this.bytesReceived = 0;
            this.receivingPercent = 0;
            this.remoteReady = false;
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
      }
    };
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
    if (!this.dataChannel) return;

    if (this.dataChannel.bufferedAmount < 4 * 1024 * 1024) return;

    await new Promise<void>((resolve) => {
      const channel = this.dataChannel!;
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
  }

  private pushLog(message: string): void {
    const now = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    this.logs.update((items) => [`${now} — ${message}`, ...items].slice(0, 24));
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

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : "Unknown error";
  }
}