import mongoose from "mongoose";
import Plan from "../../models/Plan.js";
import Subscription from "../../models/Subscription.js";
import { MEMBERSHIP_PLANS } from "../../constants/membershipPlans.js";
import { SUBSCRIPTION_STATUSES } from "../../constants/subscriptionStatuses.js";
import { BOOST_PLACEMENT_VALUES, DEFAULT_BOOST_PACKAGES, PLAN_KINDS } from "../../constants/planKinds.js";

const createError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const assertObjectId = (value, label) => {
  if (!mongoose.Types.ObjectId.isValid(value)) {
    throw createError(400, `Invalid ${label}`);
  }
};

// kind "boost" lists advert boost packages; "subscription" lists seller plans
// (older plans saved without a kind are seller plans). No kind lists both.
const kindFilter = (kind) => {
  if (kind === PLAN_KINDS.BOOST) return { kind: PLAN_KINDS.BOOST };
  if (kind === PLAN_KINDS.SUBSCRIPTION) return { kind: { $ne: PLAN_KINDS.BOOST } };
  return {};
};

const listPublicPlans = async (kind = "") => {
  return await Plan.find({
    isActive: true,
    slug: { $ne: MEMBERSHIP_PLANS.FREE },
    ...kindFilter(kind),
  })
    .sort({ priorityLevel: -1, price: 1, durationDays: 1 })
    .lean();
};

const getPlanBySlug = async (slug) => {
  const plan = await Plan.findOne({
    slug: String(slug || "").trim().toLowerCase(),
    isActive: true,
  }).lean();

  if (!plan) {
    throw createError(404, "Plan not found");
  }

  return plan;
};

const getActivePlanById = async (planId) => {
  assertObjectId(planId, "planId");

  const plan = await Plan.findOne({ _id: planId, isActive: true });
  if (!plan) {
    throw createError(404, "Plan not found or inactive");
  }

  return plan;
};

const listAllPlansForAdmin = async () => {
  return await Plan.find()
    .sort({ priorityLevel: -1, createdAt: 1 })
    .lean();
};

const normalizePlanPayload = (payload = {}) => ({
  name: String(payload.name || "").trim(),
  slug: String(payload.slug || "").trim().toLowerCase(),
  price: Number(payload.price),
  currency: String(payload.currency || "MWK").trim().toUpperCase(),
  durationDays: Number(payload.durationDays),
  features: Array.isArray(payload.features)
    ? payload.features.map((feature) => String(feature).trim()).filter(Boolean)
    : [],
  isActive:
    payload.isActive === undefined ? true : Boolean(payload.isActive),
  priorityLevel: Number(payload.priorityLevel ?? 0),
  kind: payload.kind === PLAN_KINDS.BOOST ? PLAN_KINDS.BOOST : PLAN_KINDS.SUBSCRIPTION,
  placements: normalizePlacements(payload.kind, payload.placements),
});

const normalizePlacements = (kind, placements) => {
  if (kind !== PLAN_KINDS.BOOST) return undefined;
  const list = Array.isArray(placements) ? placements.filter((p) => BOOST_PLACEMENT_VALUES.includes(p)) : [];
  return list.length ? [...new Set(list)] : ["category", "search"];
};

const assertKindAllowed = (slug, kind) => {
  if (slug === MEMBERSHIP_PLANS.FREE && kind === PLAN_KINDS.BOOST) {
    throw createError(409, "The FREE plan is a seller plan and cannot be a boost package");
  }
};

const assertUniqueSlug = async (slug, excludeId = null) => {
  const existing = await Plan.findOne({
    slug,
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  }).select("_id slug");

  if (existing) {
    throw createError(409, "Plan slug already exists");
  }
};

const assertAllowedPlanPrice = (slug, price) => {
  if (slug === MEMBERSHIP_PLANS.FREE) {
    if (Number(price) !== 0) {
      throw createError(409, "FREE plan price must be 0 MWK");
    }
    return;
  }

  if (!Number.isFinite(Number(price)) || Number(price) <= 0) {
    throw createError(409, "Premium plan price must be greater than 0 MWK");
  }
};

const createPlan = async (payload) => {
  const normalized = normalizePlanPayload(payload);
  assertKindAllowed(normalized.slug, normalized.kind);
  assertAllowedPlanPrice(normalized.slug, normalized.price);
  await assertUniqueSlug(normalized.slug);
  return await Plan.create(normalized);
};

const updatePlan = async (planId, payload) => {
  assertObjectId(planId, "planId");
  const plan = await Plan.findById(planId);

  if (!plan) {
    throw createError(404, "Plan not found");
  }

  const nextSlug =
    payload.slug === undefined
      ? plan.slug
      : String(payload.slug || "").trim().toLowerCase();

  await assertUniqueSlug(nextSlug, plan._id);
  const nextPrice =
    payload.price === undefined ? Number(plan.price) : Number(payload.price);
  assertAllowedPlanPrice(nextSlug, nextPrice);

  if (payload.name !== undefined) plan.name = String(payload.name).trim();
  if (payload.slug !== undefined) plan.slug = nextSlug;
  if (payload.price !== undefined) plan.price = Number(payload.price);
  if (payload.currency !== undefined) {
    plan.currency = String(payload.currency).trim().toUpperCase();
  }
  if (payload.durationDays !== undefined) {
    plan.durationDays = Number(payload.durationDays);
  }
  if (payload.features !== undefined) {
    plan.features = Array.isArray(payload.features)
      ? payload.features.map((feature) => String(feature).trim()).filter(Boolean)
      : [];
  }
  if (payload.isActive !== undefined) plan.isActive = Boolean(payload.isActive);
  if (payload.priorityLevel !== undefined) {
    plan.priorityLevel = Number(payload.priorityLevel);
  }
  if (payload.kind !== undefined) {
    const nextKind = payload.kind === PLAN_KINDS.BOOST ? PLAN_KINDS.BOOST : PLAN_KINDS.SUBSCRIPTION;
    assertKindAllowed(nextSlug, nextKind);
    if (nextKind !== (plan.kind || PLAN_KINDS.SUBSCRIPTION)) {
      const inUse = await Subscription.exists({ planId: plan._id, status: { $in: [SUBSCRIPTION_STATUSES.ACTIVE, SUBSCRIPTION_STATUSES.PENDING] } });
      if (inUse) throw createError(409, "This plan has active or pending purchases, so it cannot switch between seller plan and boost package. Create a new plan instead.");
    }
    plan.kind = nextKind;
  }
  if (payload.kind !== undefined || payload.placements !== undefined) {
    plan.placements = normalizePlacements(plan.kind, payload.placements ?? plan.placements);
  }

  await plan.save();
  return plan;
};

const deletePlan = async (planId) => {
  assertObjectId(planId, "planId");
  const plan = await Plan.findById(planId);

  if (!plan) {
    throw createError(404, "Plan not found");
  }

  if (plan.slug === MEMBERSHIP_PLANS.FREE) {
    throw createError(409, "FREE plan cannot be deleted");
  }

  const activeSubscriptions = await Subscription.exists({
    planId: plan._id,
    status: SUBSCRIPTION_STATUSES.ACTIVE,
  });

  if (activeSubscriptions) {
    throw createError(409, "Cannot delete a plan with active subscriptions");
  }

  await Plan.deleteOne({ _id: plan._id });
  return { deleted: true, id: planId };
};

/**
 * Creates the starting boost packages once, when there are none yet.
 * Safe to run on every start: it never changes existing plans.
 */
const ensureDefaultBoostPackages = async () => {
  const existing = await Plan.exists({ kind: PLAN_KINDS.BOOST });
  if (existing) return { created: 0 };
  let created = 0;
  for (const pkg of DEFAULT_BOOST_PACKAGES) {
    const res = await Plan.updateOne(
      { slug: pkg.slug },
      { $setOnInsert: { ...pkg, currency: "MWK", isActive: true, kind: PLAN_KINDS.BOOST } },
      { upsert: true }
    );
    created += Number(res.upsertedCount || 0);
  }
  return { created };
};

export default {
  ensureDefaultBoostPackages,
  listPublicPlans,
  getPlanBySlug,
  getActivePlanById,
  listAllPlansForAdmin,
  createPlan,
  updatePlan,
  deletePlan,
};
