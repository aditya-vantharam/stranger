import mongoose, { Schema } from 'mongoose';

const moderationEventSchema = new Schema(
  {
    eventId: { type: String, required: true, unique: true, index: true },
    type: {
      type: String,
      enum: [
        'spam_blocked',
        'content_filtered',
        'report_submitted',
        'user_blocked',
        'admin_ban',
        'admin_unblock',
        'admin_disconnect',
        'admin_login',
        'admin_setup',
        'rate_limited',
      ],
      required: true,
      index: true,
    },
    severity: { type: String, enum: ['info', 'warning', 'critical'], default: 'info' },
    sessionId: { type: String, default: null, index: true },
    adminId: { type: String, default: null },
    details: { type: String, required: true, maxlength: 500 },
  },
  { timestamps: true }
);

export const ModerationEventModel =
  mongoose.models.ModerationEvent ||
  mongoose.model('ModerationEvent', moderationEventSchema);
