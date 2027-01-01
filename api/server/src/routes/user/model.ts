import mongoose, { Document, ObjectId, Schema } from 'mongoose';
import bcrypt from 'bcryptjs'; 
import validator from 'validator';

interface IUser extends Document {
  picture: string;
  username: string;
  password: string;
  email: string;
  fullName: string;
  phoneNumber: string;
  dob: Date;
  level: string;
  socialAuth: boolean;
  socialToken: string;
  socialType: string;
  assignedCoach: ObjectId;
  resetToken: string;
  tokenVersion: number;
  emailVerified?: boolean;
  emailCode?: string;
  emailCodeExpires?: Date;
  emailCodeTries?: number;
  shopper?: boolean;
  guest?: boolean;
  loginFails?: number;
  lockedUntil?: Date | null;
  lastLoginAt?: Date;
  comparePassword(candidatePin: string): Promise<boolean>;
}

const userSchema = new mongoose.Schema<IUser>({
  username: { type: String, required: true },
  // Wrong passwords in a row, and when sign-in reopens after too many.
  loginFails: { type: Number, default: 0 },
  lockedUntil: { type: Date, default: null },
  password: { type: String },
  // Raised on a password change, reset or "sign out everywhere": older sign-in tokens stop working.
  tokenVersion: { type: Number, default: 0, select: false },
  // Accounts made before email confirmation existed have no value here and count as confirmed.
  emailVerified: { type: Boolean },
  emailCode: { type: String, select: false },          // hashed 6-digit confirmation code
  emailCodeExpires: { type: Date, select: false },
  emailCodeTries: { type: Number, default: 0, select: false },
  email: { type: String, required: true, validate: [validator.isEmail, 'Invalid email address'] },
  fullName: { type: String, trim: true, default: '' },
  phoneNumber: { type: String, default: '' },
  dob: { type: Date, default: Date.now() },
  level: { type: String, default: '' },
  socialAuth: { type: Boolean, default: false },
  socialToken: { type: String },
  socialType: { type: String },
  picture: { type: String, default: '' },
  // Made in the ATP ROYALE shop to buy, not as a player. The same account signs in on the main site too.
  shopper: { type: Boolean, default: false },
  // Made by buying as a guest: no password until the buyer chooses one from the email we send.
  guest: { type: Boolean, default: false },

  assignedCoach: {
    type: Schema.Types.ObjectId,
    ref: 'Coach',
  },
}, { timestamps: true });

/** Fields never sent to a browser, not even the account's owner. */
export const PRIVATE_USER_FIELDS = "-password -tokenVersion -emailCode -emailCodeExpires -emailCodeTries -loginFails -lockedUntil -socialToken -resetToken";

// Pre-save hook for password hashing
userSchema.pre('save', async function (this: IUser, next) {
  if (!this.isModified('password')) return next();

  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Method to compare passwords
userSchema.methods.comparePassword = function (this: IUser, candidatePassword: string) {
  return bcrypt.compare(candidatePassword, this.password);
};

const User = mongoose.model<IUser>('User', userSchema);

export default User;
