import mongoose from "mongoose";

/**
 * The storefront's words and rules. Delivery prices start empty on purpose: a delivery
 * option is offered at checkout only once ATP has set its price, so buyers always see the
 * real fee before they pay.
 */
/** The returns note before the owner's decision (no change-of-mind returns; faults replaced). */
export const OLD_RETURNS_NOTE = "Faulty or not as described? Return it within 30 days of delivery for a refund. Unworn items can be exchanged within 7 days.";
export const REPLACEMENT_ONLY_NOTE = "Faulty or not as described? Report it from your orders page and we'll collect it and send you a replacement. We don't take returns for a change of mind.";
/** FCCPA s.122: the buyer may return faulty goods for a full refund, so they choose refund or replacement. */
/** The storefront's first words before the redesign; replaced if the owner never changed them. */
export const OLD_HERO = { heroTitle:"Dress for the next point.", heroSubtitle:"Court-built essentials and club pieces for the way you play, train and move.", primaryCta:"Shop the collection" };
export const HERO = { heroTitle:"Court to street.", heroSubtitle:"Tennis clothing and kit from Amateur Tennis Pro, delivered across Nigeria.", primaryCta:"Shop new in" };
/** The returns note before claims were promised a decision within 30 days. */
export const CHOICE_RETURNS_NOTE = "Faulty, wrong or not as described? Report it from your orders page with photos. We'll collect it and give you a replacement or a full refund, whichever you choose. We don't take returns for a change of mind.";
/** Buyers make a return claim; every claim is processed within 30 days and then returned, replaced or refunded. */
export const RETURNS_NOTE = "Something wrong with your order? Make a return claim from your orders page with photos. Every claim is processed within 30 days, and we then take the right action: we collect the item and replace it, take it back, or refund you. We don't take returns for a change of mind.";

const storeSettingsSchema = new mongoose.Schema({
  key: { type:String, unique:true, default:"primary" },
  name: { type:String, default:"ATP ROYALE", trim:true },
  announcement: { type:String, default:"", trim:true },
  heroEyebrow: { type:String, default:"ATP ROYALE / Collection 01", trim:true },
  heroTitle: { type:String, default:HERO.heroTitle, trim:true },
  heroSubtitle: { type:String, default:HERO.heroSubtitle, trim:true },
  heroImage: { type:String, default:"", trim:true },
  primaryCta: { type:String, default:HERO.primaryCta, trim:true },
  secondaryCta: { type:String, default:"Explore court gear", trim:true },
  deliveryNote: { type:String, default:"Abuja delivery in 1–2 working days. Nationwide delivery in 3–5 working days.", trim:true },
  returnsNote: { type:String, default:RETURNS_NOTE, trim:true },
  // How many days after delivery a buyer can report a faulty item.
  problemReportDays: { type:Number, default:30, min:1, max:365 },
  // The landing page shows products by category: this many categories, and this many items in each.
  homeCategories: { type:Number, default:4, min:1, max:6 },
  homePerCategory: { type:Number, default:3, min:1, max:8 },
  // Delivery. A price of null means the option is not offered.
  abujaDeliveryFee: { type:Number, default:null, min:0 },
  // The price for anywhere in Nigeria without its own price below. null: not delivered.
  nationwideDeliveryFee: { type:Number, default:null, min:0 },
  // Prices for particular states, or cities within them (city empty: the whole state).
  deliveryZones: [{ state:String, city:{ type:String, default:"" }, fee:{ type:Number, min:0 }, note:{ type:String, default:"" }, _id:false }],
  // A vendor with no sign-in or stock update for this many days is paused automatically.
  // Where and when vendors bring paid orders to ATP; shown in their portal and emails.
  vendorDropoffNote: { type:String, default:"", trim:true },
  vendorInactiveDays: { type:Number, default:90, min:14, max:730 },
  freeAbujaDeliveryOver: { type:Number, default:null, min:0 },
  collectionEnabled: { type:Boolean, default:false },
  collectionNote: { type:String, default:"", trim:true },
  // Where buyers get help.
  supportPhone: { type:String, default:"", trim:true },
  supportEmail: { type:String, default:"", trim:true },
}, { timestamps:true });

export default mongoose.model("StoreSettings", storeSettingsSchema);
