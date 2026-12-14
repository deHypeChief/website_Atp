import mongoose from "mongoose";
import { Document } from "mongoose";

interface ITour extends Document{
    name: string;
    category: string;
    location: string;
    date: Date;
    time: string;
    tournamentImgURL: string;
    price: string;
    closedAt?: Date | null;   // set when the admin closes it: off the match centre, into past tournaments
    publicRegistrationAt?: Date | null; // before this, only Premium members can register (members-first perk)
}

const tourSchema = new mongoose.Schema<ITour>({
  name: { type: String, required: true, unique: true },
  category: { type: String, required: true },
  location: { type: String, required: true },
  date: { type: Date, required: true },
  time: { type: String, default: "9:00 AM"},
  tournamentImgURL: { type: String, required: true },
  price: { type: String, required: true },
  closedAt: { type: Date, default: null },
  publicRegistrationAt: { type: Date, default: null },
})

const Tournament = mongoose.model<ITour>('Tournament', tourSchema)

export default Tournament;
