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

// Creating the model
const Coach = mongoose.model<ICoach>("Coach", coachSchema);
export default Coach;
