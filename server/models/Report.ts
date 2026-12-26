import mongoose, { Schema } from 'mongoose';

const reportSchema = new Schema(
  {
    reportId: { type: String, required: true, unique: true, index: true },
    reporterSessionId: { type: String, required: true, index: true },
    reportedSessionId: { type: String, required: true, index: true },
    roomId: { type: String, default: null },
    mode: { type: String, enum: ['text', 'voice', 'video'], required: true },
    category: {
      type: String,
      enum: [
        'harassment',
        'spam',
        'inappropriate_content',
        'scam_or_phishing',
        'underage_user',
        'other',
      ],
      required: true,
    },
    description: { type: String, default: '', maxlength: 600 },
    status: {
      type: String,
      enum: ['open', 'reviewing', 'resolved', 'dismissed'],
      default: 'open',
      index: true,
    },
    adminNotes: { type: String, default: '', maxlength: 600 },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const ReportModel =
  mongoose.models.Report || mongoose.model('Report', reportSchema);
