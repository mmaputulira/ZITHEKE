/*
 * Google Analytics 4 for Zitheke.
 *
 * The GA4 tag is added to the page at build time when VITE_GA_MEASUREMENT_ID is
 * set (see vite.config.js). Without it every function here does nothing, so the
 * website works the same with or without analytics.
 *
 * Every event carries `user_type` (buyer, seller or guest) and the same value is
 * set as the user property `account_mode`, so reports can split buyers from sellers.
 * Never send names, emails, phone numbers or other personal details here.
 */

const enabled = () => typeof window !== "undefined" && typeof window.gtag === "function";

let currentUserType = "guest";

export const setAnalyticsUser = ({ signedIn, mode }) => {
  currentUserType = !signedIn ? "guest" : mode === "buyer" ? "buyer" : "seller";
  if (!enabled()) return;
  window.gtag("set", "user_properties", { account_mode: currentUserType });
};

export const trackEvent = (name, params = {}) => {
  if (!enabled()) return;
  try {
    window.gtag("event", name, { user_type: currentUserType, ...params });
  } catch {
    // Analytics must never break the website.
  }
};

export const trackPageView = (path) => {
  if (!enabled()) return;
  trackEvent("page_view", {
    page_path: path,
    page_location: window.location.href,
    page_title: document.title,
  });
};

// Paid services: seller subscription or advert boost.
const serviceCategory = (scope) => (scope === "seller_membership" ? "seller_subscription" : "ad_boost");

export const paidServiceItem = ({ plan, scope, adId }) => ({
  item_id: plan?.slug || plan?._id || "plan",
  item_name: plan?.name || "Plan",
  item_category: serviceCategory(scope),
  ...(adId ? { item_variant: String(adId) } : {}),
  price: Number(plan?.price || 0),
  quantity: 1,
});

export const trackCheckoutStart = ({ plan, scope, adId }) =>
  trackEvent("begin_checkout", {
    currency: "MWK",
    value: Number(plan?.price || 0),
    service_type: serviceCategory(scope),
    items: [paidServiceItem({ plan, scope, adId })],
  });

export const trackPaymentMethod = ({ plan, scope, method }) =>
  trackEvent("add_payment_info", {
    currency: "MWK",
    value: Number(plan?.price || 0),
    payment_type: method,
    service_type: serviceCategory(scope),
  });

export const trackPurchase = ({ plan, scope, adId, transactionId, method }) =>
  trackEvent("purchase", {
    transaction_id: transactionId ? String(transactionId) : undefined,
    currency: "MWK",
    value: Number(plan?.price || 0),
    payment_type: method,
    service_type: serviceCategory(scope),
    items: [paidServiceItem({ plan, scope, adId })],
  });
