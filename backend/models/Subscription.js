import mongoose from "mongoose";
import {
  SUBSCRIPTION_STATUSES,
  SUBSCRIPTION_STATUS_VALUES,
} from "../constants/subscriptionStatuses.js";

const subscriptionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    subscriptionReference: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
      trim: true,
      maxlength: 120,
    },
    planId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Plan",
      required: true,
      index: true,
    },
    adId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Ad",
      default: null,
      index: true,
    },
    scope: {
      type: String,
      enum: ["ad_boost", "seller_membership"],
      default: "ad_boost",
      index: true,
    },
    status: {
      type: String,
      enum: SUBSCRIPTION_STATUS_VALUES,
      default: SUBSCRIPTION_STATUSES.PENDING,
      index: true,
    },
    startDate: {
      type: Date,
      default: null,
    },
    endDate: {
      type: Date,
      default: null,
    },
    activatedAt: {
      type: Date,
      default: null,
    },
    expiredAt: {
      type: Date,
      default: null,
    },
    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
      default: null,
    },
    autoDowngraded: {
      type: Boolean,
      default: false,
    },
    // Why a service ended early, e.g. "upgraded" when a higher boost package replaced it.
    endedReason: { type: String, default: "", maxlength: 40 },
    replacedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Subscription", default: null },
    performanceSnapshot: {
      viewsAtStart: { type: Number, default: null },
      savesAtStart: { type: Number, default: null },
      capturedAt: { type: Date, default: null },
    },
  },
  { timestamps: true }
);

subscriptionSchema.index({ userId: 1, status: 1, createdAt: -1 });
subscriptionSchema.index({ status: 1, endDate: 1 });
subscriptionSchema.index({ userId: 1, adId: 1, status: 1, createdAt: -1 });
subscriptionSchema.index(
  { userId: 1, adId: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: SUBSCRIPTION_STATUSES.ACTIVE,
      adId: { $type: "objectId" },
    },
  }
);
subscriptionSchema.index(
  { userId: 1, scope: 1, status: 1 },
  {
    name: "uniq_active_seller_membership",
    unique: true,
    partialFilterExpression: {
      status: SUBSCRIPTION_STATUSES.ACTIVE,
      scope: "seller_membership",
    },
  }
);

const Subscription = mongoose.model("Subscription", subscriptionSchema);
export default Subscription;
