/*
 * Payment-based promotional ranking (revenue model spec, section 5).
 *
 * Every listing gets a score from separate factors:
 *   - an active paid boost on THIS advert, its package level and the amount paid
 *     (only where the package includes the placement being shown);
 *   - the seller's active subscription and its tier (seller-level privilege);
 *   - relevance to the buyer's search, listing quality and freshness;
 *   - availability: reserved listings never get promotional priority.
 *
 * A subscription never makes an advert "boosted": the boost bonus only comes from
 * a boost bought for that advert. Management sets the weights in Admin > Promotion
 * Ranking; they are stored in SiteContent under the key "ranking".
 */
import SiteContent from "../models/SiteContent.js";
import Subscription from "../models/Subscription.js";
import User from "../models/User.js";
import { RANKING_DEFAULTS, RANKING_LIMITS } from "../constants/rankingDefaults.js";
import { BOOST_PLACEMENT_VALUES } from "../constants/planKinds.js";

const CACHE_MS = 60_000;
const FAR_FUTURE = new Date("2999-12-31T00:00:00Z");
let settingsCache = { value: null, at: 0 };
let sellersCache = { value: null, at: 0 };

export const invalidateRankingCache = () => {
  settingsCache = { value: null, at: 0 };
  sellersCache = { value: null, at: 0 };
};

/** Clamps every weight to its allowed range. Unknown keys are dropped. */
export const normalizeRankingSettings = (input = {}) => {
  const weights = {};
  for (const [key, def] of Object.entries(RANKING_DEFAULTS.weights)) {
    const raw = input?.weights?.[key];
    const value = raw === undefined || raw === null || raw === "" ? def : Number(raw);
    if (!Number.isFinite(value)) return { error: `"${RANKING_LIMITS.labels[key] || key}" must be a number.` };
    if (value < 0 || value > RANKING_LIMITS.maxWeight) {
      return { error: `"${RANKING_LIMITS.labels[key] || key}" must be between 0 and ${RANKING_LIMITS.maxWeight}.` };
    }
    weights[key] = Math.round(value * 100) / 100;
  }
  const recencyDays = Number(input?.recencyDays ?? RANKING_DEFAULTS.recencyDays);
  if (!Number.isFinite(recencyDays) || recencyDays < 1 || recencyDays > 365) {
    return { error: "Freshness period must be between 1 and 365 days." };
  }
  return { settings: { weights, recencyDays: Math.round(recencyDays) } };
};

export const getRankingSettings = async () => {
  if (settingsCache.value && Date.now() - settingsCache.at < CACHE_MS) return settingsCache.value;
  let value = { ...RANKING_DEFAULTS, weights: { ...RANKING_DEFAULTS.weights } };
  try {
    const row = await SiteContent.findOne({ key: "ranking" }).lean();
    if (row?.data) {
      const { settings } = normalizeRankingSettings(row.data);
      if (settings) value = settings;
    }
  } catch (error) {
    console.error("Ranking settings unavailable, using defaults:", error?.message || error);
  }
  settingsCache = { value, at: Date.now() };
  return value;
};

/**
 * Sellers with an active paid subscription and their tier (plan priority level).
 * Returns parallel arrays so the database can look a seller up inside the query.
 */
export const getPremiumSellers = async () => {
  if (sellersCache.value && Date.now() - sellersCache.at < CACHE_MS) return sellersCache.value;
  const now = new Date();
  const subs = await Subscription.find({
    scope: "seller_membership",
    status: "active",
    $or: [{ endDate: null }, { endDate: { $gt: now } }],
  })
    .select("userId planId endDate")
    .populate("planId", "priorityLevel price name")
    .lean();
  const userIds = [...new Set(subs.map((s) => String(s.userId)))];
  const users = userIds.length ? await User.find({ _id: { $in: userIds } }).select("_id uid").lean() : [];
  const uidById = new Map(users.map((u) => [String(u._id), String(u.uid || "")]));
  const tierByUid = new Map();
  for (const sub of subs) {
    const uid = uidById.get(String(sub.userId));
    if (!uid || Number(sub.planId?.price || 0) <= 0) continue;
    const tier = Math.max(1, Number(sub.planId?.priorityLevel || 1));
    tierByUid.set(uid, Math.max(tier, tierByUid.get(uid) || 0));
  }
  const value = { uids: [...tierByUid.keys()], tiers: [...tierByUid.values()], tierByUid };
  sellersCache = { value, at: Date.now() };
  return value;
};

export const isPremiumSellerUid = async (uid) => {
  const { tierByUid } = await getPremiumSellers();
  return tierByUid.has(String(uid || ""));
};

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Aggregation stages that add `promotion` (isBoosted, premiumSeller) and
 * `promoScore` to each advert. Place after $match and before $sort.
 * placement: "homepage" | "category" | "search" | "any".
 */
export const buildRankingStages = ({ settings, sellers, placement = "category", query = "", now = new Date() }) => {
  const w = settings.weights;
  const placementOk =
    placement === "any"
      ? true
      : { $in: [placement, { $ifNull: ["$boostPlacements", BOOST_PLACEMENT_VALUES] }] };
  const terms = String(query || "")
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 1)
    .slice(0, 6);
  const titleMatchesAll = terms.length
    ? {
        $and: terms.map((t) => ({
          $regexMatch: { input: { $toString: { $ifNull: ["$title", ""] } }, regex: escapeRegex(t), options: "i" },
        })),
      }
    : false;
  const recencyMs = settings.recencyDays * 86_400_000;

  return [
    {
      $addFields: {
        _available: { $eq: [{ $ifNull: ["$reservedOrderId", null] }, null] },
        _boostRunning: {
          $and: [{ $eq: ["$featured", true] }, { $gt: [{ $ifNull: ["$boostEndDate", FAR_FUTURE] }, now] }],
        },
        _sellerTier: {
          $let: {
            vars: { i: { $indexOfArray: [sellers.uids, { $toString: { $ifNull: ["$ownerUid", ""] } }] } },
            in: { $cond: [{ $gte: ["$$i", 0] }, { $arrayElemAt: [sellers.tiers, "$$i"] }, 0] },
          },
        },
        _quality: {
          $add: [
            { $multiply: [0.5, { $divide: [{ $min: [{ $size: { $ifNull: ["$images", []] } }, 5] }, 5] }] },
            {
              $multiply: [
                0.3,
                { $min: [1, { $divide: [{ $strLenCP: { $toString: { $ifNull: ["$description", ""] } } }, 80] }] },
              ],
            },
            { $cond: [{ $gt: [{ $ifNull: ["$price", 0] }, 0] }, 0.2, 0] },
          ],
        },
        _recency: {
          $max: [
            0,
            {
              $subtract: [
                1,
                { $divide: [{ $subtract: [now, { $ifNull: ["$createdAt", now] }] }, recencyMs] },
              ],
            },
          ],
        },
        _relevance: terms.length ? { $cond: [titleMatchesAll, 1, 0.5] } : 0,
      },
    },
    {
      $addFields: {
        _boostScored: { $and: ["$_boostRunning", "$_available", placementOk] },
      },
    },
    {
      $addFields: {
        promotion: {
          isBoosted: "$_boostRunning",
          premiumSeller: { $gt: ["$_sellerTier", 0] },
        },
        promoScore: {
          $add: [
            {
              $cond: [
                "$_boostScored",
                {
                  $add: [
                    w.boostActive,
                    { $multiply: [w.boostPackage, { $ifNull: ["$boostPriority", 1] }] },
                    { $multiply: [w.boostAmount, { $divide: [{ $ifNull: ["$boostAmount", 0] }, 1000] }] },
                  ],
                },
                0,
              ],
            },
            {
              $cond: [
                { $and: [{ $gt: ["$_sellerTier", 0] }, "$_available"] },
                { $add: [w.subscriptionActive, { $multiply: [w.subscriptionTier, "$_sellerTier"] }] },
                0,
              ],
            },
            { $multiply: [w.relevance, "$_relevance"] },
            { $multiply: [w.quality, "$_quality"] },
            { $multiply: [w.recency, "$_recency"] },
            { $cond: ["$_available", 0, -w.unavailablePenalty] },
          ],
        },
      },
    },
    { $project: { _available: 0, _boostRunning: 0, _sellerTier: 0, _quality: 0, _recency: 0, _relevance: 0, _boostScored: 0 } },
  ];
};

/**
 * Runs a ranked listing query: $match → score → sort → page.
 * `project` is an inclusion map; promotion and promoScore are always returned.
 */
export const rankedAdsQuery = async (Ad, { match, placement, query = "", skip = 0, limit = 20, project = null, extraMatch = null }) => {
  const [settings, sellers] = await Promise.all([getRankingSettings(), getPremiumSellers()]);
  const pipeline = [
    { $match: match },
    ...buildRankingStages({ settings, sellers, placement, query }),
    ...(extraMatch ? [{ $match: extraMatch }] : []),
    { $sort: { promoScore: -1, createdAt: -1, _id: -1 } },
    { $skip: skip },
    { $limit: limit },
  ];
  if (project) pipeline.push({ $project: { ...project, promotion: 1, promoScore: 1 } });
  return Ad.aggregate(pipeline);
};

export default {
  buildRankingStages,
  getPremiumSellers,
  getRankingSettings,
  invalidateRankingCache,
  isPremiumSellerUid,
  normalizeRankingSettings,
  rankedAdsQuery,
};
