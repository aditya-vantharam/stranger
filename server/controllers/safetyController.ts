import type { Response } from 'express';
import { z } from 'zod';
import type { AnonymousSessionRequest } from '../middleware/authMiddleware.ts';
import { sanitizeText } from '../services/moderationService.ts';
import { store } from '../services/storeService.ts';

const reportSchema = z.object({
  reportedSessionId: z.string().min(4).max(64),
  roomId: z.string().max(64).optional(),
  mode: z.enum(['text', 'voice', 'video']),
  category: z.enum([
    'harassment',
    'spam',
    'inappropriate_content',
    'scam_or_phishing',
    'underage_user',
    'other',
  ]),
  description: z.string().max(600).optional(),
});

const blockSchema = z.object({
  blockedSessionId: z.string().min(4).max(64),
  reason: z.string().max(240).optional(),
});

export async function submitReport(
  req: AnonymousSessionRequest,
  res: Response
): Promise<void> {
  const reporterSessionId = req.anonSessionId;
  if (!reporterSessionId) {
    res.status(401).json({ error: 'Anonymous session required.' });
    return;
  }

  const parsed = reportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid report data.' });
    return;
  }

  if (parsed.data.reportedSessionId === reporterSessionId) {
    res.status(400).json({ error: 'You cannot report your own session.' });
    return;
  }

  const report = await store.createReport({
    reporterSessionId,
    reportedSessionId: parsed.data.reportedSessionId,
    roomId: parsed.data.roomId,
    mode: parsed.data.mode,
    category: parsed.data.category,
    description: sanitizeText(parsed.data.description ?? '', 600),
  });

  await store.logModerationEvent({
    type: 'report_submitted',
    severity: parsed.data.category === 'underage_user' ? 'critical' : 'warning',
    sessionId: parsed.data.reportedSessionId,
    details: `Report (${parsed.data.category}) submitted in ${parsed.data.mode} mode.`,
  });

  res.status(201).json({
    ok: true,
    reportId: report.reportId,
    message: 'Report submitted safely. No chat messages were archived.',
  });
}

export async function blockStranger(
  req: AnonymousSessionRequest,
  res: Response
): Promise<void> {
  const blockerSessionId = req.anonSessionId;
  if (!blockerSessionId) {
    res.status(401).json({ error: 'Anonymous session required.' });
    return;
  }

  const parsed = blockSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid block request.' });
    return;
  }

  if (parsed.data.blockedSessionId === blockerSessionId) {
    res.status(400).json({ error: 'Cannot block your own session.' });
    return;
  }

  const block = await store.createBlock({
    blockerSessionId,
    blockedSessionId: parsed.data.blockedSessionId,
    scope: 'pair',
    reason: sanitizeText(parsed.data.reason ?? 'Blocked by user', 240),
    blockedBy: 'user',
  });

  await store.logModerationEvent({
    type: 'user_blocked',
    severity: 'info',
    sessionId: parsed.data.blockedSessionId,
    details: 'Anonymous user blocked a stranger from future matching.',
  });

  // Disconnect partner if currently in the same session handled client-side via chat:end too
  if (!block) {
    res.status(500).json({ error: 'Could not block user.' });
    return;
  }

  res.status(201).json({
    ok: true,
    blockId: block.blockId,
    message: 'User blocked. You will not be matched with them again.',
  });
}
