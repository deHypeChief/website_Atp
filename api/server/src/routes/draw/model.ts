import mongoose, { Document, Schema } from "mongoose";

/*
 * A tournament's draw, as set by the organisers. Line 1 plays line 2, 3 plays 4, and so on;
 * an empty line is a bye. Players can't see it until it's released, and when they "reveal"
 * their opponent they're shown the line they were placed against here, so both players in a
 * match always see each other.
 */
export interface ITournamentDraw extends Document {
    tournament: mongoose.Types.ObjectId;
    size: number;                                   // 8, 16 or 32 lines
    slots: Array<mongoose.Types.ObjectId | null>;   // a player per line, null = bye
    released: boolean;
    releasedAt?: Date | null;
    firstRoundMatches: Array<mongoose.Types.ObjectId | null>; // the Draw & Results match for each first-round pair
    revealedBy: mongoose.Types.ObjectId[];          // players who have revealed their opponent (they go straight to the full draw after)
    file?: { url: string; key: string; type: string; name: string } | null; // the official draw document uploaded by admin (PDF or image)
}

// The uploaded draw document. "type" is a field here (the file's MIME type), so it's spelled out.
const fileSchema = new Schema({ url: String, key: String, type: { type: String }, name: String }, { _id: false });

const drawSchema = new Schema<ITournamentDraw>({
    tournament: { type: Schema.Types.ObjectId, ref: "Tournament", required: true, unique: true, index: true },
    size: { type: Number, enum: [8, 16, 32], default: 16 },
    slots: { type: [{ type: Schema.Types.ObjectId, ref: "User", default: null }], default: [] },
    released: { type: Boolean, default: false },
    releasedAt: { type: Date, default: null },
    firstRoundMatches: { type: [{ type: Schema.Types.ObjectId, ref: "CustomMatch", default: null }], default: [] },
    revealedBy: { type: [{ type: Schema.Types.ObjectId, ref: "User" }], default: [] },
    file: { type: fileSchema, default: null },
}, { timestamps: true });

const TournamentDraw = mongoose.model<ITournamentDraw>("TournamentDraw", drawSchema);
export default TournamentDraw;

/** The name of the first round for a draw of this size, matching the rounds used in Draw & Results. */
export const firstRoundName = (size: number) => size === 8 ? "Quarter-final" : size === 16 ? "Round of 16" : "Round 1";
