import mongoose, { Schema } from "mongoose";

/**
 * The picture vault: albums of photographs from ATP's tournaments, training and club life,
 * shown at /vault on the website. Each photo is stored twice in R2: the full picture (at most
 * 2400px on its long side) and a small thumbnail for the grids, so pages stay light on mobile data.
 */
export const VAULT_TAGS = ["Juniors", "Tournaments", "Training", "Community", "Events", "Kit"] as const;
export const MAX_PHOTOS_PER_ALBUM = 600;

const photoSchema = new Schema({
    url: { type: String, required: true },
    key: { type: String, required: true },
    thumbUrl: { type: String, required: true },
    thumbKey: { type: String, required: true },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    caption: { type: String, trim: true, default: "", maxlength: 200 },
}, { timestamps: { createdAt: true, updatedAt: false } });

export interface IVaultPhoto {
    _id: mongoose.Types.ObjectId;
    url: string; key: string; thumbUrl: string; thumbKey: string;
    width: number; height: number; caption: string;
}

export interface IVaultAlbum {
    title: string;
    slug: string;
    date: Date | null;
    place: string;
    story: string;
    tags: string[];
    published: boolean;
    cover: mongoose.Types.ObjectId | null; // a photo in this album; the first photo when unset
    photos: IVaultPhoto[];
}

const albumSchema = new Schema<IVaultAlbum>({
    title: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    date: { type: Date, default: null },
    place: { type: String, trim: true, default: "", maxlength: 120 },
    story: { type: String, trim: true, default: "", maxlength: 800 },
    tags: { type: [String], default: [] },
    published: { type: Boolean, default: false, index: true },
    cover: { type: Schema.Types.ObjectId, default: null },
    photos: { type: [photoSchema], default: [] },
}, { timestamps: true });

const VaultAlbum = mongoose.model<IVaultAlbum>("VaultAlbum", albumSchema);
export default VaultAlbum;
