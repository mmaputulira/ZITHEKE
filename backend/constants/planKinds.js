// Seller Subscription and Boost an Ad are separate services with separate packages.
export const PLAN_KINDS = Object.freeze({ SUBSCRIPTION: "subscription", BOOST: "boost" });
export const PLAN_KIND_VALUES = Object.freeze(Object.values(PLAN_KINDS));

// Where a boost package promotes the advert.
export const BOOST_PLACEMENTS = Object.freeze({ HOMEPAGE: "homepage", CATEGORY: "category", SEARCH: "search" });
export const BOOST_PLACEMENT_VALUES = Object.freeze(Object.values(BOOST_PLACEMENTS));

// Plans saved before packages were split have no kind: they are seller subscriptions.
export const planKindOf = (plan) => (plan?.kind === PLAN_KINDS.BOOST ? PLAN_KINDS.BOOST : PLAN_KINDS.SUBSCRIPTION);

// Starting boost packages, created once if none exist. Same prices and periods as
// the plans sellers used for boosts until now, so nothing changes for sellers.
// Prices, periods and placements are edited in Admin > Plans & Pricing.
export const DEFAULT_BOOST_PACKAGES = Object.freeze([
  { name: "Boost Starter", slug: "boost-starter", price: 3000, durationDays: 7, priorityLevel: 1, placements: ["category", "search"], features: ["7 days of extra visibility", "Boosted Ad label", "Higher in category and search results"] },
  { name: "Boost Standard", slug: "boost-standard", price: 5000, durationDays: 14, priorityLevel: 2, placements: ["category", "search"], features: ["14 days of extra visibility", "Boosted Ad label", "Higher in category and search results"] },
  { name: "Boost Plus", slug: "boost-plus", price: 7000, durationDays: 21, priorityLevel: 3, placements: ["homepage", "category", "search"], features: ["21 days of extra visibility", "Boosted Ad label", "Homepage promotional placement", "Higher in category and search results"] },
  { name: "Boost Max", slug: "boost-max", price: 10000, durationDays: 28, priorityLevel: 4, placements: ["homepage", "category", "search"], features: ["28 days of maximum visibility", "Boosted Ad label", "Top homepage placement", "Top of category and search results"] },
]);
