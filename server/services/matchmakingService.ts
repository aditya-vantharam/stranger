import { generateId } from './authService.ts';
import { store } from './storeService.ts';
import type { ChatMode } from '../../shared/types.ts';

export interface QueueEntry {
  socketId: string;
  sessionId: string;
  mode: ChatMode;
  language: string;
  interests: string[];
  joinedAt: number;
}

export interface ActiveRoom {
  roomId: string;
  mode: ChatMode;
  participants: Array<{
    socketId: string;
    sessionId: string;
    language: string;
    interests: string[];
  }>;
  sharedInterests: string[];
  createdAt: string;
}

export class MatchmakingService {
  private queues: Record<ChatMode, QueueEntry[]> = {
    text: [],
    voice: [],
    video: [],
  };

  private rooms = new Map<string, ActiveRoom>();
  private socketToRoom = new Map<string, string>();
  private sessionToSocket = new Map<string, string>();
  private recentPartners = new Map<string, string[]>();

  public registerSocket(sessionId: string, socketId: string): void {
    this.sessionToSocket.set(sessionId, socketId);
  }

  public unregisterSocket(sessionId: string, socketId: string): void {
    if (this.sessionToSocket.get(sessionId) === socketId) {
      this.sessionToSocket.delete(sessionId);
    }
    this.removeFromQueue(socketId);
  }

  public getSocketBySession(sessionId: string): string | undefined {
    return this.sessionToSocket.get(sessionId);
  }

  public isQueued(socketId: string): boolean {
    return (['text', 'voice', 'video'] as ChatMode[]).some((mode) =>
      this.queues[mode].some((entry) => entry.socketId === socketId)
    );
  }

  public removeFromQueue(socketId: string): void {
    for (const mode of ['text', 'voice', 'video'] as ChatMode[]) {
      this.queues[mode] = this.queues[mode].filter((entry) => entry.socketId !== socketId);
    }
  }

  public getRoomBySocket(socketId: string): ActiveRoom | null {
    const roomId = this.socketToRoom.get(socketId);
    if (!roomId) return null;
    return this.rooms.get(roomId) ?? null;
  }

  public getRoom(roomId: string): ActiveRoom | null {
    return this.rooms.get(roomId) ?? null;
  }

  public getPartner(roomId: string, socketId: string) {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    return room.participants.find((p) => p.socketId !== socketId) ?? null;
  }

  public isMemberOfRoom(roomId: string, socketId: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    return room.participants.some((p) => p.socketId === socketId);
  }

  public closeRoom(roomId: string): ActiveRoom | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    this.rooms.delete(roomId);
    for (const p of room.participants) {
      if (this.socketToRoom.get(p.socketId) === roomId) {
        this.socketToRoom.delete(p.socketId);
      }
    }
    return room;
  }

  private rememberPair(sessionA: string, sessionB: string): void {
    const push = (owner: string, partner: string) => {
      const list = (this.recentPartners.get(owner) ?? []).filter((id) => id !== partner);
      list.unshift(partner);
      if (list.length > 5) list.length = 5;
      this.recentPartners.set(owner, list);
    };
    push(sessionA, sessionB);
    push(sessionB, sessionA);
  }

  private wereRecentlyMatched(sessionA: string, sessionB: string): boolean {
    const recentA = this.recentPartners.get(sessionA) ?? [];
    return recentA.includes(sessionB);
  }

  private computeSharedInterests(a: string[], b: string[]): string[] {
    const setB = new Set(b.map((item) => item.toLowerCase()));
    return a.filter((item) => setB.has(item.toLowerCase()));
  }

  private scoreCandidate(entry: QueueEntry, candidate: QueueEntry): number {
    let score = 0;

    // Language affinity
    const langA = entry.language.toLowerCase();
    const langB = candidate.language.toLowerCase();
    if (langA === langB && langA !== 'worldwide') {
      score += 40;
    } else if (langA === 'worldwide' || langB === 'worldwide') {
      score += 15;
    } else {
      score += 5;
    }

    // Shared interests bonus
    const shared = this.computeSharedInterests(entry.interests, candidate.interests);
    score += Math.min(shared.length * 18, 60);

    // Avoid repeat partner when possible
    if (this.wereRecentlyMatched(entry.sessionId, candidate.sessionId)) {
      score -= 80;
    }

    // Waiting time fairness bonus
    const waitedSec = (Date.now() - candidate.joinedAt) / 1000;
    score += Math.min(waitedSec, 20);

    // Small jitter for randomness among equal candidates
    score += Math.random() * 8;

    return score;
  }

  public async enqueueOrMatch(entry: QueueEntry): Promise<ActiveRoom | null> {
    // Prevent incompatible or duplicate queue membership
    this.removeFromQueue(entry.socketId);

    const modeQueue = this.queues[entry.mode];
    const eligible: Array<{ candidate: QueueEntry; score: number }> = [];

    for (const candidate of modeQueue) {
      // Prevent self-matching by socket or session
      if (candidate.socketId === entry.socketId || candidate.sessionId === entry.sessionId) {
        continue;
      }
      // Check blocks (pair or global)
      const blocked = await store.isBlockedPair(entry.sessionId, candidate.sessionId);
      if (blocked) continue;

      const score = this.scoreCandidate(entry, candidate);
      eligible.push({ candidate, score });
    }

    if (eligible.length === 0) {
      modeQueue.push(entry);
      return null;
    }

    // Pick best scoring eligible candidate; if only recent partner exists and another waits, prefer non-recent
    eligible.sort((a, b) => b.score - a.score);
    const chosen = eligible[0].candidate;

    // Remove chosen from queue
    this.queues[entry.mode] = modeQueue.filter((c) => c.socketId !== chosen.socketId);

    const sharedInterests = this.computeSharedInterests(entry.interests, chosen.interests);
    const roomId = generateId('rm');
    const room: ActiveRoom = {
      roomId,
      mode: entry.mode,
      participants: [
        {
          socketId: chosen.socketId,
          sessionId: chosen.sessionId,
          language: chosen.language,
          interests: chosen.interests,
        },
        {
          socketId: entry.socketId,
          sessionId: entry.sessionId,
          language: entry.language,
          interests: entry.interests,
        },
      ],
      sharedInterests,
      createdAt: new Date().toISOString(),
    };

    this.rooms.set(roomId, room);
    this.socketToRoom.set(chosen.socketId, roomId);
    this.socketToRoom.set(entry.socketId, roomId);
    this.rememberPair(chosen.sessionId, entry.sessionId);

    return room;
  }

  public getStats() {
    let activeTextChats = 0;
    let activeVoiceChats = 0;
    let activeVideoChats = 0;
    for (const room of this.rooms.values()) {
      if (room.mode === 'text') activeTextChats += 1;
      if (room.mode === 'voice') activeVoiceChats += 1;
      if (room.mode === 'video') activeVideoChats += 1;
    }
    const queuedUsers =
      this.queues.text.length + this.queues.voice.length + this.queues.video.length;

    return {
      queuedUsers,
      activeTextChats,
      activeVoiceChats,
      activeVideoChats,
    };
  }
}

export const matchmaking = new MatchmakingService();
