/*
 * Revenue and seller performance report for the two paid services
 * (revenue model spec, section 7): Seller Subscription and Boost an Ad.
 *
 * Revenue counts confirmed (paid) payments only, by the date they were paid.
 */
import Payment from "../../models/Payment.js";
import Subscription from "../../models/Subscription.js";
import User from "../../models/User.js";
import { eligibleMerchantQuery } from "../publicMerchants.service.js";

const SERVICE = Object.freeze({ SUBSCRIPTION: "seller_membership", BOOST: "ad_boost" });
const DAY = 86_400_000;

const createError = (statusCode, message) => Object.assign(new Error(message), { statusCode });

export const parseReportRange = ({ from, to, days } = {}) => {
  const now = new Date();
  let end = to ? new Date(to) : now;
  let start = from ? new Date(from) : new Date(end.getTime() - (Number(days) > 0 ? Number(days) : 30) * DAY);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) throw createError(400, "Invalid report dates.");
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(String(to))) end = new Date(end.getTime() + DAY - 1);
  if (start > end) throw createError(400, "The start date must be before the end date.");
  if (end - start > 3 * 366 * DAY) throw createError(400, "Choose a period of three years or less.");
  return { start, end };
};

const groupFormat = { day: "%Y-%m-%d", week: "%G-W%V", month: "%Y-%m" };

// Payment documents saved before purchaseType existed get it from their subscription.
const withService = [
  {
    $lookup: {
      from: Subscription.collection.name,
      localField: "subscriptionId",
      foreignField: "_id",
      as: "_sub",
      pipeline: [{ $project: { scope: 1, planId: 1, adId: 1 } }],
    },
  },
  {
    $addFields: {
      service: { $ifNull: [{ $arrayElemAt: ["$_sub.scope", 0] }, { $ifNull: ["$purchaseType", SERVICE.BOOST] }] },
      planId: { $arrayElemAt: ["$_sub.planId", 0] },
      paidValue: { $ifNull: ["$paidAmount", "$amount"] },
      paidDate: { $ifNull: ["$paidAt", "$updatedAt"] },
    },
  },
];

const zeroTotals = () => ({ revenue: 0, payments: 0 });

const getRevenueModelReport = async (query = {}) => {
  const { start, end } = parseReportRange(query);
  const groupBy = ["day", "week", "month"].includes(query.groupBy) ? query.groupBy : "day";
  const now = new Date();

  const paidInRange = [
    { $match: { status: "paid" } },
    ...withService,
    { $match: { paidDate: { $gte: start, $lte: end } } },
  ];

  const [byService, byPackage, timeline, spenders, serviceStatus, merchants, membershipNow, boostsNow, repeatSubs, repeatBoosts] =
    await Promise.all([
      Payment.aggregate([...paidInRange, { $group: { _id: "$service", revenue: { $sum: "$paidValue" }, payments: { $sum: 1 } } }]),
      Payment.aggregate([
        ...paidInRange,
        { $group: { _id: { service: "$service", planId: "$planId" }, revenue: { $sum: "$paidValue" }, payments: { $sum: 1 } } },
        { $lookup: { from: "plans", localField: "_id.planId", foreignField: "_id", as: "plan", pipeline: [{ $project: { name: 1, price: 1, priorityLevel: 1 } }] } },
        { $project: { _id: 0, service: "$_id.service", planId: "$_id.planId", name: { $ifNull: [{ $arrayElemAt: ["$plan.name", 0] }, "Removed plan"] }, priorityLevel: { $arrayElemAt: ["$plan.priorityLevel", 0] }, revenue: 1, payments: 1 } },
        { $sort: { service: 1, revenue: -1 } },
      ]),
      Payment.aggregate([
        ...paidInRange,
        {
          $group: {
            _id: { period: { $dateToString: { format: groupFormat[groupBy], date: "$paidDate", timezone: "Africa/Blantyre" } }, service: "$service" },
            revenue: { $sum: "$paidValue" },
          },
        },
        { $sort: { "_id.period": 1 } },
      ]),
      Payment.aggregate([
        ...paidInRange,
        {
          $group: {
            _id: "$userId",
            subscriptionSpend: { $sum: { $cond: [{ $eq: ["$service", SERVICE.SUBSCRIPTION] }, "$paidValue", 0] } },
            boostSpend: { $sum: { $cond: [{ $eq: ["$service", SERVICE.BOOST] }, "$paidValue", 0] } },
            total: { $sum: "$paidValue" },
            payments: { $sum: 1 },
          },
        },
        { $sort: { total: -1 } },
        { $limit: 25 },
        { $lookup: { from: User.collection.name, localField: "_id", foreignField: "_id", as: "user", pipeline: [{ $project: { name: 1, email: 1, uid: 1 } }] } },
        { $project: { _id: 0, userId: "$_id", name: { $ifNull: [{ $arrayElemAt: ["$user.name", 0] }, "Unknown seller"] }, email: { $arrayElemAt: ["$user.email", 0] }, uid: { $arrayElemAt: ["$user.uid", 0] }, subscriptionSpend: 1, boostSpend: 1, total: 1, payments: 1 } },
      ]),
      // Active / expired / pending services right now. A service is "active" only
      // while its end date is in the future.
      Subscription.aggregate([
        {
          $project: {
            scope: { $ifNull: ["$scope", SERVICE.BOOST] },
            state: {
              $switch: {
                branches: [
                  { case: { $and: [{ $eq: ["$status", "active"] }, { $gt: [{ $ifNull: ["$endDate", now] }, now] }] }, then: "active" },
                  { case: { $eq: ["$status", "active"] }, then: "expired" },
                  { case: { $eq: ["$status", "expired"] }, then: "expired" },
                  { case: { $eq: ["$status", "pending"] }, then: "pending" },
                  { case: { $eq: ["$endedReason", "upgraded"] }, then: "upgraded" },
                ],
                default: "other",
              },
            },
          },
        },
        { $group: { _id: { scope: "$scope", state: "$state" }, count: { $sum: 1 } } },
      ]),
      User.find(eligibleMerchantQuery).select("_id").lean(),
      Subscription.distinct("userId", { scope: SERVICE.SUBSCRIPTION, status: "active", endDate: { $gt: now } }),
      Subscription.find({ scope: SERVICE.BOOST, status: "active", endDate: { $gt: now } }).select("userId adId").lean(),
      // Renewal: sellers / adverts that bought the same service more than once (all time).
      Subscription.aggregate([
        { $match: { scope: SERVICE.SUBSCRIPTION, status: { $in: ["active", "expired", "cancelled"] }, activatedAt: { $ne: null } } },
        { $group: { _id: "$userId", n: { $sum: 1 } } },
        { $group: { _id: null, buyers: { $sum: 1 }, repeat: { $sum: { $cond: [{ $gt: ["$n", 1] }, 1, 0] } } } },
      ]),
      Subscription.aggregate([
        { $match: { scope: SERVICE.BOOST, status: { $in: ["active", "expired", "cancelled"] }, activatedAt: { $ne: null }, adId: { $ne: null } } },
        { $group: { _id: "$adId", n: { $sum: 1 } } },
        { $group: { _id: null, buyers: { $sum: 1 }, repeat: { $sum: { $cond: [{ $gt: ["$n", 1] }, 1, 0] } } } },
      ]),
    ]);

  const totals = { subscription: zeroTotals(), boost: zeroTotals() };
  for (const row of byService) {
    const key = row._id === SERVICE.SUBSCRIPTION ? "subscription" : "boost";
    totals[key].revenue += row.revenue;
    totals[key].payments += row.payments;
  }
  totals.total = { revenue: totals.subscription.revenue + totals.boost.revenue, payments: totals.subscription.payments + totals.boost.payments };

  const periods = new Map();
  for (const row of timeline) {
    const entry = periods.get(row._id.period) || { period: row._id.period, subscription: 0, boost: 0 };
    entry[row._id.service === SERVICE.SUBSCRIPTION ? "subscription" : "boost"] += row.revenue;
    periods.set(row._id.period, entry);
  }

  const services = {
    subscription: { active: 0, expired: 0, pending: 0, upgraded: 0 },
    boost: { active: 0, expired: 0, pending: 0, upgraded: 0 },
  };
  for (const row of serviceStatus) {
    const key = row._id.scope === SERVICE.SUBSCRIPTION ? "subscription" : "boost";
    if (row._id.state in services[key]) services[key][row._id.state] += row.count;
  }

  const merchantIds = new Set(merchants.map((m) => String(m._id)));
  const subscribed = new Set(membershipNow.map(String));
  const boosting = new Set(boostsNow.map((b) => String(b.userId)));
  const subscribedSellers = [...subscribed].filter((id) => merchantIds.has(id)).length;
  const rate = (row) => {
    const r = row?.[0];
    return r && r.buyers ? { buyers: r.buyers, repeat: r.repeat, rate: Math.round((r.repeat / r.buyers) * 1000) / 10 } : { buyers: 0, repeat: 0, rate: 0 };
  };

  return {
    range: { start, end, groupBy },
    totals,
    byPackage: byPackage.map((row) => ({ ...row, service: row.service === SERVICE.SUBSCRIPTION ? "subscription" : "boost" })),
    timeline: [...periods.values()],
    services,
    sellers: {
      totalSellers: merchantIds.size,
      subscribedSellers,
      nonSubscribedSellers: Math.max(0, merchantIds.size - subscribedSellers),
      boostedAdverts: new Set(boostsNow.map((b) => String(b.adId))).size,
      sellersBoosting: boosting.size,
      sellersUsingBoth: [...subscribed].filter((id) => boosting.has(id)).length,
    },
    renewal: { subscription: rate(repeatSubs), boost: rate(repeatBoosts) },
    topSpenders: spenders,
  };
};

export default { getRevenueModelReport, parseReportRange };
