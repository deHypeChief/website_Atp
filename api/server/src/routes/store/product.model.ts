import mongoose from "mongoose";

/**
 * A colourway and how many of it are left.
 *
 * Stock is per colour because a product routinely sells out in one colour while others
 * are still available. `product.stock` stays the total and is derived from these whenever
 * a product has colours, so every existing stock check keeps working unchanged.
 */
const colorSchema = new mongoose.Schema({
  name: { type:String, required:true, trim:true },
  stock: { type:Number, required:true, min:0, default:0 },
}, { _id:false });

/**
 * Stock for one size, or one size in one colour. A product with sizes keeps all of its
 * stock here, and its colour and total stock are the sums of these rows; a product without
 * sizes keeps using colour or total stock as before.
 */
const variantSchema = new mongoose.Schema({
  size: { type:String, required:true, trim:true },
  color: { type:String, default:"", trim:true },
  stock: { type:Number, required:true, min:0, default:0 },
}, { _id:false });

/**
 * One fact about an item, shown as an icon on the product page: brand, material, fit, grip size…
 * `key` names the kind of fact (see DETAIL_KEYS in the shop); `label` is only used for "other".
 */
const detailSchema = new mongoose.Schema({
  key: { type:String, required:true, trim:true },
  label: { type:String, default:"", trim:true },
  value: { type:String, required:true, trim:true },
}, { _id:false });

const productSchema = new mongoose.Schema({
  name: { type:String, required:true, trim:true },
  slug: { type:String, required:true, unique:true, lowercase:true, trim:true },
  description: { type:String, required:true, trim:true },
  category: { type:String, default:"Gear", trim:true },
  collection: { type:String, default:"ATP ROYALE", trim:true },
  price: { type:Number, required:true, min:0 },
  compareAtPrice: { type:Number, min:0 },
  stock: { type:Number, required:true, min:0, default:0 },
  // images[0] is the front and images[1] the back. When `cutout` is true they are background-free
  // cut-outs made by the image service, and `photoOriginals` keeps the photos they were made from.
  images: [{ type:String }],
  cutout: { type:Boolean, default:false },
  photoOriginals: [{ type:String }],
  // A short description of each photo (20 characters at most), in the same order as `images`.
  imageCaptions: [{ type:String }],
  details: { type:[detailSchema], default:[] },
  sizes: [{ type:String, trim:true }],
  colors: { type:[colorSchema], default:[] },
  variants: { type:[variantSchema], default:[] },
  badge: { type:String, default:"", trim:true },
  featured: { type:Boolean, default:false },
  active: { type:Boolean, default:true },
  // Vendor listings. ATP's own products have no vendor. A vendor listing is on sale (active)
  // only once ATP has approved it and set `price`; `vendorPrice` is what ATP pays the vendor.
  // Buyers never see these fields (see publicProduct in plugin.ts).
  vendor: { type:mongoose.Schema.Types.ObjectId, ref:"Vendor", index:true },
  vendorPrice: { type:Number, min:0 },
  review: {
    status: { type:String, enum:["", "submitted", "approved", "rejected"], default:"" },
    note: { type:String, default:"" },
    submittedAt: Date,
    reviewedAt: Date,
    by: String,
  },
  vendorPaused: { type:Boolean, default:false },
  vendorArchived: { type:Boolean, default:false },
}, { timestamps:true });

export default mongoose.model("Product", productSchema);
