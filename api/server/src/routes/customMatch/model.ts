import { Schema, model, Document, Types } from 'mongoose';

// Base participant interface
interface IParticipant {
    userId: string;
    score?: number;          // sets won (or the single score of a friendly)
    sets?: number[];         // games in each set, e.g. [6, 4, 7]
    winner?: boolean;
}

// Custom match structure
interface ICustomMatch {
    status: 'draft' | 'active' | 'completed';
    matchType: '1v1' | '2v2';
    participants: IParticipant[];
    // When and where the fixture is played. Both drive the player notification and the
    // public fixtures ticker, so a fixture without them still saves but reads as "TBC".
    scheduledAt?: Date;
    venue?: string;
    // Set when the match is part of a tournament (e.g. a quarter-final); empty for a friendly.
    tournament?: Types.ObjectId | null;
    round?: string;
    // A no-show: the winner goes through without a ball being hit. No sets, no games.
    walkover?: boolean;
}

// Extending with Mongoose timestamps
interface ICustomMatchDocument extends Document, ICustomMatch {
    createdAt: Date;
    updatedAt: Date;
}

// Participant schema
const ParticipantSchema = new Schema<IParticipant>(
    {
        userId: { type: String, required: true },
        score: { type: Number },
        sets: { type: [Number], default: undefined },
        winner: { type: Boolean }
    },
    { _id: false } // prevent auto-generating _id for subdocs
);

// Custom match schema
const CustomMatchSchema = new Schema<ICustomMatchDocument>(
    {
        status: {
            type: String,
            enum: ['draft', 'active', 'completed'],
            required: true
        },
        matchType: {
            type: String,
            enum: ['1v1', '2v2'],
            required: true
        },
        scheduledAt: { type: Date },
        venue: { type: String, trim: true, default: '' },
        tournament: { type: Schema.Types.ObjectId, ref: 'Tournament', default: null, index: true },
        round: { type: String, trim: true, default: '' },
        walkover: { type: Boolean },
        participants: {
            type: [ParticipantSchema],
            validate: [
                (val: IParticipant[]) => val.length > 0 && val.length <= 4,
                'Participants must be between 1 and 4'
            ]
        }
    },
    {
        timestamps: true // ✅ enables createdAt and updatedAt
    }
);

// Model
const CustomMatch = model<ICustomMatchDocument>('CustomMatch', CustomMatchSchema);

export { CustomMatch, ICustomMatch, ICustomMatchDocument, IParticipant };
