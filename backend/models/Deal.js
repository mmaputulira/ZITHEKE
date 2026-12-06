import mongoose from "mongoose";

// A homepage Weekly Deal, managed in Admin > Weekly Deals. It is linked to an
// existing advert and only adds a promotional price for a period: the picture,
// title, seller and normal price are always read from the advert itself.
// It shows only between startsAt and endsAt, so it disappears by itself.
// `image` and `linkUrl` remain only for deals created before deals had to be
// linked to an advert.
const dealSchema = new mongoose.Schema(
  {
    title: { type: String, default: "", trim: true, maxlength: 80 }, // optional: the advert title is used when empty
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
