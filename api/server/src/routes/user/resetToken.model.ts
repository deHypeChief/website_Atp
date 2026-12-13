import mongoose, { Document, Schema } from 'mongoose';

// A password reset code. Only a hash of the code is stored; the code itself is only in the email.
// One live code per account: asking again replaces it. Five wrong tries cancel it.
interface IResetToken extends Document {
  userId: Schema.Types.ObjectId;
  token: string;        // sha256 of the code (see signUser.ts)
  attempts: number;
  createdAt: Date;
  expiresAt: Date;
}

export const RESET_CODE_MINUTES = 30;

const resetTokenSchema = new mongoose.Schema<IResetToken>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  token: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, default: () => new Date(Date.now() + RESET_CODE_MINUTES * 60 * 1000) },
});

const ResetToken = mongoose.model<IResetToken>('ResetToken', resetTokenSchema);

export default ResetToken;
