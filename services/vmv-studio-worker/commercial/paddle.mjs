import {createHmac,timingSafeEqual} from "node:crypto";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Raw body only. Never accept unsigned parsed objects or browser-supplied grants.
export function verifyPaddle(raw,header,secret,{now=Date.now(),toleranceSeconds=300}={}){
 if(!Buffer.isBuffer(raw)||raw.length>1024*1024||typeof header!=="string"||header.length>4096||typeof secret!=="string"||!secret)throw Error("invalid_webhook");
 const parts=header.split(";").map(s=>s.trim()),timestamps=parts.filter(p=>p.startsWith("ts=")),sigs=parts.filter(p=>p.startsWith("h1=")).map(p=>p.slice(3));
 if(timestamps.length!==1||!/^ts=\d{1,12}$/.test(timestamps[0])||!sigs.length)throw Error("invalid_signature");
 const ts=timestamps[0].slice(3);if(Math.abs(now/1000-Number(ts))>toleranceSeconds)throw Error("stale_signature");
 const expected=createHmac("sha256",secret).update(ts+":").update(raw).digest();
 if(!sigs.some(s=>/^[a-f0-9]{64}$/i.test(s)&&timingSafeEqual(Buffer.from(s,"hex"),expected)))throw Error("invalid_signature");
 const e=JSON.parse(raw.toString("utf8"));if(!/^evt_[a-zA-Z0-9]+$/.test(e.event_id||"")||!e.data||!Number.isFinite(Date.parse(e.occurred_at)))throw Error("invalid_event");return e;
}
// Requires a server-created checkout intent and a provider transaction fetched
// independently with the Paddle API; never grant based solely on custom_data.
export function validateCreditPurchase(event,intent,verifiedTransaction,priceCatalog){
 const t=event?.data, v=verifiedTransaction;
 if(event?.event_type!=="transaction.completed"||t?.status!=="completed"||v?.status!=="completed"||t.id!==v.id||!/^txn_[a-zA-Z0-9]+$/.test(t.id||""))throw Error("unconfirmed_transaction");
 if(!intent||!uuid.test(intent.id)||!uuid.test(intent.user_id)||intent.kind!=="credits"||intent.provider_transaction_id!==t.id||intent.customer_id!==t.customer_id||v.customer_id!==t.customer_id)throw Error("unknown_checkout");
 if(t.custom_data?.intent_id!==intent.id||v.custom_data?.intent_id!==intent.id||v.subscription_id)throw Error("checkout_mismatch");
 const items=v.items;if(!Array.isArray(items)||items.length!==1||items[0].quantity!==1||items[0].price?.id!==intent.price_id)throw Error("price_mismatch");
 const p=priceCatalog[intent.price_id];if(!p||p.kind!=="credits"||!Number.isSafeInteger(p.credits)||p.credits<1||p.credits>100000)throw Error("unknown_price");
 return {eventId:event.event_id,transactionId:t.id,intentId:intent.id,userId:intent.user_id,priceId:intent.price_id,credits:p.credits};
}
export const billingPolicy=Object.freeze({provider:"paddle",membershipUSD:4.99,interval:"month",credits:"prepaid",live:false});
