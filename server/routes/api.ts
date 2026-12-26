import { Router } from 'express';
import {
  createAnonymousSession,
  getHealth,
  getRtcConfig,
  getStats,
} from '../controllers/sessionController.ts';
import { blockStranger, submitReport } from '../controllers/safetyController.ts';
import { submitContactMessage } from '../controllers/contactController.ts';
import { requireAnonymousSession } from '../middleware/authMiddleware.ts';
import { createRateLimitMiddleware } from '../middleware/rateLimiter.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';

const router = Router();

router.get('/health', getHealth);
router.get('/stats', getStats);
router.get('/rtc-config', getRtcConfig);

router.post(
  '/session',
  createRateLimitMiddleware({ name: 'session', maxRequests: 25, windowMs: 60_000 }),
  asyncHandler(createAnonymousSession)
);

router.post(
  '/reports',
  createRateLimitMiddleware({ name: 'report', maxRequests: 10, windowMs: 60_000 }),
  asyncHandler(requireAnonymousSession),
  asyncHandler(submitReport)
);

router.post(
  '/blocks',
  createRateLimitMiddleware({ name: 'block', maxRequests: 20, windowMs: 60_000 }),
  asyncHandler(requireAnonymousSession),
  asyncHandler(blockStranger)
);

router.post(
  '/contact',
  createRateLimitMiddleware({ name: 'contact', maxRequests: 5, windowMs: 60_000 }),
  asyncHandler(submitContactMessage)
);

export default router;
