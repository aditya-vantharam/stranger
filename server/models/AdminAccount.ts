import mongoose, { Schema } from 'mongoose';

const adminAccountSchema = new Schema(
  {
    adminId: { type: String, required: true, unique: true, index: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['superadmin', 'moderator'], default: 'superadmin' },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const AdminAccountModel =
  mongoose.models.AdminAccount || mongoose.model('AdminAccount', adminAccountSchema);
