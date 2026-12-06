/*
 * Weekly Deals pricing (enhancement of 2 December 2026).
 *
 * A deal is linked to an existing advert. It never copies the advert: the
 * picture, title, seller and normal price are always read from the advert, so
 * an updated picture or price shows on the deal straight away. The deal only
 * adds a promotional price and the period it runs. While it runs, the deal
 * price is the price the buyer is charged (orders and cart), not just a label.
 */
import mongoose from "mongoose";
import Deal from "../models/Deal.js";

const toId = (value) => String(value?._id || value || "");

/** Database filter for deals that are running at `now`. */
export const runningDealFilter = (now = new Date()) => ({
  isActive: true,
  startsAt: { $lte: now },
  endsAt: { $gt: now },
  adId: { $ne: null },
  dealPrice: { $gt: 0 },
});

/**
 * The prices a buyer sees for a deal on an advert, or null when the deal does
 * not lower the price (for example after the seller lowered the advert price).
 */
export const dealPricing = (deal, ad) => {
  const originalPrice = Number(ad?.price);
  const dealPrice = Number(deal?.dealPrice);
  if (!deal || !Number.isFinite(originalPrice) || originalPrice <= 0) return null;
  if (!Number.isFinite(dealPrice) || dealPrice <= 0 || dealPrice >= originalPrice) return null;
  const savings = originalPrice - dealPrice;
  return {
    dealId: toId(deal),
    originalPrice,
    dealPrice,
    savings,
    // Rounded down, so the badge never promises more than the real discount.
    discountPercent: Math.max(1, Math.floor((savings / originalPrice) * 100)),
    startsAt: deal.startsAt,
    endsAt: deal.endsAt,
    badge: deal.badge || "Weekly Deal",
  };
};

/** Running deals for these adverts, as a Map of advert id -> deal. */
export const runningDealsForAds = async (adIds, { now = new Date(), session = null } = {}) => {
  const ids = [...new Set((adIds || []).map(toId).filter((id) => mongoose.Types.ObjectId.isValid(id)))];
  if (!ids.length) return new Map();
  const query = Deal.find({ ...runningDealFilter(now), adId: { $in: ids } }).sort({ endsAt: 1 }).lean();
  if (session) query.session(session);
  const map = new Map();
  for (const deal of await query) {
    const key = toId(deal.adId);
    if (!map.has(key)) map.set(key, deal);
  }
  return map;
};

/** The deal prices for one advert right now, or null. */
export const currentDealPricing = async (ad, options = {}) => {
  if (!ad?._id) return null;
  const deals = await runningDealsForAds([ad._id], options);
  return dealPricing(deals.get(toId(ad._id)), ad);
};

/** Adds `deal` (prices) to each advert object that has a running deal. */
export const withDealPricing = async (ads, options = {}) => {
  const list = Array.isArray(ads) ? ads : [];
  const deals = await runningDealsForAds(list.map((ad) => ad?._id), options);
  return list.map((ad) => {
    const pricing = dealPricing(deals.get(toId(ad?._id)), ad);
    return pricing ? { ...ad, deal: pricing } : ad;
  });
};

/**
 * Two deals on the same advert must not overlap in time, otherwise the buyer
 * could see one price and be charged another.
 */
export const findOverlappingDeal = async ({ adId, startsAt, endsAt, excludeId = null }) => {
  if (!adId) return null;
  const query = {
    adId,
    isActive: true,
    startsAt: { $lt: endsAt },
    endsAt: { $gt: startsAt },
  };
  if (excludeId && mongoose.Types.ObjectId.isValid(excludeId)) query._id = { $ne: excludeId };
  return Deal.findOne(query).select("_id title startsAt endsAt").lean();
};

export default {
  currentDealPricing,
  dealPricing,
  findOverlappingDeal,
  runningDealFilter,
  runningDealsForAds,
  withDealPricing,
};
