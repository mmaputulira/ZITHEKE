import mongoose from "mongoose";
import Ad from "../models/Ad.js";
import Deal from "../models/Deal.js";
import SiteContent from "../models/SiteContent.js";
import { RANKING_DEFAULTS, RANKING_LIMITS } from "../constants/rankingDefaults.js";
import {
  getRankingSettings,
  invalidateRankingCache,
  normalizeRankingSettings,
  rankedAdsQuery,
} from "../Services/promotionRanking.service.js";
import revenueModelReport from "../Services/payments/revenueModelReport.service.js";
import { activeMerchantUids } from "../Services/publicMerchants.service.js";
import Order from "../models/Order.js";
import { dealPricing, findOverlappingDeal } from "../Services/weeklyDeals.service.js";

const fail = (res, error, fallback) =>
  res.status(error?.statusCode || 500).json({ success: false, message: error?.statusCode ? error.message : fallback });

/* ------------------------------------------------------------------ */
/* Promotional ranking settings (Admin > Promotion Ranking)            */
/* ------------------------------------------------------------------ */

export const getAdminRanking = async (req, res) => {
  try {
    const row = await SiteContent.findOne({ key: "ranking" }).lean();
    return res.json({
      success: true,
      settings: await getRankingSettings(),
      defaults: RANKING_DEFAULTS,
      labels: RANKING_LIMITS.labels,
      maxWeight: RANKING_LIMITS.maxWeight,
      updatedAt: row?.updatedAt || null,
      updatedBy: row?.updatedBy || "",
    });
  } catch (error) {
    return fail(res, error, "Unable to load the ranking settings.");
  }
};

export const updateAdminRanking = async (req, res) => {
  try {
    const { settings, error } = normalizeRankingSettings(req.body?.settings || req.body || {});
    if (error) return res.status(400).json({ success: false, message: error });
    const row = await SiteContent.findOneAndUpdate(
      { key: "ranking" },
      { $set: { data: settings, updatedBy: req.admin?.email || "" } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();
    invalidateRankingCache();
    return res.json({ success: true, settings, updatedAt: row.updatedAt, updatedBy: row.updatedBy, message: "Ranking saved. Listings use the new weights within a minute." });
  } catch (error) {
    return fail(res, error, "Unable to save the ranking settings.");
  }
};

/** Top of the ranked list for a placement, so management can see the effect. */
export const previewAdminRanking = async (req, res) => {
  try {
    const placement = ["homepage", "category", "search"].includes(req.query.placement) ? req.query.placement : "category";
    const match = { status: "Approved", ownerUid: { $in: await activeMerchantUids() } };
    if (req.query.category) match.category = String(req.query.category).slice(0, 80);
    const ads = await rankedAdsQuery(Ad, {
      match,
      placement,
      query: String(req.query.q || "").slice(0, 80),
      limit: 15,
      project: { title: 1, price: 1, images: 1, category: 1, ownerName: 1, featured: 1, boostPackageName: 1, boostEndDate: 1, createdAt: 1 },
    });
    return res.json({ success: true, ads });
  } catch (error) {
    return fail(res, error, "Unable to preview the ranking.");
  }
};

/* ------------------------------------------------------------------ */
/* Revenue and seller performance report                               */
/* ------------------------------------------------------------------ */

export const getRevenueModelReport = async (req, res) => {
  try {
    const report = await revenueModelReport.getRevenueModelReport(req.query || {});
    return res.json({ success: true, report });
  } catch (error) {
    console.error("getRevenueModelReport", error);
    return fail(res, error, "Unable to build the revenue report.");
  }
};

/* ------------------------------------------------------------------ */
/* Weekly deals                                                        */
/* ------------------------------------------------------------------ */

const text = (value, max) => String(value ?? "").trim().slice(0, max);

/**
 * Checks a deal sent from Admin. Every deal is linked to an existing advert and
 * has a promotional price; the picture, title and normal price come from the advert.
 */
export const normalizeDeal = (input = {}) => {
  const adId = input.adId ? String(input.adId?._id || input.adId) : "";
  if (!adId) return { error: "Choose the advert this deal is for." };
  if (!mongoose.Types.ObjectId.isValid(adId)) return { error: "Choose a valid advert." };
  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) return { error: "Choose a start and end date." };
  if (endsAt <= startsAt) return { error: "The deal must end after it starts." };
  if (endsAt - startsAt > 62 * 86_400_000) return { error: "A deal can run for at most 62 days." };
  const dealPrice = Number(input.dealPrice);
  if (input.dealPrice === "" || input.dealPrice == null || !Number.isFinite(dealPrice) || dealPrice <= 0) {
    return { error: "Enter the deal price (the discounted price buyers will pay)." };
  }
  return {
    deal: {
      title: text(input.title, 80),
      description: text(input.description, 240),
      badge: text(input.badge, 24),
      dealPrice: Math.round(dealPrice),
      adId,
      image: "",
      linkUrl: "",
      startsAt,
      endsAt,
      isActive: input.isActive === undefined ? true : Boolean(input.isActive),
      sortOrder: Number.isFinite(Number(input.sortOrder)) ? Math.round(Number(input.sortOrder)) : 0,
    },
  };
};

const AD_FIELDS = "title price images status category city ownerName ownerUid reservedOrderId";

/** Public shape of a running deal: always uses the advert's live picture and price. */
const publicDeal = (deal) => {
  const ad = deal.adId && typeof deal.adId === "object" ? deal.adId : null;
  const pricing = ad ? dealPricing(deal, ad) : null;
  return {
    _id: deal._id,
    adId: ad?._id || null,
    title: deal.title || ad?.title || "",
    description: deal.description,
    badge: deal.badge || "Weekly Deal",
    image: ad?.images?.[0] || deal.image || "",
    link: ad ? `/ad/${ad._id}` : deal.linkUrl || "",
    city: ad?.city || "",
    sellerName: ad?.ownerName || "",
    originalPrice: pricing?.originalPrice ?? ad?.price ?? null,
    dealPrice: pricing?.dealPrice ?? deal.dealPrice ?? null,
    discountPercent: pricing?.discountPercent ?? 0,
    savings: pricing?.savings ?? 0,
    endsAt: deal.endsAt,
  };
};

export const listPublicDeals = async (req, res) => {
  try {
    const now = new Date();
    const deals = await Deal.find({ isActive: true, startsAt: { $lte: now }, endsAt: { $gt: now } })
      .sort({ sortOrder: 1, endsAt: 1 })
      .limit(12)
      .populate("adId", AD_FIELDS)
      .lean();
    const visible = deals
      // Only deals on approved, still available adverts with a real discount.
      .filter((d) => (d.adId ? d.adId.status === "Approved" && !d.adId.reservedOrderId && dealPricing(d, d.adId) : d.image))
      .map(publicDeal);
    res.set("Cache-Control", "public, max-age=60");
    return res.json({ success: true, deals: visible });
  } catch (error) {
    console.error("listPublicDeals", error);
    return res.json({ success: true, deals: [] });
  }
};

/** Orders placed at the deal price, per deal, so management can follow results. */
const dealOrderStats = async (dealIds) => {
  if (!dealIds.length) return new Map();
  const rows = await Order.aggregate([
    { $match: { dealId: { $in: dealIds } } },
    {
      $group: {
        _id: "$dealId",
        orders: { $sum: 1 },
        completed: { $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] } },
        open: { $sum: { $cond: [{ $in: ["$status", ["PENDING_SELLER", "ACCEPTED"]] }, 1, 0] } },
        cancelled: { $sum: { $cond: [{ $in: ["$status", ["DECLINED", "CANCELLED"]] }, 1, 0] } },
        completedValue: { $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, "$amount", 0] } },
        savingsGiven: { $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, { $max: [0, { $subtract: [{ $ifNull: ["$listPrice", "$amount"] }, "$amount"] }] }, 0] } },
      },
    },
  ]);
  return new Map(rows.map((r) => [String(r._id), r]));
};

export const listAdminDeals = async (req, res) => {
  try {
    const deals = await Deal.find().sort({ endsAt: -1 }).limit(200).populate("adId", AD_FIELDS).lean();
    const stats = await dealOrderStats(deals.map((d) => d._id));
    const empty = { orders: 0, completed: 0, open: 0, cancelled: 0, completedValue: 0, savingsGiven: 0 };
    return res.json({
      success: true,
      deals: deals.map((d) => {
        const ad = d.adId && typeof d.adId === "object" ? d.adId : null;
        const pricing = ad ? dealPricing(d, ad) : null;
        const { _id, ...rest } = stats.get(String(d._id)) || empty;
        return {
          ...d,
          pricing,
          // Why a deal is not showing, so staff can fix it.
          warning: !ad
            ? "Not linked to an advert. Edit the deal and choose an advert."
            : ad.status !== "Approved"
            ? "The advert is not approved, so the deal is hidden."
            : ad.reservedOrderId
            ? "The advert is reserved by an order, so the deal is hidden."
            : !pricing
            ? "The deal price is not lower than the advert price, so the deal is hidden."
            : "",
          stats: rest,
        };
      }),
    });
  } catch (error) {
    return fail(res, error, "Unable to load the deals.");
  }
};

const assertDealAd = async (deal, excludeId = null) => {
  const ad = await Ad.findById(deal.adId).select("_id status price title").lean();
  if (!ad || ad.status !== "Approved") {
    throw Object.assign(new Error("The advert must exist and be approved."), { statusCode: 400 });
  }
  const price = Number(ad.price);
  if (!Number.isFinite(price) || price <= 0) {
    throw Object.assign(new Error("This advert has no price, so it cannot have a deal price."), { statusCode: 400 });
  }
  if (deal.dealPrice >= price) {
    throw Object.assign(new Error(`The deal price must be lower than the advert price (MWK ${price.toLocaleString("en-GB")}).`), { statusCode: 400 });
  }
  if (deal.isActive) {
    const overlap = await findOverlappingDeal({ adId: deal.adId, startsAt: deal.startsAt, endsAt: deal.endsAt, excludeId });
    if (overlap) {
      throw Object.assign(new Error("This advert already has a deal in the same period. Change the dates or hide the other deal first."), { statusCode: 409 });
    }
  }
  return ad;
};

export const createAdminDeal = async (req, res) => {
  try {
    const { deal, error } = normalizeDeal(req.body || {});
    if (error) return res.status(400).json({ success: false, message: error });
    await assertDealAd(deal);
    const row = await Deal.create({ ...deal, updatedBy: req.admin?.email || "" });
    return res.status(201).json({ success: true, deal: await Deal.findById(row._id).populate("adId", AD_FIELDS).lean(), message: "Deal saved." });
  } catch (error) {
    return fail(res, error, "Unable to save the deal.");
  }
};

export const updateAdminDeal = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ success: false, message: "Deal not found." });
    const { deal, error } = normalizeDeal(req.body || {});
    if (error) return res.status(400).json({ success: false, message: error });
    await assertDealAd(deal, req.params.id);
    const row = await Deal.findByIdAndUpdate(req.params.id, { $set: { ...deal, updatedBy: req.admin?.email || "" } }, { new: true })
      .populate("adId", AD_FIELDS)
      .lean();
    if (!row) return res.status(404).json({ success: false, message: "Deal not found." });
    return res.json({ success: true, deal: row, message: "Deal updated. The homepage shows the change within a minute." });
  } catch (error) {
    return fail(res, error, "Unable to update the deal.");
  }
};

/** Shows or hides a deal without re-checking the whole form. */
export const setAdminDealActive = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ success: false, message: "Deal not found." });
    const current = await Deal.findById(req.params.id).lean();
    if (!current) return res.status(404).json({ success: false, message: "Deal not found." });
    const isActive = Boolean(req.body?.isActive);
    if (isActive && current.adId) {
      const overlap = await findOverlappingDeal({ adId: current.adId, startsAt: current.startsAt, endsAt: current.endsAt, excludeId: current._id });
      if (overlap) return res.status(409).json({ success: false, message: "This advert already has a deal in the same period. Hide the other deal first." });
    }
    await Deal.updateOne({ _id: current._id }, { $set: { isActive, updatedBy: req.admin?.email || "" } });
    return res.json({ success: true, message: isActive ? "Deal switched on." : "Deal hidden." });
  } catch (error) {
    return fail(res, error, "Unable to change the deal.");
  }
};

export const deleteAdminDeal = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ success: false, message: "Deal not found." });
    const row = await Deal.findByIdAndDelete(req.params.id).lean();
    if (!row) return res.status(404).json({ success: false, message: "Deal not found." });
    return res.json({ success: true, message: "Deal removed." });
  } catch (error) {
    return fail(res, error, "Unable to remove the deal.");
  }
};

/** Approved adverts staff can attach to a deal (search by title). */
export const searchDealAdverts = async (req, res) => {
  try {
    const q = String(req.query.q || "").trim().slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Only priced, available adverts can have a deal price.
    const ads = await Ad.find({ status: "Approved", reservedOrderId: null, price: { $gt: 0 }, ...(q ? { title: { $regex: q, $options: "i" } } : {}) })
      .sort({ createdAt: -1 })
      .limit(20)
      .select("title price images city ownerName")
      .lean();
    return res.json({ success: true, ads });
  } catch (error) {
    return fail(res, error, "Unable to search adverts.");
  }
};
