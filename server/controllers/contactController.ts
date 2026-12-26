import type { Request, Response } from 'express';
import { z } from 'zod';
import { sanitizeText } from '../services/moderationService.ts';
import { store } from '../services/storeService.ts';

const contactSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email().max(120),
  subject: z.string().min(3).max(120),
  message: z.string().min(10).max(1500),
});

export async function submitContactMessage(req: Request, res: Response): Promise<void> {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message ?? 'Please fill out all contact fields accurately.',
    });
    return;
  }

  const subject = sanitizeText(parsed.data.subject, 120);
  await store.logModerationEvent({
    type: 'report_submitted',
    severity: 'info',
    details: `Contact inquiry received: ${subject}`,
  });

  res.status(201).json({
    ok: true,
    message: 'Thank you for reaching out. Our team has received your message.',
  });
}
