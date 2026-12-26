import { isMongoConnected, getStorageEngine } from '../config/database.ts';
import { AnonymousSessionModel } from '../models/AnonymousSession.ts';
import { ActiveUserModel } from '../models/ActiveUser.ts';
import { ReportModel } from '../models/Report.ts';
import { BlockedUserModel } from '../models/BlockedUser.ts';
import { AdminAccountModel } from '../models/AdminAccount.ts';
import { ModerationEventModel } from '../models/ModerationEvent.ts';
import { generateId } from './authService.ts';
import type {
  ActiveSessionDTO,
  AdminRole,
  AdminUserDTO,
  BlockedUserDTO,
  ChatMode,
  ModerationEventDTO,
  ReportCategory,
  ReportDTO,
  ReportStatus,
} from '../../shared/types.ts';

interface StoredSession {
  sessionId: string;
  tokenHash: string;
  mode: ChatMode;
  language: string;
  interests: string[];
  ageConfirmed: boolean;
  ipHash: string;
  active: boolean;
  bannedUntil: Date | null;
  createdAt: Date;
  lastSeenAt: Date;
}

interface StoredAdmin {
  adminId: string;
  email: string;
  passwordHash: string;
  role: AdminRole;
  createdAt: Date;
  lastLoginAt?: Date;
}

class StoreService {
  private sessions = new Map<string, StoredSession>();
  private activeUsers = new Map<string, ActiveSessionDTO>();
  private reports = new Map<string, ReportDTO>();
  private blocks = new Map<string, BlockedUserDTO & { ipHash?: string }>();
  private admins = new Map<string, StoredAdmin>();
  private events: ModerationEventDTO[] = [];
  private totalVisitors = 0;

  public getStorageEngine(): 'mongodb' | 'memory' {
    return getStorageEngine();
  }

  public getTotalVisitors(): number {
    return this.totalVisitors;
  }

  public async initializeVisitorCount(): Promise<void> {
    if (isMongoConnected()) {
      try {
        this.totalVisitors = await AnonymousSessionModel.countDocuments();
      } catch {
        // Keep in-memory count
      }
    }
  }

  // ===== Anonymous Sessions =====
  public async createSession(data: Omit<StoredSession, 'createdAt' | 'lastSeenAt' | 'active' | 'bannedUntil'>): Promise<StoredSession> {
    const now = new Date();
    const record: StoredSession = {
      ...data,
      active: true,
      bannedUntil: null,
      createdAt: now,
      lastSeenAt: now,
    };
    this.totalVisitors += 1;

    if (isMongoConnected()) {
      await AnonymousSessionModel.create({
        sessionId: record.sessionId,
        tokenHash: record.tokenHash,
        mode: record.mode,
        language: record.language,
        interests: record.interests,
        ageConfirmed: record.ageConfirmed,
        ipHash: record.ipHash,
        active: true,
        lastSeenAt: now,
      });
    } else {
      this.sessions.set(record.sessionId, record);
    }

    return record;
  }

  public async getSession(sessionId: string): Promise<StoredSession | null> {
    if (isMongoConnected()) {
      const doc = await AnonymousSessionModel.findOne({ sessionId }).lean();
      if (!doc) return null;
      return {
        sessionId: doc.sessionId,
        tokenHash: doc.tokenHash,
        mode: doc.mode as ChatMode,
        language: doc.language ?? 'Worldwide',
        interests: Array.isArray(doc.interests) ? doc.interests : [],
        ageConfirmed: Boolean(doc.ageConfirmed),
        ipHash: doc.ipHash ?? '',
        active: Boolean(doc.active),
        bannedUntil: doc.bannedUntil ? new Date(doc.bannedUntil) : null,
        createdAt: new Date(doc.createdAt ?? Date.now()),
        lastSeenAt: new Date(doc.lastSeenAt ?? Date.now()),
      };
    }
    return this.sessions.get(sessionId) ?? null;
  }

  public async updateSessionPreferences(
    sessionId: string,
    updates: { mode?: ChatMode; language?: string; interests?: string[]; ageConfirmed?: boolean }
  ): Promise<StoredSession | null> {
    const now = new Date();
    if (isMongoConnected()) {
      const doc = await AnonymousSessionModel.findOneAndUpdate(
        { sessionId },
        { $set: { ...updates, lastSeenAt: now } },
        { new: true }
      ).lean();
      if (!doc) return null;
      return {
        sessionId: doc.sessionId,
        tokenHash: doc.tokenHash,
        mode: doc.mode as ChatMode,
        language: doc.language ?? 'Worldwide',
        interests: Array.isArray(doc.interests) ? doc.interests : [],
        ageConfirmed: Boolean(doc.ageConfirmed),
        ipHash: doc.ipHash ?? '',
        active: Boolean(doc.active),
        bannedUntil: doc.bannedUntil ? new Date(doc.bannedUntil) : null,
        createdAt: new Date(doc.createdAt ?? Date.now()),
        lastSeenAt: new Date(doc.lastSeenAt ?? Date.now()),
      };
    }

    const existing = this.sessions.get(sessionId);
    if (!existing) return null;
    const updated: StoredSession = { ...existing, ...updates, lastSeenAt: now };
    this.sessions.set(sessionId, updated);
    return updated;
  }

  public async setSessionBan(sessionId: string, bannedUntil: Date | null): Promise<void> {
    if (isMongoConnected()) {
      await AnonymousSessionModel.updateOne({ sessionId }, { $set: { bannedUntil } });
    } else {
      const s = this.sessions.get(sessionId);
      if (s) s.bannedUntil = bannedUntil;
    }
  }

  // ===== Active Users (synced from live sockets) =====
  public async upsertActiveUser(user: ActiveSessionDTO): Promise<void> {
    this.activeUsers.set(user.socketId, user);
    if (isMongoConnected()) {
      try {
        await ActiveUserModel.findOneAndUpdate(
          { socketId: user.socketId },
          {
            $set: {
              socketId: user.socketId,
              sessionId: user.sessionId,
              mode: user.mode,
              status: user.status,
              roomId: user.roomId ?? null,
              language: user.language,
              interestsCount: user.interestsCount,
              connectedAt: new Date(user.connectedAt),
            },
          },
          { upsert: true }
        );
      } catch {
        // Non-fatal sync error
      }
    }
  }

  public async removeActiveUser(socketId: string): Promise<void> {
    this.activeUsers.delete(socketId);
    if (isMongoConnected()) {
      try {
        await ActiveUserModel.deleteOne({ socketId });
      } catch {
        // Non-fatal sync error
      }
    }
  }

  public async clearActiveUsers(): Promise<void> {
    this.activeUsers.clear();
    if (isMongoConnected()) {
      try {
        await ActiveUserModel.deleteMany({});
      } catch {
        // Ignore startup cleanup error
      }
    }
  }

  public getActiveUsers(): ActiveSessionDTO[] {
    return Array.from(this.activeUsers.values());
  }

  // ===== Reports =====
  public async createReport(input: {
    reporterSessionId: string;
    reportedSessionId: string;
    roomId?: string;
    mode: ChatMode;
    category: ReportCategory;
    description: string;
  }): Promise<ReportDTO> {
    const now = new Date();
    const report: ReportDTO = {
      reportId: generateId('rpt'),
      reporterSessionId: input.reporterSessionId,
      reportedSessionId: input.reportedSessionId,
      roomId: input.roomId,
      mode: input.mode,
      category: input.category,
      description: input.description,
      status: 'open',
      adminNotes: '',
      createdAt: now.toISOString(),
    };

    if (isMongoConnected()) {
      await ReportModel.create({
        reportId: report.reportId,
        reporterSessionId: report.reporterSessionId,
        reportedSessionId: report.reportedSessionId,
        roomId: report.roomId ?? null,
        mode: report.mode,
        category: report.category,
        description: report.description,
        status: report.status,
      });
    } else {
      this.reports.set(report.reportId, report);
    }

    return report;
  }

  public async listReports(statusFilter?: ReportStatus): Promise<ReportDTO[]> {
    if (isMongoConnected()) {
      const query = statusFilter ? { status: statusFilter } : {};
      const docs = await ReportModel.find(query).sort({ createdAt: -1 }).limit(200).lean();
      return docs.map((d) => ({
        reportId: d.reportId,
        reporterSessionId: d.reporterSessionId,
        reportedSessionId: d.reportedSessionId,
        roomId: d.roomId ?? undefined,
        mode: d.mode as ChatMode,
        category: d.category as ReportCategory,
        description: d.description ?? '',
        status: d.status as ReportStatus,
        adminNotes: d.adminNotes ?? '',
        createdAt: new Date(d.createdAt ?? Date.now()).toISOString(),
        resolvedAt: d.resolvedAt ? new Date(d.resolvedAt).toISOString() : undefined,
      }));
    }

    const all = Array.from(this.reports.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    return statusFilter ? all.filter((r) => r.status === statusFilter) : all;
  }

  public async updateReport(
    reportId: string,
    updates: { status?: ReportStatus; adminNotes?: string }
  ): Promise<ReportDTO | null> {
    const resolvedAt =
      updates.status === 'resolved' || updates.status === 'dismissed' ? new Date() : undefined;

    if (isMongoConnected()) {
      const doc = await ReportModel.findOneAndUpdate(
        { reportId },
        {
          $set: {
            ...(updates.status ? { status: updates.status } : {}),
            ...(updates.adminNotes !== undefined ? { adminNotes: updates.adminNotes } : {}),
            ...(resolvedAt ? { resolvedAt } : {}),
          },
        },
        { new: true }
      ).lean();
      if (!doc) return null;
      return {
        reportId: doc.reportId,
        reporterSessionId: doc.reporterSessionId,
        reportedSessionId: doc.reportedSessionId,
        roomId: doc.roomId ?? undefined,
        mode: doc.mode as ChatMode,
        category: doc.category as ReportCategory,
        description: doc.description ?? '',
        status: doc.status as ReportStatus,
        adminNotes: doc.adminNotes ?? '',
        createdAt: new Date(doc.createdAt ?? Date.now()).toISOString(),
        resolvedAt: doc.resolvedAt ? new Date(doc.resolvedAt).toISOString() : undefined,
      };
    }

    const existing = this.reports.get(reportId);
    if (!existing) return null;
    const updated: ReportDTO = {
      ...existing,
      ...(updates.status ? { status: updates.status } : {}),
      ...(updates.adminNotes !== undefined ? { adminNotes: updates.adminNotes } : {}),
      ...(resolvedAt ? { resolvedAt: resolvedAt.toISOString() } : {}),
    };
    this.reports.set(reportId, updated);
    return updated;
  }

  public async countReports(): Promise<{ total: number; open: number }> {
    if (isMongoConnected()) {
      const [total, open] = await Promise.all([
        ReportModel.countDocuments(),
        ReportModel.countDocuments({ status: { $in: ['open', 'reviewing'] } }),
      ]);
      return { total, open };
    }
    const all = Array.from(this.reports.values());
    return {
      total: all.length,
      open: all.filter((r) => r.status === 'open' || r.status === 'reviewing').length,
    };
  }

  // ===== Blocks =====
  public async createBlock(input: {
    blockerSessionId: string;
    blockedSessionId: string;
    scope: 'pair' | 'global';
    reason: string;
    blockedBy: 'user' | 'admin';
    ipHash?: string;
    expiresAt?: Date | null;
  }): Promise<BlockedUserDTO> {
    const now = new Date();
    const block: BlockedUserDTO & { ipHash?: string } = {
      blockId: generateId('blk'),
      blockerSessionId: input.blockerSessionId,
      blockedSessionId: input.blockedSessionId,
      scope: input.scope,
      reason: input.reason,
      blockedBy: input.blockedBy,
      ipHash: input.ipHash,
      expiresAt: input.expiresAt ? input.expiresAt.toISOString() : undefined,
      createdAt: now.toISOString(),
    };

    if (isMongoConnected()) {
      await BlockedUserModel.create({
        blockId: block.blockId,
        blockerSessionId: block.blockerSessionId,
        blockedSessionId: block.blockedSessionId,
        scope: block.scope,
        reason: block.reason,
        blockedBy: block.blockedBy,
        ipHash: block.ipHash ?? null,
        expiresAt: input.expiresAt ?? null,
      });
    } else {
      this.blocks.set(block.blockId, block);
    }

    if (block.scope === 'global') {
      await this.setSessionBan(
        block.blockedSessionId,
        input.expiresAt ?? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      );
    }

    const { ipHash: _omitted, ...dto } = block;
    return dto;
  }

  public async listBlocks(): Promise<BlockedUserDTO[]> {
    if (isMongoConnected()) {
      const docs = await BlockedUserModel.find().sort({ createdAt: -1 }).limit(200).lean();
      return docs.map((d) => ({
        blockId: d.blockId,
        blockerSessionId: d.blockerSessionId,
        blockedSessionId: d.blockedSessionId,
        scope: d.scope as 'pair' | 'global',
        reason: d.reason ?? '',
        blockedBy: d.blockedBy as 'user' | 'admin',
        expiresAt: d.expiresAt ? new Date(d.expiresAt).toISOString() : undefined,
        createdAt: new Date(d.createdAt ?? Date.now()).toISOString(),
      }));
    }

    return Array.from(this.blocks.values())
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map(({ ipHash: _omitted, ...dto }) => dto);
  }

  public async removeBlock(blockId: string): Promise<boolean> {
    if (isMongoConnected()) {
      const existing = await BlockedUserModel.findOneAndDelete({ blockId }).lean();
      if (existing?.scope === 'global') {
        await this.setSessionBan(existing.blockedSessionId, null);
      }
      return Boolean(existing);
    }
    const existing = this.blocks.get(blockId);
    if (!existing) return false;
    this.blocks.delete(blockId);
    if (existing.scope === 'global') {
      await this.setSessionBan(existing.blockedSessionId, null);
    }
    return true;
  }

  public async isBlockedPair(sessionA: string, sessionB: string): Promise<boolean> {
    const now = new Date();
    if (isMongoConnected()) {
      const match = await BlockedUserModel.exists({
        $and: [
          { $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] },
          {
            $or: [
              { scope: 'global', blockedSessionId: { $in: [sessionA, sessionB] } },
              { scope: 'pair', blockerSessionId: sessionA, blockedSessionId: sessionB },
              { scope: 'pair', blockerSessionId: sessionB, blockedSessionId: sessionA },
            ],
          },
        ],
      });
      return Boolean(match);
    }

    for (const block of this.blocks.values()) {
      if (block.expiresAt && new Date(block.expiresAt) <= now) continue;
      if (
        block.scope === 'global' &&
        (block.blockedSessionId === sessionA || block.blockedSessionId === sessionB)
      ) {
        return true;
      }
      if (
        block.scope === 'pair' &&
        ((block.blockerSessionId === sessionA && block.blockedSessionId === sessionB) ||
          (block.blockerSessionId === sessionB && block.blockedSessionId === sessionA))
      ) {
        return true;
      }
    }
    return false;
  }

  public async isSessionGloballyBanned(sessionId: string): Promise<boolean> {
    const now = new Date();
    if (isMongoConnected()) {
      const match = await BlockedUserModel.exists({
        scope: 'global',
        blockedSessionId: sessionId,
        $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
      });
      return Boolean(match);
    }
    for (const block of this.blocks.values()) {
      if (block.scope !== 'global') continue;
      if (block.blockedSessionId !== sessionId) continue;
      if (block.expiresAt && new Date(block.expiresAt) <= now) continue;
      return true;
    }
    return false;
  }

  public async countBlocks(): Promise<number> {
    if (isMongoConnected()) {
      return BlockedUserModel.countDocuments();
    }
    return this.blocks.size;
  }

  // ===== Admin Accounts =====
  public async countAdmins(): Promise<number> {
    if (isMongoConnected()) {
      return AdminAccountModel.countDocuments();
    }
    return this.admins.size;
  }

  public async createAdmin(input: {
    email: string;
    passwordHash: string;
    role: AdminRole;
  }): Promise<AdminUserDTO> {
    const now = new Date();
    const record: StoredAdmin = {
      adminId: generateId('adm'),
      email: input.email.toLowerCase().trim(),
      passwordHash: input.passwordHash,
      role: input.role,
      createdAt: now,
    };

    if (isMongoConnected()) {
      await AdminAccountModel.create(record);
    } else {
      this.admins.set(record.email, record);
    }

    return {
      adminId: record.adminId,
      email: record.email,
      role: record.role,
      createdAt: now.toISOString(),
    };
  }

  public async findAdminByEmail(email: string): Promise<StoredAdmin | null> {
    const normalized = email.toLowerCase().trim();
    if (isMongoConnected()) {
      const doc = await AdminAccountModel.findOne({ email: normalized }).lean();
      if (!doc) return null;
      return {
        adminId: doc.adminId,
        email: doc.email,
        passwordHash: doc.passwordHash,
        role: doc.role as AdminRole,
        createdAt: new Date(doc.createdAt ?? Date.now()),
        lastLoginAt: doc.lastLoginAt ? new Date(doc.lastLoginAt) : undefined,
      };
    }
    return this.admins.get(normalized) ?? null;
  }

  public async recordAdminLogin(email: string): Promise<void> {
    const normalized = email.toLowerCase().trim();
    const now = new Date();
    if (isMongoConnected()) {
      await AdminAccountModel.updateOne({ email: normalized }, { $set: { lastLoginAt: now } });
    } else {
      const admin = this.admins.get(normalized);
      if (admin) admin.lastLoginAt = now;
    }
  }

  // ===== Moderation Events =====
  public async logModerationEvent(input: {
    type: ModerationEventDTO['type'];
    severity: ModerationEventDTO['severity'];
    sessionId?: string;
    adminId?: string;
    details: string;
  }): Promise<ModerationEventDTO> {
    const event: ModerationEventDTO = {
      eventId: generateId('evt'),
      type: input.type,
      severity: input.severity,
      sessionId: input.sessionId,
      adminId: input.adminId,
      details: input.details.slice(0, 500),
      createdAt: new Date().toISOString(),
    };

    if (isMongoConnected()) {
      try {
        await ModerationEventModel.create({
          eventId: event.eventId,
          type: event.type,
          severity: event.severity,
          sessionId: event.sessionId ?? null,
          adminId: event.adminId ?? null,
          details: event.details,
        });
      } catch {
        // Keep in-memory copy even if logging write fails
      }
    }

    this.events.unshift(event);
    if (this.events.length > 300) {
      this.events.length = 300;
    }
    return event;
  }

  public async listModerationEvents(limit = 50): Promise<ModerationEventDTO[]> {
    if (isMongoConnected()) {
      const docs = await ModerationEventModel.find()
        .sort({ createdAt: -1 })
        .limit(Math.min(limit, 200))
        .lean();
      return docs.map((d) => ({
        eventId: d.eventId,
        type: d.type as ModerationEventDTO['type'],
        severity: d.severity as ModerationEventDTO['severity'],
        sessionId: d.sessionId ?? undefined,
        adminId: d.adminId ?? undefined,
        details: d.details,
        createdAt: new Date(d.createdAt ?? Date.now()).toISOString(),
      }));
    }
    return this.events.slice(0, limit);
  }
}

export const store = new StoreService();
