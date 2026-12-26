import type { Server, Socket } from 'socket.io';
import { generateId, hashValue } from '../services/authService.ts';
import { store } from '../services/storeService.ts';
import { matchmaking } from '../services/matchmakingService.ts';
import {
  moderateMessage,
  sanitizeInterests,
  sanitizeText,
  SlidingWindowLimiter,
} from '../services/moderationService.ts';
import type { ChatMode, PublicStats } from '../../shared/types.ts';
import { SUPPORTED_LANGUAGES } from '../../shared/types.ts';

interface SocketSessionData {
  sessionId: string;
  mode: ChatMode;
  language: string;
  interests: string[];
  connectedAt: string;
}

const VALID_MODES = new Set<ChatMode>(['text', 'voice', 'video']);
const VALID_LANGUAGES = new Set<string>(SUPPORTED_LANGUAGES.map((l) => l.toLowerCase()));

let ioInstance: Server | null = null;
const messageLimiter = new SlidingWindowLimiter();
const queueLimiter = new SlidingWindowLimiter();
const signalLimiter = new SlidingWindowLimiter();

setInterval(() => {
  messageLimiter.prune(60_000);
  queueLimiter.prune(60_000);
  signalLimiter.prune(60_000);
}, 60_000).unref();

export function getPublicStats(): PublicStats {
  const mm = matchmaking.getStats();
  const onlineUsers = ioInstance ? ioInstance.engine.clientsCount : 0;
  return {
    onlineUsers,
    queuedUsers: mm.queuedUsers,
    activeTextChats: mm.activeTextChats,
    activeVoiceChats: mm.activeVoiceChats,
    activeVideoChats: mm.activeVideoChats,
    totalVisitors: store.getTotalVisitors(),
    storageEngine: store.getStorageEngine(),
  };
}

export function broadcastStats(): void {
  if (!ioInstance) return;
  ioInstance.emit('stats:update', getPublicStats());
}

export function forceDisconnectSession(sessionId: string, reason: string): boolean {
  if (!ioInstance) return false;
  const socketId = matchmaking.getSocketBySession(sessionId);
  if (!socketId) return false;
  const socket = ioInstance.sockets.sockets.get(socketId);
  if (!socket) return false;

  const room = matchmaking.getRoomBySocket(socketId);
  if (room) {
    const partner = matchmaking.getPartner(room.roomId, socketId);
    matchmaking.closeRoom(room.roomId);
    if (partner) {
      ioInstance.to(partner.socketId).emit('match:ended', {
        roomId: room.roomId,
        reason: 'partner_disconnected',
      });
      void syncSocketActiveState(ioInstance.sockets.sockets.get(partner.socketId), 'idle');
    }
  }

  matchmaking.removeFromQueue(socketId);
  socket.emit('session:terminated', { reason });
  socket.disconnect(true);
  broadcastStats();
  return true;
}

async function syncSocketActiveState(
  socket: Socket | undefined,
  status: 'idle' | 'queued' | 'matched',
  roomId?: string
): Promise<void> {
  if (!socket) return;
  const data = socket.data.sc as SocketSessionData | undefined;
  if (!data) return;
  await store.upsertActiveUser({
    socketId: socket.id,
    sessionId: data.sessionId,
    mode: data.mode,
    status,
    roomId,
    language: data.language,
    interestsCount: data.interests.length,
    connectedAt: data.connectedAt,
  });
}

function leaveCurrentRoom(io: Server, socket: Socket, reason: 'partner_left' | 'partner_next' | 'partner_disconnected'): void {
  const room = matchmaking.getRoomBySocket(socket.id);
  if (!room) return;

  const partner = matchmaking.getPartner(room.roomId, socket.id);
  matchmaking.closeRoom(room.roomId);
  socket.leave(room.roomId);

  if (partner) {
    const partnerSocket = io.sockets.sockets.get(partner.socketId);
    partnerSocket?.leave(room.roomId);
    io.to(partner.socketId).emit('match:ended', {
      roomId: room.roomId,
      reason,
    });
    void syncSocketActiveState(partnerSocket, 'idle');
  }
}

export function attachSocketHandlers(io: Server): void {
  ioInstance = io;

  // Authenticate anonymous socket handshake when credentials are provided,
  // while still allowing homepage guests to subscribe to real online user counts.
  io.use(async (socket, next) => {
    try {
      const sessionId = String(socket.handshake.auth?.sessionId ?? '').trim();
      const sessionToken = String(socket.handshake.auth?.sessionToken ?? '').trim();

      if (sessionId && sessionToken) {
        const session = await store.getSession(sessionId);
        if (session && session.tokenHash === hashValue(sessionToken)) {
          const banned = await store.isSessionGloballyBanned(sessionId);
          if (banned) {
            next(new Error('SESSION_SUSPENDED'));
            return;
          }
          socket.data.sc = {
            sessionId: session.sessionId,
            mode: session.mode,
            language: session.language,
            interests: session.interests,
            connectedAt: new Date().toISOString(),
          } satisfies SocketSessionData;
        }
      }
      next();
    } catch {
      next();
    }
  });

  io.on('connection', (socket: Socket) => {
    const initial = socket.data.sc as SocketSessionData | undefined;
    if (initial) {
      matchmaking.registerSocket(initial.sessionId, socket.id);
      void syncSocketActiveState(socket, 'idle');
    }

    // Send live server stats immediately
    socket.emit('stats:update', getPublicStats());
    broadcastStats();

    // Allow attaching/refreshing verified anonymous session after homepage load
    socket.on(
      'session:attach',
      async (
        payload: { sessionId?: string; sessionToken?: string },
        ack?: (res: { ok: boolean; error?: string }) => void
      ) => {
        try {
          const sessionId = sanitizeText(String(payload?.sessionId ?? ''), 64);
          const sessionToken = sanitizeText(String(payload?.sessionToken ?? ''), 128);
          if (!sessionId || !sessionToken) {
            ack?.({ ok: false, error: 'Missing session credentials.' });
            return;
          }

          const session = await store.getSession(sessionId);
          if (!session || session.tokenHash !== hashValue(sessionToken)) {
            ack?.({ ok: false, error: 'Invalid session credentials.' });
            return;
          }

          const banned = await store.isSessionGloballyBanned(sessionId);
          if (banned) {
            ack?.({ ok: false, error: 'This session is suspended.' });
            socket.emit('session:terminated', {
              reason: 'Your session has been suspended by moderation.',
            });
            socket.disconnect(true);
            return;
          }

          socket.data.sc = {
            sessionId: session.sessionId,
            mode: session.mode,
            language: session.language,
            interests: session.interests,
            connectedAt: new Date().toISOString(),
          } satisfies SocketSessionData;

          matchmaking.registerSocket(session.sessionId, socket.id);
          await syncSocketActiveState(socket, 'idle');
          broadcastStats();
          ack?.({ ok: true });
        } catch {
          ack?.({ ok: false, error: 'Could not attach session.' });
        }
      }
    );

    // Join matchmaking queue
    socket.on(
      'queue:join',
      async (
        payload: { mode?: ChatMode; language?: string; interests?: unknown },
        ack?: (res: { ok: boolean; status?: 'queued' | 'matched'; error?: string }) => void
      ) => {
        const sc = socket.data.sc as SocketSessionData | undefined;
        if (!sc) {
          ack?.({ ok: false, error: 'Please start an anonymous session first.' });
          return;
        }

        if (!queueLimiter.check(sc.sessionId, 15, 60_000)) {
          await store.logModerationEvent({
            type: 'rate_limited',
            severity: 'warning',
            sessionId: sc.sessionId,
            details: 'Matchmaking queue rate limit reached.',
          });
          ack?.({ ok: false, error: 'Too many match requests. Please pause briefly.' });
          return;
        }

        const banned = await store.isSessionGloballyBanned(sc.sessionId);
        if (banned) {
          ack?.({ ok: false, error: 'This session is suspended.' });
          return;
        }

        const requestedMode = payload?.mode;
        if (!requestedMode || !VALID_MODES.has(requestedMode)) {
          ack?.({ ok: false, error: 'Invalid chat mode.' });
          return;
        }

        const rawLang = sanitizeText(String(payload?.language ?? 'Worldwide'), 40);
        const language = VALID_LANGUAGES.has(rawLang.toLowerCase()) ? rawLang : 'Worldwide';
        const interests = sanitizeInterests(payload?.interests);

        // Leave any previous room before queuing for a potentially different mode
        leaveCurrentRoom(io, socket, 'partner_left');

        sc.mode = requestedMode;
        sc.language = language;
        sc.interests = interests;
        await store.updateSessionPreferences(sc.sessionId, {
          mode: requestedMode,
          language,
          interests,
        });

        const room = await matchmaking.enqueueOrMatch({
          socketId: socket.id,
          sessionId: sc.sessionId,
          mode: requestedMode,
          language,
          interests,
          joinedAt: Date.now(),
        });

        if (!room) {
          await syncSocketActiveState(socket, 'queued');
          socket.emit('queue:waiting', { mode: requestedMode });
          broadcastStats();
          ack?.({ ok: true, status: 'queued' });
          return;
        }

        // Join both sockets into the private room
        const [first, second] = room.participants;
        const firstSocket = io.sockets.sockets.get(first.socketId);
        const secondSocket = io.sockets.sockets.get(second.socketId);

        if (!firstSocket || !secondSocket) {
          // Handle race where a peer dropped right before room join
          matchmaking.closeRoom(room.roomId);
          const survivor = firstSocket ?? secondSocket;
          if (survivor && survivor.data.sc) {
            const sData = survivor.data.sc as SocketSessionData;
            await matchmaking.enqueueOrMatch({
              socketId: survivor.id,
              sessionId: sData.sessionId,
              mode: sData.mode,
              language: sData.language,
              interests: sData.interests,
              joinedAt: Date.now(),
            });
            survivor.emit('queue:waiting', { mode: sData.mode });
            await syncSocketActiveState(survivor, 'queued');
          }
          broadcastStats();
          return;
        }

        firstSocket.join(room.roomId);
        secondSocket.join(room.roomId);

        await Promise.all([
          syncSocketActiveState(firstSocket, 'matched', room.roomId),
          syncSocketActiveState(secondSocket, 'matched', room.roomId),
        ]);

        firstSocket.emit('match:found', {
          roomId: room.roomId,
          mode: room.mode,
          partnerSessionId: second.sessionId,
          initiator: true,
          sharedInterests: room.sharedInterests,
          partnerLanguage: second.language,
          connectedAt: room.createdAt,
        });

        secondSocket.emit('match:found', {
          roomId: room.roomId,
          mode: room.mode,
          partnerSessionId: first.sessionId,
          initiator: false,
          sharedInterests: room.sharedInterests,
          partnerLanguage: first.language,
          connectedAt: room.createdAt,
        });

        broadcastStats();
        ack?.({ ok: true, status: 'matched' });
      }
    );

    socket.on('queue:cancel', async () => {
      matchmaking.removeFromQueue(socket.id);
      await syncSocketActiveState(socket, 'idle');
      broadcastStats();
    });

    // Real-time text messaging (NEVER persisted permanently in DB)
    socket.on(
      'chat:message',
      async (
        payload: { roomId?: string; text?: string },
        ack?: (res: { ok: boolean; error?: string; message?: Record<string, unknown> }) => void
      ) => {
        const sc = socket.data.sc as SocketSessionData | undefined;
        if (!sc) {
          ack?.({ ok: false, error: 'Session required.' });
          return;
        }

        const roomId = sanitizeText(String(payload?.roomId ?? ''), 64);
        if (!roomId || !matchmaking.isMemberOfRoom(roomId, socket.id)) {
          ack?.({ ok: false, error: 'You are not connected to this conversation.' });
          return;
        }

        if (!messageLimiter.check(`${sc.sessionId}:msg`, 12, 5_000)) {
          await store.logModerationEvent({
            type: 'spam_blocked',
            severity: 'warning',
            sessionId: sc.sessionId,
            details: 'Message flood rate limit triggered.',
          });
          ack?.({ ok: false, error: 'You are sending messages too fast. Please slow down.' });
          return;
        }

        const modResult = moderateMessage(String(payload?.text ?? ''));
        if (!modResult.allowed) {
          if (modResult.moderated) {
            await store.logModerationEvent({
              type: 'content_filtered',
              severity: modResult.severity ?? 'warning',
              sessionId: sc.sessionId,
              details: `Blocked message: ${modResult.reason ?? 'safety rule'}`,
            });
          }
          ack?.({ ok: false, error: modResult.reason ?? 'Message blocked.' });
          return;
        }

        const message = {
          id: generateId('msg'),
          roomId,
          senderSessionId: sc.sessionId,
          text: modResult.sanitized,
          timestamp: new Date().toISOString(),
          moderated: modResult.moderated,
        };

        const partner = matchmaking.getPartner(roomId, socket.id);
        if (partner) {
          io.to(partner.socketId).emit('chat:message', { ...message, isSelf: false });
        }

        ack?.({ ok: true, message: { ...message, isSelf: true } });
      }
    );

    socket.on('chat:typing', (payload: { roomId?: string; isTyping?: boolean }) => {
      const roomId = sanitizeText(String(payload?.roomId ?? ''), 64);
      if (!roomId || !matchmaking.isMemberOfRoom(roomId, socket.id)) return;
      const partner = matchmaking.getPartner(roomId, socket.id);
      if (!partner) return;
      io.to(partner.socketId).emit('chat:typing', {
        roomId,
        isTyping: Boolean(payload?.isTyping),
      });
    });

    socket.on('chat:end', async () => {
      matchmaking.removeFromQueue(socket.id);
      leaveCurrentRoom(io, socket, 'partner_left');
      await syncSocketActiveState(socket, 'idle');
      broadcastStats();
    });

    socket.on('chat:next', async () => {
      const sc = socket.data.sc as SocketSessionData | undefined;
      if (!sc) return;
      leaveCurrentRoom(io, socket, 'partner_next');
      await syncSocketActiveState(socket, 'idle');
      broadcastStats();
    });

    // Authorized WebRTC signaling relay
    const relaySignal = (
      eventName: 'webrtc:ready' | 'webrtc:offer' | 'webrtc:answer' | 'webrtc:ice-candidate',
      payload: Record<string, unknown>
    ) => {
      const sc = socket.data.sc as SocketSessionData | undefined;
      if (!sc) return;
      const roomId = sanitizeText(String(payload?.roomId ?? ''), 64);
      if (!roomId || !matchmaking.isMemberOfRoom(roomId, socket.id)) return;

      const room = matchmaking.getRoom(roomId);
      if (!room || room.mode === 'text') return;

      if (!signalLimiter.check(`${sc.sessionId}:sig`, 120, 15_000)) return;

      const partner = matchmaking.getPartner(roomId, socket.id);
      if (!partner) return;

      io.to(partner.socketId).emit(eventName, payload);
    };

    socket.on('webrtc:ready', (payload: Record<string, unknown>) =>
      relaySignal('webrtc:ready', payload ?? {})
    );
    socket.on('webrtc:offer', (payload: Record<string, unknown>) =>
      relaySignal('webrtc:offer', payload ?? {})
    );
    socket.on('webrtc:answer', (payload: Record<string, unknown>) =>
      relaySignal('webrtc:answer', payload ?? {})
    );
    socket.on('webrtc:ice-candidate', (payload: Record<string, unknown>) =>
      relaySignal('webrtc:ice-candidate', payload ?? {})
    );

    socket.on('disconnect', async () => {
      const sc = socket.data.sc as SocketSessionData | undefined;
      leaveCurrentRoom(io, socket, 'partner_disconnected');
      matchmaking.removeFromQueue(socket.id);
      if (sc) {
        matchmaking.unregisterSocket(sc.sessionId, socket.id);
      }
      await store.removeActiveUser(socket.id);
      broadcastStats();
    });
  });
}
