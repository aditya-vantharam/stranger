import { Router } from 'express';
import {
  createAdminBan,
  deleteAdminBlock,
  disconnectActiveSession,
  getAdminBlocks,
  getAdminDashboard,
  getAdminEvents,
  getAdminMe,
  getAdminReports,
  getAdminSessions,
  getAdminStatus,
  loginAdmin,
  patchAdminReport,
  setupInitialAdmin,
} from '../controllers/adminController.ts';
import { requireAdmin, requireRole } from '../middleware/authMiddleware.ts';
import { createRateLimitMiddleware } from '../middleware/rateLimiter.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';

const router = Router();

const authLimiter = createRateLimitMiddleware({
  name: 'admin-auth',
  maxRequests: 12,
  windowMs: 60_000,
});

router.get('/status', asyncHandler(getAdminStatus));
router.post('/setup', authLimiter, asyncHandler(setupInitialAdmin));
router.post('/login', authLimiter, asyncHandler(loginAdmin));

router.use(requireAdmin);
router.get('/me', getAdminMe);
router.get('/dashboard', asyncHandler(getAdminDashboard));
router.get('/reports', asyncHandler(getAdminReports));
router.patch(
  '/reports/:reportId',
  requireRole(['superadmin', 'moderator']),
  asyncHandler(patchAdminReport)
);
router.get('/blocks', asyncHandler(getAdminBlocks));
router.post(
  '/blocks',
  requireRole(['superadmin', 'moderator']),
  asyncHandler(createAdminBan)
);
router.delete('/blocks/:blockId', requireRole(['superadmin']), asyncHandler(deleteAdminBlock));
router.get('/events', asyncHandler(getAdminEvents));
router.get('/sessions', getAdminSessions);
router.post(
  '/sessions/:sessionId/disconnect',
  requireRole(['superadmin', 'moderator']),
  asyncHandler(disconnectActiveSession)
);

export default router;
