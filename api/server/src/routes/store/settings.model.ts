import mongoose from "mongoose";

/**
 * The storefront's words and rules. Delivery prices start empty on purpose: a delivery
 * option is offered at checkout only once ATP has set its price, so buyers always see the
 * real fee before they pay.
 */
const storeSettingsSchema = new mongoose.Schema({
  key: { type:String, unique:true, default:"primary" },
  name: { type:String, default:"ATP ROYALE", trim:true },
  announcement: { type:String, default:"", trim:true },
  heroEyebrow: { type:String, default:"ATP ROYALE / Collection 01", trim:true },
  heroTitle: { type:String, default:"Dress for the next point.", trim:true },
  heroSubtitle: { type:String, default:"Court-built essentials and club pieces for the way you play, train and move.", trim:true },
  heroImage: { type:String, default:"", trim:true },
  primaryCta: { type:String, default:"Shop the collection", trim:true },
  secondaryCta: { type:String, default:"Explore court gear", trim:true },
  deliveryNote: { type:String, default:"Abuja delivery in 1–2 working days. Nationwide delivery in 3–5 working days.", trim:true },
  returnsNote: { type:String, default:"Faulty or not as described? Return it within 30 days of delivery for a refund. Unworn items can be exchanged within 7 days.", trim:true },
  // Delivery. A price of null means the option is not offered.
  abujaDeliveryFee: { type:Number, default:null, min:0 },
  nationwideDeliveryFee: { type:Number, default:null, min:0 },
  freeAbujaDeliveryOver: { type:Number, default:null, min:0 },
  collectionEnabled: { type:Boolean, default:false },
  collectionNote: { type:String, default:"", trim:true },
  // Where buyers get help.
  supportPhone: { type:String, default:"", trim:true },
  supportEmail: { type:String, default:"", trim:true },
}, { timestamps:true });

export default mongoose.model("StoreSettings", storeSettingsSchema);
