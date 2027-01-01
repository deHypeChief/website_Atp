import mongoose from 'mongoose';
import bcrypt from 'bcryptjs'; 
import validator from 'validator';


interface IAdmin extends Document {
  adminEmail: string;
  pin: string;
  adminName: string;
  adminRole: string;
  lastLoginAt?: Date | null;
  loginFails: number;
  lockedUntil?: Date | null;
  totpEnabled: boolean;
  totpSecret?: string;
  totpPending?: string;
  comparePin(candidatePin: string): Promise<boolean>;
}

const adminSchema = new mongoose.Schema<IAdmin>({
  adminName: { type: String, required: true, trim: true },
  pin: { type: String, required: true },
  adminRole: {type:String, required:true},
  adminEmail: { 
    type: String, 
    required: true, 
    unique: true, 
    lowercase: true,
    validate: [validator.isEmail, 'Invalid email address']
  },
  lastLoginAt: { type: Date, default: null },
  // Wrong PINs in a row; after 8 the account is locked for 15 minutes.
  loginFails: { type: Number, default: 0 },
  lockedUntil: { type: Date, default: null },
  // Two-step sign-in with an authenticator app. Secrets are encrypted (lib/totp.ts).
  totpEnabled: { type: Boolean, default: false },
  totpSecret: { type: String, default: "", select: false },
  totpPending: { type: String, default: "", select: false },
}, { timestamps: true });

adminSchema.pre('save', async function(next) {
  if (!this.isModified('pin')) return next();
  
  const salt = await bcrypt.genSalt(10);
  this.pin = await bcrypt.hash(this.pin, salt);
  next();
});

adminSchema.methods.comparePin = function(this: IAdmin, candidatePin: string) {
  return bcrypt.compare(candidatePin, this.pin);
};

const Admin = mongoose.model<IAdmin>('Admin', adminSchema);

export default Admin;