import type { FastifyInstance } from 'fastify';
import type { WebSocket } from 'ws';
import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import { verifyAccessToken } from './auth';

const MSG_SYNC = 0;
const MSG_AWARENESS = 1;

interface PresenceClient {
  userId: string;
  username: string;
  socket: WebSocket;
  status: string;
  missionId?: string;
  missionTitle?: string;
}

interface CollabRoom {
  doc: Y.Doc;
  awareness: awarenessProtocol.Awareness;
  clients: Set<WebSocket>;
}

const presenceClients = new Map<string, PresenceClient>();
const collabRooms = new Map<string, CollabRoom>();

function broadcastPresenceSnapshot() {
  const onlineList = Array.from(presenceClients.values()).map((c) => ({
    userId: c.userId,
    username: c.username,
    status: c.status,
    missionId: c.missionId,
    missionTitle: c.missionTitle,
  }));
  const payload = JSON.stringify({ type: 'presence:list', users: onlineList });
  for (const client of presenceClients.values()) {
    if (client.socket.readyState === 1) {
      client.socket.send(payload);
    }
  }
}

function getOrCreateRoom(roomId: string): CollabRoom {
  let room = collabRooms.get(roomId);
  if (room) return room;

  const doc = new Y.Doc();
  const awareness = new awarenessProtocol.Awareness(doc);
  const clients = new Set<WebSocket>();

  awareness.on('update', ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }) => {
    const changed = added.concat(updated, removed);
    const enc = encoding.createEncoder();
    encoding.writeVarUint(enc, MSG_AWARENESS);
    encoding.writeVarUint8Array(enc, awarenessProtocol.encodeAwarenessUpdate(awareness, changed));
    const msg = encoding.toUint8Array(enc);
    for (const sock of clients) {
      if (sock.readyState === 1) sock.send(msg);
    }
  });

  doc.on('update', (update: Uint8Array, origin: unknown) => {
    const enc = encoding.createEncoder();
    encoding.writeVarUint(enc, MSG_SYNC);
    syncProtocol.writeUpdate(enc, update);
    const msg = encoding.toUint8Array(enc);
    for (const sock of clients) {
      if (sock !== origin && sock.readyState === 1) {
        sock.send(msg);
      }
    }
  });

  room = { doc, awareness, clients };
  collabRooms.set(roomId, room);
  return room;
}

export async function registerRealtimeRoutes(app: FastifyInstance) {
  // Presence channel (/ws?token=...)
  app.get('/ws', { websocket: true }, (socket, req) => {
    const url = new URL(req.url, 'http://localhost');
    const token = url.searchParams.get('token');
    if (!token) {
      socket.close(4001, 'Token requerido');
      return;
    }

    let user;
    try {
      user = verifyAccessToken(token);
    } catch {
      socket.close(4001, 'Token inválido');
      return;
    }

    presenceClients.set(user.sub, {
      userId: user.sub,
      username: user.username,
      socket,
      status: 'online',
    });
    broadcastPresenceSnapshot();

    socket.on('message', (raw: Buffer) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg?.type === 'ping') {
          socket.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        } else if (msg?.type === 'presence:update') {
          const entry = presenceClients.get(user.sub);
          if (entry) {
            entry.status = String(msg.status || 'online');
            entry.missionId = msg.missionId ? String(msg.missionId) : undefined;
            entry.missionTitle = msg.missionTitle ? String(msg.missionTitle) : undefined;
            broadcastPresenceSnapshot();
          }
        }
      } catch {
        // ignore malformed json
      }
    });

    socket.on('close', () => {
      const current = presenceClients.get(user.sub);
      if (current?.socket === socket) {
        presenceClients.delete(user.sub);
        broadcastPresenceSnapshot();
      }
    });
  });

  // Real-time Yjs Pair Programming room (/collab/:roomId)
  app.get<{ Params: { roomId: string } }>(
    '/collab/:roomId',
    { websocket: true },
    (socket, req) => {
      const safeRoomId = req.params.roomId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
      if (!safeRoomId) {
        socket.close(4000, 'Sala inválida');
        return;
      }

      const room = getOrCreateRoom(safeRoomId);
      room.clients.add(socket);

      // Send initial SyncStep1 + awareness states
      const syncEnc = encoding.createEncoder();
      encoding.writeVarUint(syncEnc, MSG_SYNC);
      syncProtocol.writeSyncStep1(syncEnc, room.doc);
      socket.send(encoding.toUint8Array(syncEnc));

      const states = room.awareness.getStates();
      if (states.size > 0) {
        const awEnc = encoding.createEncoder();
        encoding.writeVarUint(awEnc, MSG_AWARENESS);
        encoding.writeVarUint8Array(
          awEnc,
          awarenessProtocol.encodeAwarenessUpdate(room.awareness, Array.from(states.keys()))
        );
        socket.send(encoding.toUint8Array(awEnc));
      }

      socket.on('message', (raw: Buffer) => {
        try {
          const data = new Uint8Array(raw);
          const decoder = decoding.createDecoder(data);
          const msgType = decoding.readVarUint(decoder);

          if (msgType === MSG_SYNC) {
            const encoder = encoding.createEncoder();
            encoding.writeVarUint(encoder, MSG_SYNC);
            syncProtocol.readSyncMessage(decoder, encoder, room.doc, socket);
            if (encoding.length(encoder) > 1) {
              socket.send(encoding.toUint8Array(encoder));
            }
          } else if (msgType === MSG_AWARENESS) {
            awarenessProtocol.applyAwarenessUpdate(
              room.awareness,
              decoding.readVarUint8Array(decoder),
              socket
            );
          }
        } catch {
          // ignore corrupted Yjs packet
        }
      });

      socket.on('close', () => {
        room.clients.delete(socket);
        if (room.clients.size === 0) {
          room.awareness.destroy();
          room.doc.destroy();
          collabRooms.delete(safeRoomId);
        }
      });
    }
  );
}
