import mongoose, { Schema } from 'mongoose';

const activeUserSchema = new Schema(
  {
    socketId: { type: String, required: true, unique: true, index: true },
    sessionId: { type: String, required: true, index: true },
    mode: { type: String, enum: ['text', 'voice', 'video'], required: true },
    status: { type: String, enum: ['idle', 'queued', 'matched'], default: 'idle', index: true },
    roomId: { type: String, default: null },
    language: { type: String, default: 'Worldwide' },
    interestsCount: { type: Number, default: 0 },
    connectedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export const ActiveUserModel =
  mongoose.models.ActiveUser || mongoose.model('ActiveUser', activeUserSchema);
