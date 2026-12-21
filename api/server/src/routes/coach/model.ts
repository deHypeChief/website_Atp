import bcrypt from "bcryptjs";
import mongoose, { Document, Schema } from "mongoose";

// Interface for the coach document
interface ICoach extends Document {
    /** Plan tier: which training packages may offer this coach (kids / regular / standard / premium). */
    level: string;
    title: string;
    phone: string;
    experienceYears: number;
    playerLevels: string[];
    ageGroups: string[];
    specialties: string[];
    certifications: string[];
    venues: string[];
    availability: string;
    /** Hidden coaches stay in the admin and keep their players, but the website doesn't list or offer them. */
    active: boolean;
    order: number;
    /** Coach portal login. The password is set by the coach from an invite code; never sent out. */
    password?: string;
    portalAccess: boolean;
    tokenVersion: number;
    lastLoginAt?: Date | null;
    passwordSetAt?: Date | null;
    loginFails: number;
    lockedUntil?: Date | null;
    /** "atp": one of ATP's own contracted coaches (no fee). "independent": joined to find students and pays the coach fee. */
    kind: "atp" | "independent";
    registration: { paidUntil?: Date | null, lastPaidAt?: Date | null, lastAmount?: number, lapsedAt?: Date | null, remindedFor?: string | null };
    comparePassword(candidate: string): Promise<boolean>;
    coachName: string;
    email: string;
    bioInfo: string;
    imageUrl: string;
    avgRate: number; // Better to use 'number' instead of 'string' for rates
    comment: {
        userID: Schema.Types.ObjectId;
        comment: string;
        rating: number; // Use 'number' for rating
    }[];
}

// Coach schema definition
const coachSchema = new mongoose.Schema<ICoach>({
    level: {
        type: String,
        required: true,
    },
    coachName: {
        type: String,
        required: true,
    },
    email: {
        type: String,
        required: true,
    },
    bioInfo: {
        type: String,
        required: true,
    },
    imageUrl: {
        type: String,
        required: true,
    },
    avgRate: {
        type: Number,
        default: 0,
    },
    // Profile details the admin edits; the website shows them on the coach's card and profile.
    title: { type: String, default: "", trim: true },
    phone: { type: String, default: "", trim: true },          // private: admin only
    experienceYears: { type: Number, default: 0, min: 0 },
    playerLevels: { type: [String], default: [] },
    ageGroups: { type: [String], default: [] },
    specialties: { type: [String], default: [] },
    certifications: { type: [String], default: [] },
    venues: { type: [String], default: [] },
    availability: { type: String, default: "", trim: true },
    active: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
    password: { type: String, select: false },
    portalAccess: { type: Boolean, default: false },
    tokenVersion: { type: Number, default: 0 },   // raised to sign the coach out everywhere
    lastLoginAt: { type: Date, default: null },
    passwordSetAt: { type: Date, default: null },
    loginFails: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    kind: { type: String, enum: ["atp", "independent"], default: "atp" },
    registration: {
        paidUntil: { type: Date, default: null },
        lastPaidAt: { type: Date, default: null },
        lastAmount: { type: Number, default: 0 },
        lapsedAt: { type: Date, default: null },
        remindedFor: { type: String, default: null },
    },
    comment: [
        {
            userID: {
                type: Schema.Types.ObjectId,
                ref: 'User', // Assuming there's a 'User' model for reference
                require: true
            },
            comment: {
                type: String,
                require: true
            },
            rating: {
                type: Number,
                default: 0,
                require: true
            },
        },
    ],
});

coachSchema.pre("save", async function (next) {
    if (this.isModified("password") && this.password) {
        this.password = await bcrypt.hash(this.password, 10);
        this.passwordSetAt = new Date();
    }
    next();
});
coachSchema.methods.comparePassword = function (candidate: string) {
    return this.password ? bcrypt.compare(candidate, this.password) : Promise.resolve(false);
};

// Creating the model
const Coach = mongoose.model<ICoach>("Coach", coachSchema);
export default Coach;
