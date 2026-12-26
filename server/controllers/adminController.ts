import crypto from 'crypto';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { buildRtcConfig, env, envAdminValid } from '../config/env.ts';
import type { AuthenticatedAdminRequest } from '../middleware/authMiddleware.ts';
import { hashPassword, signAdminToken, verifyPassword } from '../services/authService.ts';
import { sanitizeText } from '../services/moderationService.ts';
import { store } from '../services/storeService.ts';
import { forceDisconnectSession, getPublicStats } from '../sockets/socketHandler.ts';
import type { ReportStatus } from '../../shared/types.ts';

const setupSchema = z.object({
  email: z.string().email().max(120),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  email: z.string().email().max(120),
  password: z.string().min(1).max(128),
});

const updateReportSchema = z.object({
  status: z.enum(['open', 'reviewing', 'resolved', 'dismissed']),
  adminNotes: z.string().max(600).optional(),
});

const banSessionSchema = z.object({
  sessionId: z.string().min(4).max(64),
  reason: z.string().min(3).max(240),
  durationHours: z.number().min(1).max(24 * 365).optional(),
});

function hasEnvAdmin(): boolean {
  return envAdminValid;
}

export async function getAdminStatus(_req: Request, res: Response): Promise<void> {
  const adminCount = await store.countAdmins();
  const envConfigured = hasEnvAdmin();
  res.json({
    setupRequired: !envConfigured && adminCount === 0,
    envConfigured,
    storageEngine: store.getStorageEngine(),
  });
}

export async function setupInitialAdmin(req: Request, res: Response): Promise<void> {
  if (hasEnvAdmin()) {
    res.status(403).json({
      error: 'Admin credentials are managed via server environment variables.',
    });
    return;
  }

  const existingCount = await store.countAdmins();
  if (existingCount > 0) {
    res.status(409).json({
      error: 'An admin account has already been created. Please sign in.',
    });
    return;
  }

  const parsed = setupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message ?? 'Provide a valid email and 8+ character password.',
    });
    return;
  }

  const admin = await store.createAdmin({
    email: parsed.data.email,
    passwordHash: hashPassword(parsed.data.password),
    role: 'superadmin',
  });

  await store.logModerationEvent({
    type: 'admin_setup',
    severity: 'info',
    adminId: admin.adminId,
    details: 'Initial administrator account configured.',
  });

  const token = signAdminToken({
    adminId: admin.adminId,
    email: admin.email,
    role: admin.role,
  });

  res.status(201).json({
    token,
    admin,
  });
}

export async function loginAdmin(req: Request, res: Response): Promise<void> {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid email and password.' });
    return;
  }

  const email = parsed.data.email.toLowerCase().trim();
  const password = parsed.data.password;

  // Configured env credentials always take precedence over DB fallback
  if (hasEnvAdmin()) {
    const emailMatches = email === env.ADMIN_EMAIL;
    const providedBuf = Buffer.from(password, 'utf8');
    const expectedBuf = Buffer.from(env.ADMIN_PASSWORD, 'utf8');
    const passwordMatches =
      providedBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(providedBuf, expectedBuf);
    if (emailMatches && passwordMatches) {
      const token = signAdminToken({
        adminId: 'env_superadmin',
        email: env.ADMIN_EMAIL,
        role: 'superadmin',
      });
      await store.logModerationEvent({
        type: 'admin_login',
        severity: 'info',
        adminId: 'env_superadmin',
        details: 'Administrator signed in via server credentials.',
      });
      res.json({
        token,
        admin: {
          adminId: 'env_superadmin',
          email: env.ADMIN_EMAIL,
          role: 'superadmin',
          createdAt: new Date().toISOString(),
        },
      });
      return;
    }
    res.status(401).json({ error: 'Invalid admin credentials.' });
    return;
  }

  const stored = await store.findAdminByEmail(email);
  if (!stored || !verifyPassword(password, stored.passwordHash)) {
    res.status(401).json({ error: 'Invalid admin credentials.' });
    return;
  }

  await store.recordAdminLogin(email);
  await store.logModerationEvent({
    type: 'admin_login',
    severity: 'info',
    adminId: stored.adminId,
    details: 'Administrator signed in.',
  });

  const token = signAdminToken({
    adminId: stored.adminId,
    email: stored.email,
    role: stored.role,
  });

  res.json({
    token,
    admin: {
      adminId: stored.adminId,
      email: stored.email,
      role: stored.role,
      createdAt: stored.createdAt.toISOString(),
      lastLoginAt: new Date().toISOString(),
    },
  });
}

export function getAdminMe(req: AuthenticatedAdminRequest, res: Response): void {
  res.json({ admin: req.admin });
}

export async function getAdminDashboard(
  _req: AuthenticatedAdminRequest,
  res: Response
): Promise<void> {
  const stats = getPublicStats();
  const [reportCounts, blockedUsers, recentEvents] = await Promise.all([
    store.countReports(),
    store.countBlocks(),
    store.listModerationEvents(25),
  ]);

  res.json({
    metrics: {
      totalVisitors: stats.totalVisitors,
      activeUsers: stats.onlineUsers,
      queuedUsers: stats.queuedUsers,
      activeTextConversations: stats.activeTextChats,
      activeVoiceConversations: stats.activeVoiceChats,
      activeVideoConversations: stats.activeVideoChats,
      totalReports: reportCounts.total,
      openReports: reportCounts.open,
      blockedUsers,
    },
    storageEngine: store.getStorageEngine(),
    hasTurnServer: buildRtcConfig().hasTurnServer,
    adminConfiguredViaEnv: hasEnvAdmin(),
    recentEvents,
  });
}

export async function getAdminReports(
  req: AuthenticatedAdminRequest,
  res: Response
): Promise<void> {
  const statusParam = String(req.query.status ?? '').trim() as ReportStatus;
  const validStatuses = new Set<ReportStatus>(['open', 'reviewing', 'resolved', 'dismissed']);
  const filter = validStatuses.has(statusParam) ? statusParam : undefined;
  const reports = await store.listReports(filter);
  res.json({ reports });
}

export async function patchAdminReport(
  req: AuthenticatedAdminRequest,
  res: Response
): Promise<void> {
  const reportId = sanitizeText(String(req.params.reportId ?? ''), 64);
  const parsed = updateReportSchema.safeParse(req.body);
  if (!reportId || !parsed.success) {
    res.status(400).json({ error: 'Invalid report update payload.' });
    return;
  }

  const updated = await store.updateReport(reportId, {
    status: parsed.data.status,
    adminNotes:
      parsed.data.adminNotes !== undefined
        ? sanitizeText(parsed.data.adminNotes, 600)
        : undefined,
  });

  if (!updated) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }

  res.json({ report: updated });
}

export async function getAdminBlocks(
  _req: AuthenticatedAdminRequest,
  res: Response
): Promise<void> {
  const blocks = await store.listBlocks();
  res.json({ blocks });
}

export async function createAdminBan(
  req: AuthenticatedAdminRequest,
  res: Response
): Promise<void> {
  const parsed = banSessionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid ban request.' });
    return;
  }

  const hours = parsed.data.durationHours ?? 168; // 7 days default
  const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);

  const block = await store.createBlock({
    blockerSessionId: req.admin?.adminId ?? 'admin',
    blockedSessionId: parsed.data.sessionId,
    scope: 'global',
    reason: sanitizeText(parsed.data.reason, 240),
    blockedBy: 'admin',
    expiresAt,
  });

  const disconnected = forceDisconnectSession(
    parsed.data.sessionId,
    'Your session was suspended by moderation.'
  );

  await store.logModerationEvent({
    type: 'admin_ban',
    severity: 'critical',
    sessionId: parsed.data.sessionId,
    adminId: req.admin?.adminId,
    details: `Session banned for ${hours}h: ${sanitizeText(parsed.data.reason, 180)}`,
  });

  res.status(201).json({ block, disconnected });
}

export async function deleteAdminBlock(
  req: AuthenticatedAdminRequest,
  res: Response
): Promise<void> {
  const blockId = sanitizeText(String(req.params.blockId ?? ''), 64);
  if (!blockId) {
    res.status(400).json({ error: 'Block ID required.' });
    return;
  }
  const removed = await store.removeBlock(blockId);
  if (!removed) {
    res.status(404).json({ error: 'Block record not found.' });
    return;
  }

  await store.logModerationEvent({
    type: 'admin_unblock',
    severity: 'info',
    adminId: req.admin?.adminId,
    details: `Removed block record ${blockId}.`,
  });

  res.json({ ok: true });
}

export async function getAdminEvents(
  _req: AuthenticatedAdminRequest,
  res: Response
): Promise<void> {
  const events = await store.listModerationEvents(100);
  res.json({ events });
}

export function getAdminSessions(
  _req: AuthenticatedAdminRequest,
  res: Response
): void {
  const sessions = store.getActiveUsers();
  res.json({ sessions });
}

export async function disconnectActiveSession(
  req: AuthenticatedAdminRequest,
  res: Response
): Promise<void> {
  const sessionId = sanitizeText(String(req.params.sessionId ?? ''), 64);
  if (!sessionId) {
    res.status(400).json({ error: 'Session ID required.' });
    return;
  }
  const disconnected = forceDisconnectSession(
    sessionId,
    'Disconnected by a StrangerConnect moderator.'
  );
  if (!disconnected) {
    res.status(404).json({ error: 'Active session is no longer connected.' });
    return;
  }

  await store.logModerationEvent({
    type: 'admin_disconnect',
    severity: 'warning',
    sessionId,
    adminId: req.admin?.adminId,
    details: 'Moderator disconnected active session.',
  });

  res.json({ ok: true });
}
