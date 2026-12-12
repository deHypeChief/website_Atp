import mongoose, { Schema } from "mongoose";

// The championship archive on the public Tournaments page ("Earned on court"): one card per
// closed tournament, with its champion and finalist. Closing a tournament creates the card
// with their names; the admin adds the two photos, and the card shows once both are in.
const photoSchema = new Schema({ url: String, key: String }, { _id: false });
const personSchema = new Schema({
    user: { type: Schema.Types.ObjectId, ref: "User", default: null },
    name: { type: String, trim: true, default: "" },
    photo: { type: photoSchema, default: null },
}, { _id: false });

export interface IHonour {
    tournament?: mongoose.Types.ObjectId | null;
    year: string;
    edition: string;     // e.g. "ATP Men's Tournament 2026"
    division: string;    // e.g. "Men's open"
    champion: { user?: mongoose.Types.ObjectId | null, name: string, photo?: { url: string, key: string } | null };
    finalist: { user?: mongoose.Types.ObjectId | null, name: string, photo?: { url: string, key: string } | null };
}

const honourSchema = new Schema<IHonour>({
    tournament: { type: Schema.Types.ObjectId, ref: "Tournament", default: null, index: { unique: true, partialFilterExpression: { tournament: { $type: "objectId" } } } },
    year: { type: String, trim: true, default: "" },
    edition: { type: String, trim: true, default: "" },
    division: { type: String, trim: true, default: "" },
    champion: { type: personSchema, default: () => ({}) },
    finalist: { type: personSchema, default: () => ({}) },
}, { timestamps: true });

const Honour = mongoose.model<IHonour>("Honour", honourSchema);
export default Honour;
