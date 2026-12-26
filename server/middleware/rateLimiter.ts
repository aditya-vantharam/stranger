import type { Request, Response, NextFunction } from 'express';
import { SlidingWindowLimiter } from '../services/moderationService.ts';
import { hashIp } from '../services/authService.ts';

const apiLimiter = new SlidingWindowLimiter();

setInterval(() => {
  apiLimiter.prune(120_000);
}, 60_000).unref();

export function createRateLimitMiddleware(options: {
  name: string;
  maxRequests: number;
  windowMs: number;
}) {
  return (req: Request, res: Response, next: NextFunction) => {
    const clientIp = hashIp(req.ip || req.socket.remoteAddress || 'unknown');
    const key = `${options.name}:${clientIp}`;
    if (!apiLimiter.check(key, options.maxRequests, options.windowMs)) {
      res.status(429).json({
        error: 'Too many requests. Please wait a moment and try again.',
      });
      return;
    }
    next();
  };
}
