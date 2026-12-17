import { DurableObject } from "cloudflare:workers";
import { DuelRoom, DuelRoomError } from "../server/duel-room.js";
import { DuelClientMessage as C, DuelServerMessage as S, DuelProtocolError, normalizeRoomCode, parseClientMessage } from "../src/duel-command.js";
import { OnlineDeckError } from "../src/online-decks.js";

const site = "https://play-card-game-6lm.pages.dev";
export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/duel" || request.headers.get("Upgrade")?.toLowerCase() !== "websocket")
      return new Response("Not found", { status: 404 });
    const origin = request.headers.get("Origin");
    if (origin !== site && !(url.hostname === "127.0.0.1" && origin === "http://127.0.0.1:5226"))
      return new Response("Forbidden", { status: 403 });
    return env.LOBBY.getByName("friends").fetch(request);
  }
};

function send(peer, type, data, requestId) {
  if (peer.socket.readyState === 1) peer.socket.send(JSON.stringify({ type, data, requestId }));
}
function reject(code, message) { throw new DuelRoomError(message, code); }
function roomCode() {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), n => letters[n % letters.length]).join("");
}

// Small private friend games. A Worker restart ends in-memory rooms.
export class Lobby extends DurableObject {
  peers = new Set();
  rooms = new Map();

  fetch() {
    if (this.peers.size >= 100) return new Response("Lobby full", { status: 503 });
    const [client, socket] = Object.values(new WebSocketPair());
    const peer = { id: crypto.randomUUID(), socket, room: null, credits: 20, last: Date.now() };
    this.peers.add(peer);
    socket.accept();
    socket.addEventListener("message", event => this.receive(peer, event.data));
    const close = () => {
      if (!this.peers.delete(peer)) return;
      if (peer.room && peer.room.disconnect(peer.id)) this.broadcast(peer.room);
    };
    socket.addEventListener("close", close);
    socket.addEventListener("error", close);
    send(peer, S.connected, { connectionId: peer.id, protocolVersion: 1, authenticated: false });
    return new Response(null, { status: 101, webSocket: client });
  }

  receive(peer, raw) {
    if (!this.peers.has(peer)) return;
    const now = Date.now();
    peer.credits = Math.min(20, peer.credits + (now - peer.last) / 200);
    peer.last = now;
    if (--peer.credits < 0 || typeof raw !== "string" || raw.length > 32768) {
      peer.socket.close(1008, "Invalid traffic");
      return;
    }
    let requestId = "unknown";
    try {
      const message = parseClientMessage(raw);
      requestId = message.requestId;
      if (message.type === C.ping) return send(peer, S.pong, { now }, requestId);
      const room = peer.room;
      const data = this.execute(peer, message);
      send(peer, S.ack, data, requestId);
      if (![C.publicHistory, C.syncRoom].includes(message.type)) this.broadcast(peer.room || room);
    } catch (error) {
      const known = error instanceof DuelRoomError || error instanceof DuelProtocolError || error instanceof OnlineDeckError;
      const detail = known ? { code: error.code, message: error.message } : { code: "SERVER_ERROR", message: "操作未完成，请刷新重试。" };
      if (!known) console.error(error.name);
      if (peer.socket.readyState === 1) peer.socket.send(JSON.stringify({ type: S.error, requestId, error: detail }));
    }
  }

  execute(peer, { type, payload }) {
    const { id } = peer;
    let room = peer.room;
    if ([C.createRoom, C.joinRoom, C.resumeRoom, C.watchRoom].includes(type)) {
      if (room) reject("ALREADY_JOINED", "已经在房间内。");
      if (type === C.createRoom) {
        if (this.rooms.size >= 100) reject("LOBBY_FULL", "房间已满，请稍后再试。");
        let code;
        do { code = roomCode(); } while (this.rooms.has(code));
        room = new DuelRoom({ code });
      } else {
        room = this.rooms.get(normalizeRoomCode(payload.roomCode));
        if (!room) reject("ROOM_NOT_FOUND", "房间不存在或已过期。");
      }
      const token = type === C.resumeRoom ? payload.reconnectToken : "";
      if (type === C.resumeRoom && (!token || !room.seatForToken(token))) reject("UNKNOWN_SEAT", "无法恢复座位。");
      const result = type === C.watchRoom ? room.watch(id) :
        room.join({ connectionId: id, name: payload.name, reconnectToken: token });
      this.rooms.set(room.code, room);
      peer.room = room;
      return result;
    }
    if (!room) reject("ROOM_NOT_FOUND", "请先加入房间。");
    if (type === C.leaveRoom) {
      room.leave(id);
      peer.room = null;
      return { left: true };
    }
    if (type === C.publicHistory) return room.publicHistoryFor(id, payload);
    const seat = room.seatForConnection(id);
    if (type === C.syncRoom && room.spectators.has(id)) return { view: room.spectatorView() };
    if (!seat) reject("UNKNOWN_SEAT", "当前连接没有对战座位。");
    let view;
    switch (type) {
      case C.syncRoom: return { view: room.viewFor(seat.seatId) };
      case C.command: return room.submit(id, payload);
      case C.setDeck: view = room.setDeck(id, payload.deck); break;
      case C.setReady: view = room.setReady(id, payload.ready !== false); break;
      case C.requestRematch: view = room.requestRematch(id); break;
      case C.forfeitRoom: view = room.forfeit(id); break;
      case C.setSpectatorConsent: view = room.setSpectatorConsent(id, payload.allowed); break;
      default: reject("INVALID_MESSAGE", "不支持的操作。");
    }
    return { revision: room.revision, status: room.status, view };
  }

  broadcast(room) {
    clearTimeout(room.timer);
    let active = false;
    for (const peer of this.peers) {
      if (peer.room !== room) continue;
      const seat = room.seatForConnection(peer.id);
      if (seat) {
        active = true;
        send(peer, S.roomState, room.viewFor(seat.seatId));
      } else if (room.spectators.has(peer.id) && room.spectatingAllowed()) {
        send(peer, S.roomState, room.spectatorView());
      } else {
        peer.room = null;
        send(peer, S.watchEnded, { reason: "房间已关闭观战或座位已在其他窗口恢复。" });
      }
    }
    const delays = [room.disconnectTimeoutDelay(), room.responseTimeoutDelay(), room.turnTimeoutDelay()].filter(n => n != null);
    if (delays.length) {
      room.timer = setTimeout(() => {
        room.expireDisconnectTimeout() || room.expireAttackResponse() || room.expireTurnTimeout();
        this.broadcast(room);
      }, Math.min(...delays));
    } else if (!active) {
      const expire = () => {
        for (const peer of this.peers) if (peer.room === room) {
          peer.room = null;
          send(peer, S.watchEnded, { reason: "房间已过期。" });
        }
        this.rooms.delete(room.code);
      };
      if (!room.seats.size) expire();
      else room.timer = setTimeout(expire, 300000);
    }
  }
}
