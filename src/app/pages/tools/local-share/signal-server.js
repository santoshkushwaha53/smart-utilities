/**
 * SmartUtilitiesAI — Local Share Signal Server
 * Handles room join/leave, offer/answer relay, ICE trickle, peer-joined/-left events.
 * No file data passes through here; only signaling payloads.
 */

const { WebSocketServer } = require("ws");
const crypto = require("crypto");

const PORT = process.env.PORT || 8787;
const MAX_ROOM_SIZE = 2;          // sender + receiver only
const MAX_ROOMS = 4000;
const ROOM_TTL_MS = 30 * 60 * 1000; // 30 min auto-cleanup

const wss = new WebSocketServer({ port: PORT });

/** roomId → { members: Set<WebSocket>, createdAt: number } */
const rooms = new Map();

// ─── helpers ────────────────────────────────────────────────────────────────

function send(ws, payload) {
  if (ws.readyState === 1 /* OPEN */) {
    try { ws.send(JSON.stringify(payload)); } catch (_) {}
  }
}

function broadcastToOthers(roomId, sender, payload) {
  const room = rooms.get(roomId);
  if (!room) return;
  for (const client of room.members) {
    if (client !== sender) send(client, payload);
  }
}

function getOrCreateRoom(roomId) {
  if (!rooms.has(roomId)) {
    if (rooms.size >= MAX_ROOMS) return null; // hard cap
    rooms.set(roomId, { members: new Set(), createdAt: Date.now() });
  }
  return rooms.get(roomId);
}

function leaveRoom(ws) {
  if (!ws.roomId) return;
  const room = rooms.get(ws.roomId);
  if (!room) return;

  room.members.delete(ws);
  broadcastToOthers(ws.roomId, ws, {
    type: "peer-left",
    roomId: ws.roomId,
    role: ws.role,
  });

  if (room.members.size === 0) {
    rooms.delete(ws.roomId);
  }
  ws.roomId = null;
  ws.role = null;
}

// ─── periodic cleanup of stale rooms ────────────────────────────────────────
setInterval(() => {
  const now = Date.now();
  for (const [id, room] of rooms) {
    if (now - room.createdAt > ROOM_TTL_MS && room.members.size === 0) {
      rooms.delete(id);
    }
  }
}, 5 * 60 * 1000);

// ─── connection handler ──────────────────────────────────────────────────────
wss.on("connection", (ws) => {
  ws.roomId = null;
  ws.role = null;
  ws.id = crypto.randomBytes(4).toString("hex");

  ws.on("message", (raw) => {
    let msg;
    try { msg = JSON.parse(String(raw)); } catch { return; }
    if (!msg || typeof msg.type !== "string") return;

    // ── JOIN ──────────────────────────────────────────────────────────────
    if (msg.type === "join") {
      const roomId = String(msg.roomId || "").slice(0, 64).trim();
      const role   = msg.role === "receiver" ? "receiver" : "sender";
      if (!roomId) return;

      // leave current room if switching
      if (ws.roomId && ws.roomId !== roomId) leaveRoom(ws);

      const room = getOrCreateRoom(roomId);
      if (!room) {
        send(ws, { type: "error", message: "Server at capacity. Try again shortly." });
        return;
      }

      if (room.members.size >= MAX_ROOM_SIZE && !room.members.has(ws)) {
        send(ws, { type: "error", message: "Room is full (max 2 participants)." });
        return;
      }

      ws.roomId = roomId;
      ws.role   = role;
      room.members.add(ws);

      // confirm to joiner
      send(ws, {
        type: "joined",
        roomId,
        role,
        participants: room.members.size,
        message: `Joined room ${roomId} as ${role}.`,
      });

      // notify existing peers that someone joined
      broadcastToOthers(roomId, ws, {
        type: "peer-joined",
        roomId,
        role,
      });
      return;
    }

    if (!ws.roomId) return; // must join first

    // ── OFFER / ANSWER ────────────────────────────────────────────────────
    if (msg.type === "offer" || msg.type === "answer") {
      broadcastToOthers(ws.roomId, ws, {
        type:    msg.type,
        roomId:  ws.roomId,
        payload: msg.payload,
      });
      return;
    }

    // ── ICE CANDIDATE (trickle) ────────────────────────────────────────────
    if (msg.type === "ice-candidate") {
      broadcastToOthers(ws.roomId, ws, {
        type:      "ice-candidate",
        roomId:    ws.roomId,
        candidate: msg.candidate ?? null,
      });
      return;
    }
  });

  ws.on("close", () => leaveRoom(ws));
  ws.on("error", () => leaveRoom(ws));
});

console.log(`[SmartShare] Signaling server on ws://0.0.0.0:${PORT}`);
