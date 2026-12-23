import { shopOriginSetting } from "../../lib/env";
import Elysia from "elysia";
import mongoose from "mongoose";
import Vendor from "../vendor/vendor.model";
import { randomBytes } from "crypto";
import validator from "validator";
import { findUserByEmail } from "../user/findByEmail";
import { freeUsername } from "./account";
import { esc, sendAtpMail, shopEmail } from "../../middleware/sendMail";
import { hit } from "../../lib/rateLimit";
import { isUser_Authenticated } from "../../middleware/isUserAuth";
import { isOwnImageUrl } from "../../config/r2.config";
import { isAdmin_Authenticated } from "../../middleware/isAdminAuth";
import { paystack } from "../../middleware/paystack";
import Product from "./product.model";
import StoreOrder from "./order.model";
import { handleImageUpload } from "../uploads/plugin";
import StoreSettings, { OLD_RETURNS_NOTE, REPLACEMENT_ONLY_NOTE, CHOICE_RETURNS_NOTE, RETURNS_NOTE, OLD_HERO, HERO } from "./settings.model";
import StoreComplaint from "./complaint.model";
import User from "../user/model";
import { Subscription } from "../subscriptions/model";
import { planState } from "../../lib/planState";
import { getPerks, memberPrice, membershipOf } from "../../lib/memberPerks";
import { hasRole } from "../../lib/adminRoles";
import { availableFor, holdStock, readStock, releaseStock } from "./stock";
import { buildParts, dropoffNote, ensureParts, holdForComplaint, mailVendor, releaseHold, vendorPartsReady } from "../vendor/service";
import { VENDOR_BRING_DAYS, recordCheck, deliveryAreas, confirmReceipt, refundStoreItem, problemReportDays, MAX_UNPAID_ORDERS, NIGERIAN_STATES, methodForState, HOLD_MINUTES, addBusinessDays, addHistory, confirmStoreOrder, deliveryOptions, failStoreOrder, newOrderNumber, notifyBuyer, refundStoreOrder } from "./service";

const slugify=(value:string)=>value.toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/(^-|-$)/g,"");

/** Everything the schema accepts, with sizes, colours and stock reconciled. */
const readProduct=(data:any)=>({...data,...readStock(data)});

// Buyers never see who supplies an item or what ATP pays for it.
/** A product as buyers see it. memberPriceApplies says whether the Premium discount applies (not on partners' items). */
const publicProduct=(product:any)=>{
  const {vendor,vendorPrice,review,vendorPaused,vendorArchived,photoOriginals,...rest}=typeof product.toObject==="function"?product.toObject():{...product};
  // Partner items take a couple of days to reach ATP before they ship.
  return {...rest,memberPriceApplies:!vendor,shipsWithinDays:vendor?3:1};
};
// What a buyer may see of their order's history: ATP's own milestones, in the buyer's words.
// Vendor steps, ATP's checks, staff names and internal notes never leave the admin.
const BUYER_EVENTS:Record<string,string>={"Awaiting payment":"Order placed","Paid":"Payment received","Shipped":"On its way","Delivered":"Delivered","Cancelled":"Cancelled","Refund started":"Refund started","Refunded":"Refunded","Item refund started":"Refund started for an item","Item refunded":"Item refunded","Problem reported":"You reported a problem","Problem answered":"We answered your report","Buyer confirmed receipt":"You confirmed it arrived"};
/** An order as its buyer sees it: no vendors, no vendor prices, no internal notes or staff names. */
const publicOrder=(order:any)=>{
  if(!order)return order;
  const o=typeof order.toObject==="function"?order.toObject():{...order};
  // How soon it usually leaves ATP after payment: longer when a partner item has to reach ATP first.
  o.shipsWithinDays=(o.items||[]).some((i:any)=>i.vendor)?3:1;
  o.items=(o.items||[]).map(({vendor,vendorPrice,...item}:any)=>item);
  delete o.accessKey; delete o.parts; delete o.dispute; delete o.receivedBy; delete o.stockHeld; delete o.holdExpiresAt;
  o.history=(o.history||[]).filter((h:any)=>BUYER_EVENTS[h.status]).map((h:any)=>({status:BUYER_EVENTS[h.status],at:h.at}));
  o.itemRefunds=(o.itemRefunds||[]).map(({name,quantity,amount,status,requestedAt,processedAt}:any)=>({name,quantity,amount,status,requestedAt,processedAt}));
  if(o.refund)o.refund={status:o.refund.status,amount:o.refund.amount,processedAt:o.refund.processedAt};
  if(o.deliveryProof)o.deliveryProof={photo:o.deliveryProof.photo||"",at:o.deliveryProof.at};
  return o;
};

/** The store settings, with the old returns note swapped for the owner's new wording (once). */
async function currentSettings(){
  const settings:any=await StoreSettings.findOne({key:"primary"});
  if(!settings) return settings;
  let changed=false;
  if([OLD_RETURNS_NOTE,REPLACEMENT_ONLY_NOTE,CHOICE_RETURNS_NOTE].includes(settings.returnsNote)){settings.returnsNote=RETURNS_NOTE;changed=true}
  for(const key of ["heroTitle","heroSubtitle","primaryCta"] as const) if(settings[key]===OLD_HERO[key]){settings[key]=HERO[key];changed=true}
  if(changed) await settings.save();
  return settings;
}
const adminName=(admin:any)=>admin?.adminName||admin?.adminEmail||"admin";
const COMPLAINT_TYPES=["not_received","faulty","not_as_described","wrong_item","other"];

/**
 * Places an order and starts its Paystack payment. Signed-in buyers and guests go through the
 * same checks; a guest gets no member price and a private key for following the order.
 */
async function placeOrder(user:any, payload:any, set:any, paystack_Transaction:any, opts:{guest?:boolean}={}){
     const requested=Array.isArray(payload.items)?payload.items:[];
    if(!requested.length){set.status=400;return {message:"Your cart is empty"}}
    // One buyer can't hold the shop's stock with a pile of unpaid checkouts.
    const unpaid=await StoreOrder.countDocuments({user:user._id,stockHeld:true,paymentStatus:{$nin:["Paid","Refunded"]},status:{$nin:["Cancelled","Expired"]},holdExpiresAt:{$gt:new Date()}});
    if(unpaid>=MAX_UNPAID_ORDERS){set.status=429;return {message:"You have unpaid orders waiting. Pay for one or wait 30 minutes for them to lapse, then try again."}}
    const products=await Product.find({_id:{$in:requested.map((item:any)=>item.productId)},active:true,price:{$gt:0}});
    const items=[] as any[];
    for(const requestedItem of requested){
      const product:any=products.find(p=>String(p._id)===String(requestedItem.productId));
      const quantity=Math.max(1,Math.floor(Number(requestedItem.quantity)||1));
      if(!product){set.status=400;return {message:"A product in your cart is unavailable"}}
      const size=String(requestedItem.size||""); const color=String(requestedItem.color||"");
      if(product.sizes?.length&&!product.sizes.includes(size)){set.status=400;return {message:`Choose an available size for ${product.name}`}}
      if(product.colors?.length&&!product.colors.find((option:any)=>option.name===color)){set.status=400;return {message:`Choose an available colour for ${product.name}`}}
      const left=availableFor(product,size,color);
      if(left<quantity){set.status=409;return {message:left?`Only ${left} ${product.name}${size?` in size ${size}`:""}${color?` in ${color}`:""} left`:`${product.name}${size?` in size ${size}`:""}${color?` in ${color}`:""} is sold out`}}
      items.push({product:product._id,name:product.name,image:product.images?.[0]||"",price:product.price,quantity,size,color,...(product.vendor?{vendor:product.vendor,vendorPrice:product.vendorPrice||0}:{})});
    }
    const subtotal=items.reduce((sum,item)=>sum+(item.price*item.quantity),0);
    // Delivery: only options with a price set by ATP are offered, and the fee is shown before payment.
    // The fee follows where the buyer is: a city's own price, else its state's, else anywhere else in Nigeria.
    const state=String(payload.delivery?.state||"").trim();
    const city=String(payload.delivery?.city||"").trim().slice(0,60);
    const collecting=payload.deliveryMethod==="collection";
    const fromVendors=items.some(item=>item.vendor);
    const settingsDoc:any=(await StoreSettings.findOne({key:"primary"}).lean())||{};
    if(!deliveryAreas(settingsDoc).length&&!(settingsDoc.collectionEnabled&&!fromVendors)){set.status=409;return {message:"Delivery isn't set up yet, so orders can't be placed. Please contact ATP."}}
    if(!collecting&&!NIGERIAN_STATES.includes(state)){set.status=400;return {message:"Choose the state we're delivering to"}}
    const options=await deliveryOptions(subtotal,{fromVendors,state:collecting?"":state,city});
    const chosen=options.find(option=>collecting?option.method==="collection":option.method!=="collection");
    if(!chosen){set.status=400;return {message:collecting?"Collection from ATP isn't available for this order":`We don't deliver to ${city||state} yet. Please contact ATP.`}}
    const delivery={name:String(payload.delivery?.name||"").trim(),phone:String(payload.delivery?.phone||"").trim(),address:String(payload.delivery?.address||"").trim(),state:collecting?"":state,city:collecting?"":city,note:String(payload.delivery?.note||"").trim().slice(0,300)};
    if(!delivery.name||delivery.phone.replace(/\D/g,"").length<10){set.status=400;return {message:"Add your name and a phone number we can reach you on"}}
    if(chosen.method!=="collection"&&delivery.address.length<8){set.status=400;return {message:"Add your full delivery address"}}
    // Premium perk: the member price on ATP's own items only (not on vendors' items, not on delivery).
    // Not for guest checkouts: the email typed in isn't proof of membership. Members sign in for it.
    const [{premium},perks]=opts.guest?[{premium:false},{storeDiscount:0}]:await Promise.all([membershipOf(user._id),getPerks()]);
    const memberDiscount=premium?perks.storeDiscount:0;
    const ownItems=items.filter(item=>!item.vendor).reduce((sum,item)=>sum+item.price*item.quantity,0);
    const itemsTotal=memberDiscount&&ownItems?subtotal-ownItems+memberPrice(ownItems,memberDiscount):subtotal;
    const total=itemsTotal+chosen.fee;
    // Hold the stock now, so it can't be sold to someone else while this buyer pays.
    const held=await holdStock(items);
    if(!held.ok){set.status=409;return {message:`${held.line.name} has just sold out in that option. Please update your bag.`}}
    // A guest follows the order through a private link instead of signing in.
    const accessKey=opts.guest?randomBytes(24).toString("base64url"):undefined;
    const reference=`ATP-STORE-${Date.now()}-${Math.random().toString(36).slice(2,8).toUpperCase()}`;
    let order:any=null;
    for(let attempt=0;attempt<3&&!order;attempt++){
      try{order=await StoreOrder.create({orderNumber:newOrderNumber(),user:user._id,items,subtotal,total,memberDiscount,deliveryMethod:chosen.method,deliveryFee:chosen.fee,delivery,parts:buildParts(items),paymentReference:reference,stockHeld:true,holdExpiresAt:new Date(Date.now()+HOLD_MINUTES*60_000),history:[{status:"Awaiting payment",at:new Date(),by:opts.guest?"guest":"buyer"}],...(opts.guest?{guest:true,accessKey}:{})})}
      catch(error:any){if(error?.code!==11000||!String(error?.message).includes("orderNumber")){await releaseStock(items);throw error}}
    }
    if(!order){await releaseStock(items);set.status=500;return {message:"Your order could not be created. Please try again."}}
    try{
      const shopOrigin=shopOriginSetting();
      const payment=await paystack_Transaction({amount:String(Math.round(total*100)),email:user.email,reference,callback_url:`${shopOrigin}/payment/callback?orderId=${order._id}${accessKey?`&key=${accessKey}`:""}`});
      return {order:publicOrder(order),paymentUrl:payment.data.authorization_url,...(accessKey?{key:accessKey}:{})};
    }catch(error){await releaseStock(items);await StoreOrder.findByIdAndDelete(order._id);set.status=502;return {message:"Payment could not be started"}}
  
}

/** Checks a payment with Paystack after the buyer comes back from paying. */
async function verifyPayment(order:any, query:any, set:any, paystack_VerifyTransaction:any){
    if(order.paymentStatus==="Refunded")return {message:"This order was refunded. Check your orders for details.",order:publicOrder(order),refunded:true};
    if(order.paymentStatus==="Paid")return {message:order.refund?.status==="pending"?"Payment received, and a refund is on its way.":"Payment already confirmed",order:publicOrder(order),refunded:order.refund?.status==="pending"||undefined};
    const reference=String((query as any).reference||"");
    if(reference!==order.paymentReference){set.status=400;return {message:"Payment reference does not match this order"}}
    const verification=await paystack_VerifyTransaction(reference);
    const status=verification?.data?.status;
    if(status==="success"){
      const result:any=await confirmStoreOrder(reference,Number(verification.data.amount),"buyer");
      if(!result.ok){set.status=400;return {message:"We couldn't match this payment to your order. Contact ATP with your order number."}}
      if(result.refunded)return {message:"Your payment arrived after the item sold out, so we've refunded you in full.",order:publicOrder(result.order),refunded:true};
      return {message:"Payment confirmed",order:publicOrder(result.order)};
    }
    if(status==="failed"||status==="reversed"){await failStoreOrder(order,"Payment failed");set.status=400;return {message:"Payment was not successful"}}
    // Abandoned, pending or still processing: not a failure yet. The background check settles it.
    set.status=202;return {message:"Your payment hasn't come through yet. If you paid by bank transfer it can take a few minutes; we'll update your order automatically.",order:publicOrder(order),pending:true};
  
}

/** A return claim on a paid order, from its buyer (signed in, or a guest with the order's link). */
async function fileClaim(order:any, body:any, set:any){
    if(order.paymentStatus!=="Paid"){set.status=400;return {message:"You can report a problem once an order has been paid for"}}
    const {type,message}=(body||{}) as any;
    if(!COMPLAINT_TYPES.includes(type)){set.status=400;return {message:"Choose what the problem is"}}
    // Proof: photos of the item, which ATP checks against its own record of what was sent.
    // Only photos uploaded to ATP's own storage, never an outside address.
    const photos=(Array.isArray((body as any)?.photos)?(body as any).photos:[]).map((u:any)=>String(u)).filter((u:string)=>isOwnImageUrl(u)).slice(0,4);
    if(["faulty","not_as_described","wrong_item"].includes(type)&&!photos.length){set.status=400;return {message:"Add at least one photo of the item showing the problem"}}
    // The buyer chooses: FCCPA s.122 lets them return faulty goods for a full refund.
    const wants=["refund","replacement"].includes((body as any)?.wants)?(body as any).wants:"";
    if(["faulty","not_as_described","wrong_item"].includes(type)&&!wants){set.status=400;return {message:"Choose a replacement or a refund"}}
    if(String(message||"").trim().length<10){set.status=400;return {message:"Tell us a little more about the problem"}}
    if(String(message||"").trim().length>2000){set.status=400;return {message:"Keep the description under 2,000 characters"}}
    const days=await problemReportDays();
    if(order.deliveredAt&&type!=="not_received"&&Date.now()-new Date(order.deliveredAt).getTime()>days*86400_000){set.status=400;return {message:`Problems with an item need to be reported within ${days} days of delivery. Contact ATP if you need help.`}}
    if(await StoreComplaint.exists({order:order._id,status:"open"})){set.status=409;return {message:"You already have an open report on this order. We'll be in touch."}}
    const now=new Date();
    const complaint=await StoreComplaint.create({order:order._id,user:order.user,type,message:String(message).trim(),photos,wants,acknowledgedAt:now,respondBy:addBusinessDays(now,15)});
    addHistory(order,"Problem reported",order.guest?"guest":"buyer",type);await order.save();
    await holdForComplaint(order._id);
    await notifyBuyer(order,"complaint_received",complaint.respondBy!.toLocaleDateString("en-NG",{day:"numeric",month:"long",year:"numeric"}));
    set.status=201;return {message:"Thanks. We've received your return claim. It's processed within 30 days, and we'll then replace the item, take it back or refund you.",complaint};
  
}


// ---- Buying as a guest ----
// No sign-in before paying. The order is kept under an account for the email typed at checkout:
// the buyer's own ATP account if they have one, or a new shopper account without a password,
// which they can claim later from the email we send once they've paid. Until then they follow
// the order, say it arrived and make return claims through a private link to it.
const GUEST_KEY=/^[A-Za-z0-9_-]{24,64}$/;
const noGuestOrder={message:"We couldn't find that order. Open it from the link in your order email, or use Find my order on the Help page."};
/** A guest's order, found by its id and its private key. */
async function guestOrder(id:string, key:unknown){
  if(!mongoose.isValidObjectId(id)||!GUEST_KEY.test(String(key||"")))return null;
  return StoreOrder.findOne({_id:id,accessKey:String(key)});
}
/** The account a guest's order is kept under. */
async function guestBuyer(email:string, fullName:string, phoneNumber:string){
  const existing:any=await findUserByEmail(email);
  if(existing)return existing;
  const user=await User.create({fullName,username:await freeUsername(email),email,phoneNumber,shopper:true,guest:true});
  await Subscription.create({user:user._id,membership:{status:"Not Paid",plan:"none",autoRenew:false},training:{status:"Not Paid",plan:"none"},paymentHistory:[]});
  return user;
}
const shortDate=(d:any)=>new Date(d).toLocaleDateString("en-NG",{day:"numeric",month:"short",year:"numeric"});

const guestStore = new Elysia({prefix:"/guest"})
  .use(paystack)
  .post("/checkout", async ({ body, set, paystack_Transaction }) => {
    const payload:any=body||{};
    if(!Array.isArray(payload.items)||!payload.items.length){set.status=400;return {message:"Your cart is empty"}}
    const email=String(payload.email||"").trim().toLowerCase();
    if(!validator.isEmail(email)||email.length>200){set.status=400;return {message:"Enter your email address: we send your receipt and order updates there."}}
    const name=String(payload.delivery?.name||"").trim().replace(/\s+/g," ").slice(0,120);
    const phone=String(payload.delivery?.phone||"").trim().slice(0,30);
    if(!name||phone.replace(/\D/g,"").length<10){set.status=400;return {message:"Add your name and a phone number we can reach you on"}}
    return placeOrder(await guestBuyer(email,name,phone),payload,set,paystack_Transaction,{guest:true});
  })
  .get("/orders/:id", async ({ params:{id}, query, set }) => {
    const order:any=await guestOrder(id,(query as any).key);
    if(!order){set.status=404;return noGuestOrder}
    const [complaints,user]:any=await Promise.all([StoreComplaint.find({order:order._id}).sort({createdAt:-1}).lean(),User.findById(order.user).select("email password").lean()]);
    return {order:publicOrder(order),complaints:complaints.map(({resolvedBy,...c}:any)=>c),account:{email:user?.email||"",hasPassword:Boolean(user?.password)}};
  })
  .get("/orders/:id/verify", async ({ params:{id}, query, set, paystack_VerifyTransaction }) => {
    const order:any=await guestOrder(id,(query as any).key);
    if(!order){set.status=404;return noGuestOrder}
    return verifyPayment(order,query,set,paystack_VerifyTransaction);
  })
  .post("/orders/:id/complaints", async ({ params:{id}, query, body, set }) => {
    const order:any=await guestOrder(id,(query as any).key);
    if(!order){set.status=404;return noGuestOrder}
    return fileClaim(order,body,set);
  })
  .post("/orders/:id/received", async ({ params:{id}, query, set }) => {
    const order:any=await guestOrder(id,(query as any).key);
    if(!order){set.status=404;return noGuestOrder}
    try{await confirmReceipt(order,"buyer");return {message:"Thanks for confirming. Enjoy your order!",order:publicOrder(order)}}
    catch(error:any){set.status=400;return {message:error.message}}
  })
  // A photo for a return claim on this order.
  .post("/orders/:id/uploads/proof", async ({ params:{id}, query, body, set }) => {
    const order:any=await guestOrder(id,(query as any).key);
    if(!order){set.status=404;return noGuestOrder}
    if(order.paymentStatus!=="Paid"){set.status=403;return {message:"You can add photos once the order is paid."}}
    return handleImageUpload(body,set);
  })
  // Lost the email? We send the links to every recent order to the address, never to the screen,
  // and the answer is the same whether or not it has orders.
  .post("/find", async ({ body, set }) => {
    const email=String((body as any)?.email||"").trim().toLowerCase();
    if(!validator.isEmail(email)){set.status=400;return {message:"Enter the email address you used at checkout."}}
    const sent={message:`If ${email} has orders with ATP ROYALE, we've emailed the links to them. Check your spam folder if nothing arrives in a few minutes.`};
    const user:any=await findUserByEmail(email);
    if(!user||!hit(`order-links:${user._id}`,3,60*60_000).ok)return sent;
    const orders:any[]=await StoreOrder.find({user:user._id,paymentStatus:{$in:["Paid","Refunded"]}}).select("+accessKey").sort({createdAt:-1}).limit(10);
    if(!orders.length)return sent;
    for(const order of orders)if(!order.accessKey){order.accessKey=randomBytes(24).toString("base64url");await order.save()}
    const shop=shopOriginSetting();
    const list=orders.map(o=>`<li><a href="${shop}/order/${o._id}?key=${o.accessKey}">Order ${esc(o.orderNumber)}</a>, ${shortDate(o.createdAt)}, ${esc(o.status)}</li>`).join("");
    await sendAtpMail(user.email,"Your ATP ROYALE orders",shopEmail({title:"Your orders",content:`<p>Hi ${esc(String(user.fullName||"there").split(" ")[0])},</p><p>Here are your recent orders. Each link opens the order, where you can follow it, say it arrived, or make a return claim.</p><ul>${list}</ul><p>Keep these links to yourself: anyone with one can see that order. If you didn't ask for this email, you can ignore it.</p>`}),"ATP ROYALE");
    return sent;
  });

const customerStore = new Elysia()
  .use(isUser_Authenticated)
  .use(paystack)
  .post("/checkout", ({ body, user, set, paystack_Transaction }) => placeOrder(user, body as any, set, paystack_Transaction))
  .get("/orders/me", async ({ user }) => ({orders:(await StoreOrder.find({user:user._id,status:{$ne:"Expired"}}).sort({createdAt:-1})).map(publicOrder)}))
  // The cart shows the member price before checkout.
  .get("/member-price", async ({ user }) => {
    const [{premium},perks]=await Promise.all([membershipOf(user._id),getPerks()]);
    return {premium,discount:premium?perks.storeDiscount:0,offer:perks.storeDiscount};
  })
  .get("/orders/:id/verify", async ({ params:{id}, query, user, set, paystack_VerifyTransaction }) => {
    if(!mongoose.isValidObjectId(id)){set.status=404;return {message:"We couldn't find that order. Check your orders page."}}
    const order:any=await StoreOrder.findOne({_id:id,user:user._id});
    if(!order){set.status=404;return {message:"Order not found"}}
    return verifyPayment(order, query, set, paystack_VerifyTransaction);
  })
  .post("/orders/:id/complaints", async ({ params:{id}, body, user, set }) => {
    if(!mongoose.isValidObjectId(id)){set.status=404;return {message:"We couldn't find that order. Check your orders page."}}
    const order:any=await StoreOrder.findOne({_id:id,user:user._id});
    if(!order){set.status=404;return {message:"Order not found"}}
    return fileClaim(order, body, set);
  })
  // A photo for a problem report.
  // Only buyers with a paid order can upload, since only they can report a problem.
  .post("/uploads/proof", async ({ body, set, user }) => {
    if(!(await StoreOrder.exists({user:user._id,paymentStatus:"Paid"}))){set.status=403;return {message:"You can add photos once you have a paid order."}}
    return handleImageUpload(body,set);
  })
  // The buyer says they have the order and it's right.
  .post("/orders/:id/received", async ({ params:{id}, user, set }) => {
    if(!mongoose.isValidObjectId(id)){set.status=404;return {message:"We couldn't find that order. Check your orders page."}}
    const order:any=await StoreOrder.findOne({_id:id,user:user._id});
    if(!order){set.status=404;return {message:"Order not found"}}
    try{await confirmReceipt(order,"buyer");return {message:"Thanks for confirming. Enjoy your order!",order:publicOrder(order)}}
    catch(error:any){set.status=400;return {message:error.message}}
  })
  .get("/complaints/me", async ({ user }) => ({complaints:(await StoreComplaint.find({user:user._id}).sort({createdAt:-1}).lean()).map(({resolvedBy,...c}:any)=>c)}));

const adminStore = new Elysia({prefix:"/admin"})
  .use(isAdmin_Authenticated)
  .get("/overview", async () => {
    const [products,orders,revenue,settings,openComplaints]=await Promise.all([Product.find({vendorArchived:{$ne:true}}).populate("vendor","businessName").sort({createdAt:-1}),StoreOrder.find({status:{$ne:"Expired"}}).populate("user","fullName email phoneNumber").populate("items.vendor","businessName contactName phone email").populate("parts.vendor","businessName contactName phone email").sort({createdAt:-1}),StoreOrder.aggregate([{$match:{paymentStatus:"Paid"}},{$group:{_id:null,total:{$sum:"$total"},count:{$sum:1}}}]),currentSettings(),StoreComplaint.countDocuments({status:"open"})]);
    // The vendor deadlines, so the admin shows the same dates the vendor sees.
    return {products,orders,revenue:revenue[0]?.total||0,paidOrders:revenue[0]?.count||0,settings,openComplaints,vendorDeadlines:{confirmHours:24,bringDays:VENDOR_BRING_DAYS}};
  })
  // The shop's customers: everyone with a shopper account, and every ATP member who has bought.
  .get("/customers", async ()=>{
    const bought:any[]=await StoreOrder.aggregate([{$match:{paymentStatus:{$in:["Paid","Refunded"]}}},{$group:{_id:"$user",orders:{$sum:1},spent:{$sum:{$cond:[{$eq:["$paymentStatus","Paid"]},"$total",0]}},lastOrderAt:{$max:"$createdAt"}}}]);
    const byUser=new Map(bought.map(b=>[String(b._id),b]));
    const users:any[]=await User.find({$or:[{shopper:true,guest:{$ne:true}},{_id:{$in:bought.map(b=>b._id)}}]}).select("fullName email phoneNumber shopper guest password emailVerified createdAt").sort({createdAt:-1}).limit(2000).lean();
    const subs:any[]=await Subscription.find({user:{$in:users.map(u=>u._id)}},{user:1,membership:1}).lean();
    const subByUser=new Map(subs.map(x=>[String(x.user),x]));
    const now=new Date();
    const customers=users.map(u=>{const b=byUser.get(String(u._id));const m=planState(subByUser.get(String(u._id))?.membership,now);
      return {_id:u._id,fullName:u.fullName,email:u.email,phoneNumber:u.phoneNumber,kind:u.guest&&!u.password?"guest":u.shopper?"shopper":"member",member:m==="active"||m==="grace",confirmed:u.emailVerified!==false,joinedAt:u.createdAt,orders:b?.orders||0,spent:b?.spent||0,lastOrderAt:b?.lastOrderAt||null}});
    return {customers};
  })
  .post("/products", async ({body,set})=>{try{const data=body as any;const product=await Product.create({...readProduct(data),slug:slugify(data.slug||data.name)});set.status=201;return {message:"Product created",product}}catch(error:any){set.status=error?.code===11000?409:400;return {message:error?.code===11000?"That product slug already exists":"Product could not be created"}}})
  .put("/products/:id", async ({params:{id},body,set,adminRole}:any)=>{const {vendor:_v,vendorPrice:_vp,review:_r,vendorPaused:_vpz,vendorArchived:_va,...data}=(body||{}) as any;
    // Vendor items: who supplies it and what ATP pays stay as the vendor and review set them; the shop price needs Finance.
    const existing:any=await Product.findById(id).select("vendor price review").lean();
    // A vendor's item goes on sale through its review, where ATP sets the shop price; saving it here can't skip that.
    if(existing?.vendor&&existing.review?.status!=="approved"&&data.active===true){set.status=409;return {message:"This vendor item hasn't been approved yet. Approve it in Vendors → Items to review, where you set its shop price, and it goes on sale."}}
    if(existing?.vendor&&"price" in data&&Number(data.price)!==existing.price&&!hasRole(adminRole,"finance")){set.status=403;return {message:"Only Finance or an Owner can change the price of a vendor's item"}}
    const product=await Product.findByIdAndUpdate(id,{...readProduct(data),...(data.name||data.slug?{slug:slugify(data.slug||data.name)}:{})},{new:true,runValidators:true});if(!product){set.status=404;return {message:"Product not found"}}return {message:"Product updated",product}})
  // Archiving hides a product but keeps it on past orders, which is the safe default.
  .delete("/products/:id", async ({params:{id},set})=>{const product=await Product.findByIdAndUpdate(id,{active:false},{new:true});if(!product){set.status=404;return {message:"Product not found"}}return {message:"Product archived",product}})
  // Deleting removes it outright. Orders keep their own copy of the name, image and price,
  // so past orders still read correctly once the product is gone.
  .delete("/products/:id/permanent", async ({params:{id},set})=>{
    const product=await Product.findByIdAndDelete(id);
    if(!product){set.status=404;return {message:"Product not found"}}
    const orderCount=await StoreOrder.countDocuments({"items.product":id});
    return {message:"Product deleted",product,orderCount};
  })
  .put("/settings", async ({body,set,adminRole}:any)=>{
    const data=(body||{}) as any;
    const text=["name","announcement","heroEyebrow","heroTitle","heroSubtitle","heroImage","primaryCta","secondaryCta","deliveryNote","returnsNote","collectionNote","supportPhone","supportEmail","vendorDropoffNote"];
    const money=["abujaDeliveryFee","nationwideDeliveryFee","freeAbujaDeliveryOver"];
    const update:any={};
    for(const key of text)if(key in data)update[key]=String(data[key]??"").trim();
    if(money.some(key=>key in data)&&!hasRole(adminRole,"finance")){
      const current:any=(await StoreSettings.findOne({key:"primary"}).lean())||{};
      if(money.some(key=>key in data&&String(data[key]??"")!==String(current[key]??""))){set.status=403;return {message:"Only Finance or an Owner can change delivery prices"}}
    }
    for(const key of money)if(key in data){
      const raw=data[key];
      if(raw===""||raw===null||raw===undefined){update[key]=null;continue}
      const n=Number(raw);
      if(!Number.isFinite(n)||n<0||!Number.isInteger(n)){set.status=400;return {message:"Delivery prices must be whole naira amounts"}}
      update[key]=n;
    }
    if("collectionEnabled" in data)update.collectionEnabled=Boolean(data.collectionEnabled);
    if("deliveryZones" in data){
      const raw=Array.isArray(data.deliveryZones)?data.deliveryZones:[];
      if(raw.length>300){set.status=400;return {message:"That's too many delivery prices"}}
      const zones:any[]=[];const seen=new Set<string>();
      for(const z of raw){
        const state=String(z?.state||"");const city=String(z?.city||"").trim().slice(0,60);const fee=Number(z?.fee);
        if(!NIGERIAN_STATES.includes(state)){set.status=400;return {message:"Choose a state for every delivery price"}}
        if(!Number.isInteger(fee)||fee<0){set.status=400;return {message:`The price for ${city||state} must be a whole naira amount`}}
        const key=`${state}|${city.toLowerCase()}`;if(seen.has(key)){set.status=400;return {message:`${city||state} is listed twice`}}seen.add(key);
        zones.push({state,city,fee,note:String(z?.note||"").trim().slice(0,80)});
      }
      if(!hasRole(adminRole,"finance")){
        const current:any=(await StoreSettings.findOne({key:"primary"}).lean())||{};
        const before=JSON.stringify((current.deliveryZones||[]).map((z:any)=>[z.state,z.city||"",z.fee]));
        if(before!==JSON.stringify(zones.map(z=>[z.state,z.city,z.fee]))){set.status=403;return {message:"Only Finance or an Owner can change delivery prices"}}
      }
      update.deliveryZones=zones;
      // The FCT's price now lives in the list.
      update.abujaDeliveryFee=null;
    }
    if("vendorInactiveDays" in data){const n=Number(data.vendorInactiveDays);if(!Number.isInteger(n)||n<14||n>730){set.status=400;return {message:"Pause inactive vendors after 14 to 730 days"}}update.vendorInactiveDays=n}
    if("homeCategories" in data){const n=Number(data.homeCategories);if(!Number.isInteger(n)||n<1||n>6){set.status=400;return {message:"Show 1 to 6 categories on the landing page"}}update.homeCategories=n}
    if("homePerCategory" in data){const n=Number(data.homePerCategory);if(!Number.isInteger(n)||n<1||n>8){set.status=400;return {message:"Show 1 to 8 items in each category on the landing page"}}update.homePerCategory=n}
    if("problemReportDays" in data){const n=Number(data.problemReportDays);if(!Number.isInteger(n)||n<1||n>365){set.status=400;return {message:"The problem-report window must be a whole number of days, 1 to 365"}}update.problemReportDays=n}
    return {message:"Store settings updated",settings:await StoreSettings.findOneAndUpdate({key:"primary"},{$set:{...update,key:"primary"}},{new:true,upsert:true,runValidators:true})};
  })
  // Moves a paid order along. Cancelling goes through /cancel, so a paid order is never
  // cancelled without a refund decision.
  .put("/orders/:id/status", async ({params:{id},body,set,admin})=>{
    const status=String((body as any).status);
    const order:any=await StoreOrder.findById(id);
    if(!order){set.status=404;return {message:"Order not found"}}
    if(!["Processing","Shipped","Delivered"].includes(status)){set.status=400;return {message:"Use Cancel to cancel an order"}}
    if(order.paymentStatus!=="Paid"){set.status=400;return {message:"Only paid orders can be shipped or delivered"}}
    if(status==="Processing"||order.status===status||order.status==="Delivered")return {message:"Order updated",order};
    if(order.status==="Cancelled"){set.status=400;return {message:"This order was cancelled"}}
    // ATP ships only once every vendor's items have reached ATP and passed its check.
    if(!vendorPartsReady(order)){set.status=409;return {message:"Some items haven't reached ATP or been checked yet. Check them first."}}
    order.status=status;
    if(status==="Delivered"){
      order.deliveredAt=new Date();
      const proof=(body as any)?.proof||{};
      const photo=/^https:\/\//.test(String(proof.photo||""))?String(proof.photo):"";
      const note=String(proof.note||"").trim().slice(0,300);
      if(photo||note)order.deliveryProof={photo,note,by:adminName(admin),at:new Date()};
    }
    addHistory(order,status,adminName(admin),status==="Delivered"&&order.deliveryProof?.note?order.deliveryProof.note:"");
    await order.save();
    await notifyBuyer(order,status==="Shipped"?"shipped":"delivered");
    return {message:"Order updated",order};
  })
  // ATP has received a vendor's items and checked them. Failed: the vendor replaces it, or the buyer is refunded (Finance).
  .post("/orders/:id/parts/:vendorId/check", async ({params:{id,vendorId},body,set,admin,adminRole}:any)=>{
    const {ok,note,failAction}=(body||{}) as any;
    if(!ok&&String(note||"").trim().length<3){set.status=400;return {message:"Say what's wrong with it; the vendor sees this"}}
    if(!ok&&failAction==="refund"&&!hasRole(adminRole,"finance")){set.status=403;return {message:"Only Finance or an Owner can refund the buyer"}}
    const order:any=await StoreOrder.findById(id);
    if(!order){set.status=404;return {message:"Order not found"}}
    try{const r=await recordCheck(order,vendorId,{ok:!!ok,note:String(note||"").trim().slice(0,300),by:adminName(admin),failAction:failAction==="refund"?"refund":"replace"});return {message:ok?"Checked: the vendor is now owed for it":failAction==="refund"?"The buyer is being refunded for those items":"The vendor has been asked for a replacement",order:r.order}}
    catch(error:any){set.status=400;return {message:error.message}}
  })
  // ATP acting on a vendor's part from what the vendor said by phone, or chasing them:
  // have-it (they confirmed they have it: stops the automatic refund), at-atp (their items reached
  // ATP: check them next), remind (email them what's expected now), note (a call or message logged).
  .post("/orders/:id/parts/:vendorId/:action", async ({params:{id,vendorId,action},body,set,admin}:any)=>{
    if(!["have-it","at-atp","remind","note"].includes(action)){set.status=404;return {message:"Not found"}}
    if(!mongoose.isValidObjectId(id)||!mongoose.isValidObjectId(vendorId)){set.status=404;return {message:"Order not found"}}
    const order:any=await StoreOrder.findById(id);
    if(!order){set.status=404;return {message:"Order not found"}}
    ensureParts(order);
    const part=order.parts.find((p:any)=>String(p.vendor||"")===vendorId);
    if(!part){set.status=404;return {message:"That vendor has nothing in this order"}}
    const vendor:any=await Vendor.findById(vendorId).select("businessName").lean();
    const name=vendor?.businessName||"The vendor";
    const by=adminName(admin);
    const note=String((body as any)?.note||"").trim().replace(/\s+/g," ").slice(0,300);
    const open=order.paymentStatus==="Paid"&&order.status==="Processing"&&part.status==="to_send";
    const reload=async()=>(await StoreOrder.findById(id).populate("user","fullName email phoneNumber").populate("items.vendor","businessName contactName phone email").populate("parts.vendor","businessName contactName phone email"));
    if(action==="note"){
      if(note.length<3){set.status=400;return {message:"Write what happened, e.g. who you spoke to and what they said"}}
      addHistory(order,`Note about ${name}`,by,note);await order.save();
      return {message:"Note saved to the order's history",order:await reload()};
    }
    if(!open){set.status=400;return {message:"Nothing is waiting on this vendor any more"}}
    if(action==="have-it"){
      if(part.confirmedAt){set.status=400;return {message:`${name} has already confirmed`}}
      part.confirmedAt=new Date();
      addHistory(order,`${name} has it (confirmed to ATP)`,by,note);
      await order.save();
      return {message:`Recorded. ${name} now has ${VENDOR_BRING_DAYS} days from payment to bring it to ATP.`,order:await reload()};
    }
    if(action==="at-atp"){
      if(part.droppedAt){set.status=400;return {message:"Already recorded as at ATP"}}
      if(!part.confirmedAt)part.confirmedAt=new Date();
      part.droppedAt=new Date();
      addHistory(order,`${name}'s items arrived at ATP`,by,note);
      await order.save();
      return {message:"Recorded. Check the items next: OK, or failed.",order:await reload()};
    }
    // remind
    if(!hit(`vendor-remind:${order._id}:${vendorId}`,1,10*60_000).ok){set.status=429;return {message:"A reminder went to this vendor in the last 10 minutes"}}
    const start=new Date(part.dueFrom||order.paidAt||order.createdAt);
    const at=(d:Date)=>d.toLocaleString("en-NG",{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"Africa/Lagos"});
    const lines=order.items.filter((i:any)=>String(i.vendor||"")===vendorId&&i.quantity-(i.refundedQuantity||0)>0).map((i:any)=>`<li>${i.quantity-(i.refundedQuantity||0)} × ${esc(i.name)}${i.size?`, size ${esc(i.size)}`:""}${i.color?`, ${esc(i.color)}`:""}</li>`).join("");
    const step=!part.confirmedAt
      ?`<p><strong>What we need now:</strong> confirm in your vendor portal that you have it, by <strong>${at(new Date(start.getTime()+24*3600_000))}</strong>. If it isn't confirmed by then, the order is cancelled for these items and the buyer is refunded.</p><p><strong>Then:</strong> bring it to ATP by <strong>${at(new Date(start.getTime()+VENDOR_BRING_DAYS*864e5))}</strong>.</p>`
      :part.droppedAt
        ?`<p>You've told us it's at ATP. We're checking it and will tell you when you're owed. If it hasn't actually reached us, please bring it today.</p>`
        :`<p><strong>What we need now:</strong> bring it to ATP by <strong>${at(new Date(start.getTime()+VENDOR_BRING_DAYS*864e5))}</strong>, then tap "I've brought it" in your vendor portal.</p>`;
    await mailVendor(vendorId,`Order ${order.orderNumber}: what ATP needs from you`,`<p>This is about order <strong>${esc(order.orderNumber)}</strong>:</p><ul>${lines}</ul>${step}<p>${esc(await dropoffNote())}</p>${note?`<p>A note from ATP: ${esc(note)}</p>`:""}<p>Something wrong? Tell ATP from the order in your portal, or reply to this email.</p>`);
    part.remindedAt=new Date();
    addHistory(order,`Reminder sent to ${name}`,by,note);
    await order.save();
    return {message:`Reminder emailed to ${name}`,order:await reload()};
  })
  // A delivery-proof photo taken by ATP staff.
  .post("/uploads/proof", async ({ body, set }) => handleImageUpload(body,set))
  // Cancel an order. A paid order is refunded in full through Paystack.
  // Staff confirm receipt for a buyer they've called (this closes the order).
  .post("/orders/:id/received", async ({params:{id},body,set,admin}:any)=>{
    const order:any=await StoreOrder.findById(id);
    if(!order){set.status=404;return {message:"Order not found"}}
    try{await confirmReceipt(order,adminName(admin),String((body as any)?.note||"").trim().slice(0,200)||"Confirmed with the buyer by staff");return {message:"Marked as received by the buyer",order}}
    catch(error:any){set.status=400;return {message:error.message}}
  })
  .post("/orders/:id/cancel", async ({params:{id},body,set,admin,adminRole}:any)=>{
    const {reason,restock}=(body||{}) as any;
    if(String(reason||"").trim().length<3){set.status=400;return {message:"Give a reason; the buyer will see it"}}
    const order:any=await StoreOrder.findById(id);
    if(!order){set.status=404;return {message:"Order not found"}}
    if(order.status==="Cancelled"||order.status==="Expired"){set.status=400;return {message:"This order is already closed"}}
    if(order.paymentStatus==="Paid"){
      if(!hasRole(adminRole,"finance")){set.status=403;return {message:"Cancelling a paid order refunds the buyer, which needs Finance or an Owner"}}
      try{await refundStoreOrder(order,{reason:String(reason).trim(),by:adminName(admin),restock:restock!==false})}
      catch(error:any){set.status=502;return {message:`The refund didn't go through: ${error.message}`,order}}
      return {message:"Order cancelled and refund started",order};
    }
    if(order.stockHeld){await releaseStock(order.items);order.stockHeld=false}
    order.status="Cancelled";order.cancelReason=String(reason).trim();
    addHistory(order,"Cancelled",adminName(admin),order.cancelReason);
    await order.save();
    return {message:"Order cancelled",order};
  })
  // Refund a delivered order, for example after a complaint. Restock only if the item came back.
  // Refund one item (or some of a line) that can't be supplied. The rest of the order goes ahead.
  .post("/orders/:id/refund-item", async ({params:{id},body,set,admin}:any)=>{
    const {index,quantity,reason,restock}=(body||{}) as any;
    if(String(reason||"").trim().length<3){set.status=400;return {message:"Give a reason; the buyer sees it in their order history"}}
    const order:any=await StoreOrder.findById(id);
    if(!order){set.status=404;return {message:"Order not found"}}
    try{const result=await refundStoreItem(order,{index:Number(index),quantity:Number(quantity)||1,reason:String(reason).trim(),by:adminName(admin),restock:restock!==false});return {message:"Refund started for that item",order:result.order,amount:result.amount}}
    catch(error:any){set.status=400;return {message:error.message}}
  })
  .post("/orders/:id/refund", async ({params:{id},body,set,admin})=>{
    const {reason,restock}=(body||{}) as any;
    if(String(reason||"").trim().length<3){set.status=400;return {message:"Give a reason; the buyer will see it"}}
    const order:any=await StoreOrder.findById(id);
    if(!order){set.status=404;return {message:"Order not found"}}
    try{await refundStoreOrder(order,{reason:String(reason).trim(),by:adminName(admin),restock:Boolean(restock)})}
    catch(error:any){set.status=400;return {message:error.message,order}}
    return {message:"Refund started",order};
  })
  .get("/complaints", async ()=>({complaints:await StoreComplaint.find().populate("user","fullName email phoneNumber").populate("order","orderNumber total status paymentStatus deliveredAt items refund").sort({status:1,respondBy:1}).lean()}))
  .put("/complaints/:id", async ({params:{id},body,set,admin})=>{
    const {status,resolution,outcome}=(body||{}) as any;
    if(!["resolved","rejected","open"].includes(status)){set.status=400;return {message:"Choose an outcome"}}
    if(status!=="open"&&String(resolution||"").trim().length<5){set.status=400;return {message:"Write the reply the buyer will receive"}}
    const complaint:any=await StoreComplaint.findById(id);
    if(!complaint){set.status=404;return {message:"Report not found"}}
    complaint.status=status;complaint.resolution=String(resolution||"").trim();complaint.outcome=["refund","replacement","partial","no_action"].includes(outcome)?outcome:"";
    if(status!=="open"){complaint.resolvedAt=new Date();complaint.resolvedBy=adminName(admin)}
    await complaint.save();
    const order:any=await StoreOrder.findById(complaint.order);
    if(order&&status!=="open"){addHistory(order,"Problem answered",adminName(admin),complaint.outcome);await order.save();await notifyBuyer(order,"complaint_answered",complaint.resolution)}
    // Vendor money paused by the report is released unless the answer is a refund (the refund settles it).
    if(order&&status!=="open"&&complaint.outcome!=="refund"&&!(await StoreComplaint.exists({order:order._id,status:"open"})))await releaseHold(order._id);
    return {message:"Report updated",complaint};
  });

export default new Elysia({prefix:"/store"})
  .get("/settings", async ()=>({settings:await currentSettings()}))
  // Delivery choices and fees for a basket worth `subtotal`, shown before checkout.
  // `products` (ids) tells whether any item comes from a vendor, who can't offer collection.
  .get("/delivery-options", async ({query})=>{
    const q=query as any;
    const ids=String(q.products||"").split(",").map((id:string)=>id.trim()).filter((id:string)=>/^[a-f0-9]{24}$/i.test(id)).slice(0,50);
    const fromVendors=ids.length?Boolean(await Product.exists({_id:{$in:ids},vendor:{$ne:null}})):false;
    return {options:await deliveryOptions(Math.max(0,Number(q.subtotal)||0),{fromVendors,state:String(q.state||""),city:String(q.city||"")})};
  })
  // Where ATP delivers: the states with a price, and cities that have their own.
  .get("/delivery-states", async ()=>{const areas=deliveryAreas((await StoreSettings.findOne({key:"primary"}).lean())||{});return {states:areas.map(a=>a.state),areas}})
  .get("/products", async ()=>({products:(await Product.find({active:true,price:{$gt:0}}).sort({createdAt:-1})).map(publicProduct)}))
  .get("/products/:slug", async ({params:{slug},set})=>{const found=await Product.findOne({slug,active:true,price:{$gt:0}});const product=found?publicProduct(found):null;if(!product){set.status=404;return {message:"Product not found"}}return {product}})
  .use(guestStore).use(customerStore).use(adminStore);
