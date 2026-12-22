import mongoose from "mongoose";
import { createHash, randomBytes } from "crypto";

/**
 * A single-use link that lets one business apply to sell through ATP.
 *
 * Vendor applications are by invitation: an Owner makes a link in the admin and sends it to the
 * business. Only a hash of the code is stored, so the link can't be rebuilt from the database.
 */
const inviteSchema = new mongoose.Schema({
    codeHash: { type: String, required: true, unique: true },
    label: { type: String, default: "", trim: true, maxlength: 120 },   // who it's for, e.g. "Debit Clothing"
    createdBy: { type: String, default: "" },
    expiresAt: { type: Date, required: true },
    usedAt: Date,
    usedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Vendor" },
    revokedAt: Date,
}, { timestamps: true });

export const VendorInvite = mongoose.model("VendorInvite", inviteSchema);

export const hashInvite = (code: string) => createHash("sha256").update(`vendor-invite:${code}`).digest("hex");
export const newInviteCode = () => randomBytes(18).toString("base64url");

/** True while an invite can still be used. */
export const inviteOpen = (invite: any) => Boolean(invite && !invite.usedAt && !invite.revokedAt && new Date(invite.expiresAt) > new Date());
