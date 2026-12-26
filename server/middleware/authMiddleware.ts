import type { Request, Response, NextFunction } from 'express';
import { hashValue, verifyAdminToken } from '../services/authService.ts';
import { store } from '../services/storeService.ts';
import type { AdminRole } from '../../shared/types.ts';

export interface AuthenticatedAdminRequest extends Request {
  admin?: {
    adminId: string;
    email: string;
    role: AdminRole;
  };
}

export interface AnonymousSessionRequest extends Request {
  anonSessionId?: string;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

export function requireAdmin(
  req: AuthenticatedAdminRequest,
  res: Response,
  next: NextFunction
): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }

  const payload = verifyAdminToken(token);
  if (!payload || (payload.role !== 'superadmin' && payload.role !== 'moderator')) {
    res.status(401).json({ error: 'Invalid or expired admin session.' });
    return;
  }

  req.admin = {
    adminId: payload.sub,
    email: payload.email,
    role: payload.role,
  };
  next();
}

export function requireRole(allowedRoles: AdminRole[]) {
  return (req: AuthenticatedAdminRequest, res: Response, next: NextFunction): void => {
    if (!req.admin || !allowedRoles.includes(req.admin.role)) {
      res.status(403).json({ error: 'Insufficient privileges for this action.' });
      return;
    }
    next();
  };
}

export async function requireAnonymousSession(
  req: AnonymousSessionRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const sessionId = String(req.headers['x-session-id'] ?? '').trim();
  const sessionToken = String(req.headers['x-session-token'] ?? '').trim();

  if (!sessionId || !sessionToken) {
    res.status(401).json({ error: 'Valid anonymous session required.' });
    return;
  }

  const session = await store.getSession(sessionId);
  if (!session || session.tokenHash !== hashValue(sessionToken)) {
    res.status(401).json({ error: 'Anonymous session could not be verified.' });
    return;
  }

  const banned = await store.isSessionGloballyBanned(sessionId);
  if (banned) {
    res.status(403).json({ error: 'This session has been suspended by moderation.' });
    return;
  }

  req.anonSessionId = sessionId;
  next();
}
