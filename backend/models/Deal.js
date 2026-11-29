import mongoose from "mongoose";

// A homepage "This week's deals" entry, managed in Admin > Weekly Deals.
// It shows only between startsAt and endsAt, so it disappears by itself.
const dealSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, default: "", trim: true, maxlength: 240 },
    badge: { type: String, default: "", trim: true, maxlength: 24 }, // e.g. "20% off"
    dealPrice: { type: Number, default: null, min: 0 },
    adId: { type: mongoose.Schema.Types.ObjectId, ref: "Ad", default: null, index: true },
    image: { type: String, default: "", trim: true, maxlength: 500 },
    linkUrl: { type: String, default: "", trim: true, maxlength: 300 },
    startsAt: { type: Date, required: true, index: true },
    endsAt: { type: Date, required: true, index: true },
    isActive: { type: Boolean, default: true, index: true },
    sortOrder: { type: Number, default: 0 },
    updatedBy: { type: String, default: "" },
  },
  { timestamps: true }
);

dealSchema.index({ isActive: 1, startsAt: 1, endsAt: 1, sortOrder: 1 });

export default mongoose.model("Deal", dealSchema);
