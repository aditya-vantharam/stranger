import type { Request, Response } from 'express';
import { z } from 'zod';
import { buildRtcConfig } from '../config/env.ts';
import {
  generateSessionId,
  generateSessionToken,
  hashIp,
  hashValue,
} from '../services/authService.ts';
import { sanitizeInterests } from '../services/moderationService.ts';
import { store } from '../services/storeService.ts';
import { getPublicStats } from '../sockets/socketHandler.ts';
import { SUPPORTED_LANGUAGES } from '../../shared/types.ts';

const createSessionSchema = z.object({
  mode: z.enum(['text', 'voice', 'video']).default('text'),
  language: z.string().max(40).optional(),
  interests: z.array(z.string().max(30)).max(8).optional(),
  ageConfirmed: z.literal(true, {
    message: 'You must confirm that you are 18 years or older to continue.',
  }),
});

export function getHealth(_req: Request, res: Response): void {
  res.json({
    ok: true,
    storageEngine: store.getStorageEngine(),
  });
}

export function getStats(_req: Request, res: Response): void {
  res.json(getPublicStats());
}

export function getRtcConfig(_req: Request, res: Response): void {
  res.json(buildRtcConfig());
}

export async function createAnonymousSession(req: Request, res: Response): Promise<void> {
  const parsed = createSessionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message ?? 'Invalid session request.',
    });
    return;
  }

  const validLangs = new Set<string>(SUPPORTED_LANGUAGES);
  const language =
    parsed.data.language && validLangs.has(parsed.data.language)
      ? parsed.data.language
      : 'Worldwide';
  const interests = sanitizeInterests(parsed.data.interests ?? []);

  const sessionId = generateSessionId();
  const sessionToken = generateSessionToken();
  const ipHash = hashIp(req.ip || req.socket.remoteAddress || 'unknown');

  const session = await store.createSession({
    sessionId,
    tokenHash: hashValue(sessionToken),
    mode: parsed.data.mode,
    language,
    interests,
    ageConfirmed: true,
    ipHash,
  });

  res.status(201).json({
    sessionId: session.sessionId,
    sessionToken,
    session: {
      sessionId: session.sessionId,
      mode: session.mode,
      language: session.language,
      interests: session.interests,
      ageConfirmed: session.ageConfirmed,
      createdAt: session.createdAt.toISOString(),
    },
  });
}
