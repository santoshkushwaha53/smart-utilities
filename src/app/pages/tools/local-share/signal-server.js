const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 8787;
const wss = new WebSocketServer({ port: PORT });

const rooms = new Map();

function getRoom(roomId) {
  if (!rooms.has(roomId)) {
    rooms.set(roomId, new Set());
  }
  return rooms.get(roomId);
}

function broadcastToOthers(roomId, sender, payload) {
  const room = rooms.get(roomId);
  if (!room) return;

  for (const client of room) {
    if (client !== sender && client.readyState === 1) {
      client.send(JSON.stringify(payload));
    }
  }
}

wss.on("connection", (ws) => {
  ws.roomId = null;
  ws.role = null;

  ws.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }

    if (msg.type === "join") {
      ws.roomId = msg.roomId;
      ws.role = msg.role;

      const room = getRoom(msg.roomId);
      room.add(ws);

      ws.send(JSON.stringify({
        type: "status",
        message: `Joined room ${msg.roomId} as ${msg.role}.`,
      }));

      return;
    }

    if (!ws.roomId) return;

    if (msg.type === "offer" || msg.type === "answer") {
      broadcastToOthers(ws.roomId, ws, msg);
    }
  });

  ws.on("close", () => {
    if (!ws.roomId) return;
    const room = rooms.get(ws.roomId);
    if (!room) return;

    room.delete(ws);
    if (!room.size) {
      rooms.delete(ws.roomId);
    }
  });
});

console.log(`Signaling server running on ws://localhost:${PORT}`);