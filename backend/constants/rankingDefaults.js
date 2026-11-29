// Starting weights for the promotional ranking. Management changes them in
// Admin > Promotion Ranking without code changes.
//
// With these values a running boost always lifts an advert above ordinary
// listings, higher packages and larger payments rank higher among boosted
// adverts, a seller subscription gives a smaller seller-level lift, and
// relevance, quality and freshness order everything else.
export const RANKING_DEFAULTS = Object.freeze({
  weights: Object.freeze({
    boostActive: 100, // base lift for an advert with a running paid boost
    boostPackage: 20, // extra per boost package level (Starter 1 ... Max 4)
    boostAmount: 2, // extra per MWK 1,000 paid for the boost
    subscriptionActive: 15, // seller has an active paid subscription
    subscriptionTier: 5, // extra per subscription tier level
    relevance: 40, // matches the buyer's search words
    quality: 10, // photos, description and price filled in
    recency: 10, // newer adverts first
    unavailablePenalty: 200, // reserved / not available: never promoted
  }),
  recencyDays: 30,
});

export const RANKING_LIMITS = Object.freeze({
  maxWeight: 1000,
  labels: Object.freeze({
    boostActive: "Active boost",
    boostPackage: "Boost package level",
    boostAmount: "Boost amount paid (per MWK 1,000)",
    subscriptionActive: "Active seller subscription",
    subscriptionTier: "Subscription tier level",
    relevance: "Search relevance",
    quality: "Listing quality",
    recency: "Freshness",
    unavailablePenalty: "Unavailable listing penalty",
  }),
});
