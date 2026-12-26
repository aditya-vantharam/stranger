import mongoose, { Schema } from 'mongoose';

const anonymousSessionSchema = new Schema(
  {
    sessionId: { type: String, required: true, unique: true, index: true },
    tokenHash: { type: String, required: true },
    mode: { type: String, enum: ['text', 'voice', 'video'], required: true, default: 'text' },
    language: { type: String, default: 'Worldwide' },
    interests: { type: [String], default: [] },
    ageConfirmed: { type: Boolean, required: true, default: false },
    ipHash: { type: String, index: true },
    active: { type: Boolean, default: true },
    bannedUntil: { type: Date, default: null },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// Automatically expire inactive anonymous sessions after 24 hours
anonymousSessionSchema.index({ lastSeenAt: 1 }, { expireAfterSeconds: 86400 });

export const AnonymousSessionModel =
  mongoose.models.AnonymousSession ||
  mongoose.model('AnonymousSession', anonymousSessionSchema);
