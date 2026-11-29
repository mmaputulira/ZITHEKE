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
import { publicPathFromFile, toPublicUrl } from "../utils/uploadPath.js";
import { activeMerchantUids } from "../Services/publicMerchants.service.js";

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
const SAFE_LINK = /^(?:\/(?!\/)[^\s]*|https?:\/\/[^\s]+)$/i;

export const normalizeDeal = (input = {}) => {
  const title = text(input.title, 80);
  if (!title) return { error: "The deal needs a title." };
  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) return { error: "Choose a start and end date." };
  if (endsAt <= startsAt) return { error: "The deal must end after it starts." };
  if (endsAt - startsAt > 62 * 86_400_000) return { error: "A deal can run for at most 62 days." };
  const adId = input.adId ? String(input.adId) : null;
  if (adId && !mongoose.Types.ObjectId.isValid(adId)) return { error: "Choose a valid advert." };
  const linkUrl = text(input.linkUrl, 300);
  if (linkUrl && !SAFE_LINK.test(linkUrl)) return { error: "The link must start with / or https://." };
  const image = text(input.image, 500);
  if (image && !/^(?:\/(?!\/)|https?:\/\/)/i.test(image)) return { error: "The picture address is not valid." };
  if (!adId && !image) return { error: "Link the deal to an advert or upload a picture." };
  const dealPrice = input.dealPrice === "" || input.dealPrice == null ? null : Number(input.dealPrice);
  if (dealPrice !== null && (!Number.isFinite(dealPrice) || dealPrice < 0)) return { error: "The deal price must be a positive number." };
  return {
    deal: {
      title,
      description: text(input.description, 240),
      badge: text(input.badge, 24),
      dealPrice,
      adId,
      image,
      linkUrl,
      startsAt,
      endsAt,
      isActive: input.isActive === undefined ? true : Boolean(input.isActive),
      sortOrder: Number.isFinite(Number(input.sortOrder)) ? Math.round(Number(input.sortOrder)) : 0,
    },
  };
};

const AD_FIELDS = "title price images status category city ownerName";

export const listPublicDeals = async (req, res) => {
  try {
    const now = new Date();
    const deals = await Deal.find({ isActive: true, startsAt: { $lte: now }, endsAt: { $gt: now } })
      .sort({ sortOrder: 1, endsAt: 1 })
      .limit(12)
      .populate("adId", AD_FIELDS)
      .lean();
    const visible = deals
      .filter((d) => !d.adId || d.adId.status === "Approved")
      .map((d) => ({
        _id: d._id,
        title: d.title,
        description: d.description,
        badge: d.badge,
        dealPrice: d.dealPrice,
        originalPrice: d.adId?.price ?? null,
        image: d.image || d.adId?.images?.[0] || "",
        link: d.linkUrl || (d.adId ? `/ad/${d.adId._id}` : ""),
        city: d.adId?.city || "",
        endsAt: d.endsAt,
      }));
    res.set("Cache-Control", "public, max-age=60");
    return res.json({ success: true, deals: visible });
  } catch (error) {
    console.error("listPublicDeals", error);
    return res.json({ success: true, deals: [] });
  }
};

export const listAdminDeals = async (req, res) => {
  try {
    const deals = await Deal.find().sort({ endsAt: -1 }).limit(200).populate("adId", AD_FIELDS).lean();
    return res.json({ success: true, deals });
  } catch (error) {
    return fail(res, error, "Unable to load the deals.");
  }
};

const assertDealAd = async (adId) => {
  if (!adId) return null;
  const ad = await Ad.findById(adId).select("_id status").lean();
  if (!ad || ad.status !== "Approved") {
    throw Object.assign(new Error("The advert must exist and be approved."), { statusCode: 400 });
  }
  return ad;
};

export const createAdminDeal = async (req, res) => {
  try {
    const { deal, error } = normalizeDeal(req.body || {});
    if (error) return res.status(400).json({ success: false, message: error });
    await assertDealAd(deal.adId);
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
    await assertDealAd(deal.adId);
    const row = await Deal.findByIdAndUpdate(req.params.id, { $set: { ...deal, updatedBy: req.admin?.email || "" } }, { new: true })
      .populate("adId", AD_FIELDS)
      .lean();
    if (!row) return res.status(404).json({ success: false, message: "Deal not found." });
    return res.json({ success: true, deal: row, message: "Deal updated. The homepage shows the change within a minute." });
  } catch (error) {
    return fail(res, error, "Unable to update the deal.");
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

export const uploadDealImage = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: "Choose a picture to upload." });
    return res.json({ success: true, image: toPublicUrl(req, publicPathFromFile(req.file)) });
  } catch (error) {
    return fail(res, error, "Unable to upload the picture.");
  }
};

/** Approved adverts staff can attach to a deal (search by title). */
export const searchDealAdverts = async (req, res) => {
  try {
    const q = String(req.query.q || "").trim().slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const ads = await Ad.find({ status: "Approved", ...(q ? { title: { $regex: q, $options: "i" } } : {}) })
      .sort({ createdAt: -1 })
      .limit(20)
      .select("title price images city ownerName")
      .lean();
    return res.json({ success: true, ads });
  } catch (error) {
    return fail(res, error, "Unable to search adverts.");
  }
};
