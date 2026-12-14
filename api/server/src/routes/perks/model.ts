import mongoose from "mongoose";

/**
 * The Premium membership perks, as the admin sets them. One document. The numbers here are
 * what the checkout applies and what the website writes in the perk lists, so the two can't drift.
 */
const perkSettingsSchema = new mongoose.Schema({
    key: { type: String, default: "main", unique: true },
    trainingDiscount: { type: Number, default: 10, min: 0, max: 100 },    // % off training packages
    tournamentDiscount: { type: Number, default: 10, min: 0, max: 100 },  // % off tournament entry
    storeDiscount: { type: Number, default: 10, min: 0, max: 100 },       // % off ATP Royale orders
    earlyAccessHours: { type: Number, default: 48, min: 0, max: 720 },    // members register this long before everyone
    freeSessions: { type: Boolean, default: true },                       // quarterly & yearly: 1 free session a quarter
    freeGroupLink: { type: String, default: "", trim: true },             // WhatsApp: everyone signed in
    premiumGroupLink: { type: String, default: "", trim: true },          // WhatsApp: active Premium members only
}, { timestamps: true });

export const PerkSettings = mongoose.model("PerkSettings", perkSettingsSchema);

/**
 * A free coaching session claimed by a quarterly or yearly member: one per calendar quarter.
 * The player asks; their coach or the admin schedules it and marks it done.
 */
const freeSessionSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    quarter: { type: String, required: true },                 // "2026-Q4"
    coach: { type: mongoose.Schema.Types.ObjectId, ref: "Coach", default: null, index: true },
    status: { type: String, enum: ["requested", "scheduled", "done", "cancelled"], default: "requested" },
    note: { type: String, default: "", trim: true },            // the player's note: what they want to work on
    scheduledAt: { type: Date, default: null },
    venue: { type: String, default: "", trim: true },
    reply: { type: String, default: "", trim: true },           // message back from the coach / admin
}, { timestamps: true });
// One claim per player per quarter (a cancelled one can be claimed again: see the route).
freeSessionSchema.index({ user: 1, quarter: 1 });

export const FreeSession = mongoose.model("FreeSession", freeSessionSchema);

/**
 * Premium membership prices, as the admin sets them (Money → Membership prices). One document.
 * Read through lib/membershipPrices.ts, which fills in defaults and checks a change before saving.
 */
const planPrice = { price: { type: Number, min: 0 }, dollarPrice: { type: Number, min: 0 } };
const membershipPricesSchema = new mongoose.Schema({
    key: { type: String, default: "main", unique: true },
    monthly: planPrice,
    quarterly: planPrice,
    yearly: planPrice,
    updatedBy: { type: String, default: "" },
}, { timestamps: true });
export const MembershipPrices = mongoose.model("MembershipPrices", membershipPricesSchema);
