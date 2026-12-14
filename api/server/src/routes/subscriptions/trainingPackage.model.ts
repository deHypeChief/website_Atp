import mongoose, { Schema } from "mongoose";

interface ITrainingTier {
    months: number;
    price: number;
    dollarPrice: number;
}

interface ITrainingPackage {
    slug: string;
    name: string;
    category: "normal" | "special";
    /** Which public membership page offers this package: /membership/adult, /children or /combo. */
    audience: "adult" | "children" | "combo";
    /** Coach levels the membership builder offers with this package. Empty means every coach. */
    coachLevels: string[];
    /**
     * Specific coaches offered with this package. When set, the membership builder shows only
     * these coaches and ignores `coachLevels`. Empty falls back to the level filter.
     */
    coachIds: mongoose.Types.ObjectId[];
    discount: number;
    info: string;
    priceInfo: string;
    image: string;
    plans: ITrainingTier[];
    /** The longest training a player can book on this package, in months (default 12). */
    maxMonths: number;
    order: number;
    active: boolean;
}

/**
 * Slugs are stripped to letters and numbers only.
 *
 * The slug travels inside the Paystack reference (`user-training-<slug>-1months-<stamp>`)
 * and the webhook recovers the plan by splitting that string on "-". A hyphen in the slug
 * would shift every following part, so the payment would be credited to the wrong package.
 */
const slugifyPackage = (value: string) => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");

const tierSchema = new mongoose.Schema<ITrainingTier>({
    months: { type: Number, required: true, min: 1 },
    price: { type: Number, required: true, min: 0 },
    dollarPrice: { type: Number, default: 0, min: 0 },
}, { _id: false });

const TrainingPackageSchema = new mongoose.Schema<ITrainingPackage>({
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    // "special" packages render under their own heading on the billing page.
    category: { type: String, enum: ["normal", "special"], default: "normal" },
    // Decides which of the three public membership pages shows this package.
    audience: { type: String, enum: ["adult", "children", "combo"], default: "adult" },
    coachLevels: { type: [String], default: [] },
    coachIds: { type: [{ type: Schema.Types.ObjectId, ref: "Coach" }], default: [] },
    discount: { type: Number, default: 0, min: 0, max: 100 },
    info: { type: String, default: "", trim: true },
    priceInfo: { type: String, default: "", trim: true },
    image: { type: String, default: "" },
    plans: { type: [tierSchema], default: [] },
    maxMonths: { type: Number, default: 12, min: 1, max: 24 },
    order: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
}, { timestamps: true });

const TrainingPackage = mongoose.model<ITrainingPackage>("TrainingPackage", TrainingPackageSchema);

export { ITrainingPackage, ITrainingTier, TrainingPackage, slugifyPackage };
export default TrainingPackage;
