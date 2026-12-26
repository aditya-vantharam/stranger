import mongoose, { Schema } from 'mongoose';

const blockedUserSchema = new Schema(
  {
    blockId: { type: String, required: true, unique: true, index: true },
    blockerSessionId: { type: String, required: true, index: true },
    blockedSessionId: { type: String, required: true, index: true },
    ipHash: { type: String, default: null, index: true },
    scope: { type: String, enum: ['pair', 'global'], default: 'pair', index: true },
    reason: { type: String, default: 'Blocked by user', maxlength: 300 },
    blockedBy: { type: String, enum: ['user', 'admin'], default: 'user' },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

blockedUserSchema.index({ blockerSessionId: 1, blockedSessionId: 1 });

export const BlockedUserModel =
  mongoose.models.BlockedUser || mongoose.model('BlockedUser', blockedUserSchema);
