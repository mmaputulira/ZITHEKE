import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { applyPageMeta } from "../hooks/usePageMeta.js";
import { setAnalyticsUser, trackPageView } from "../utils/analytics.js";

// Default title and description for each kind of page. Pages with their own
// data (an advert, a category, About Us...) replace these once they load.
const ROUTES = [
  { test: /^\/$/, title: "", description: "Buy and sell phones, electronics, vehicles, property, farm produce and more across Malawi on Zitheke." },
  { test: /^\/buyer\/?$/, title: "Shop on Zitheke", description: "Find great deals from trusted sellers across Malawi." },
  { test: /^\/all-ads/, title: "All adverts", description: "Browse the latest adverts from sellers across Malawi on Zitheke." },
  { test: /^\/browse-listings/, title: "Browse listings", description: "Browse listings by category, price and location on Zitheke." },
  { test: /^\/boosted-ads/, title: "Boosted adverts", description: "Promoted adverts from Zitheke sellers. Boosted adverts are paid promotions." },
  { test: /^\/sellers/, title: "Sellers", description: "Discover trusted sellers and shops on Zitheke." },
  { test: /^\/search/, title: "Search results", description: "Search adverts on Zitheke, Malawi's local marketplace." },
  { test: /^\/category\//, title: "Category", description: "Browse adverts in this category on Zitheke." },
  { test: /^\/ad\//, title: "Advert", description: "View this advert on Zitheke." },
  { test: /^\/profile\//, title: "Seller profile", description: "See this seller's adverts and reviews on Zitheke." },
  { test: /^\/pricing/, title: "Seller plans and advert boosts", description: "Upgrade your seller account or boost an advert on Zitheke." },
  { test: /^\/safety-tips/, title: "Safety tips", description: "How to buy and sell safely on Zitheke." },
  { test: /^\/about/, title: "About Us", description: "Zitheke.com is a Malawian community marketplace to buy, sell and discover goods and services." },
  { test: /^\/privacy-policy/, title: "Privacy Policy", description: "How Zitheke.com protects users and handles fraud and privacy." },
  { test: /^\/terms/, title: "Terms & Conditions", description: "The terms and conditions for using Zitheke.com." },
  { test: /^\/contact/, title: "Contact Support", description: "Contact the Zitheke.com support team." },
  { test: /^\/(buyer\/)?login/, title: "Sign in", description: "Sign in to your Zitheke account." },
  { test: /^\/(buyer\/)?signup/, title: "Create your account", description: "Create a free Zitheke account to buy and sell." },
];

// Private pages: never shown in search results.
const PRIVATE = /^\/(dashboard|buyer\/account|checkout|chats|set-password|reset-password-otp|verify-email|check-email)/;

const RouteMeta = ({ signedIn, mode }) => {
  const { pathname } = useLocation();
  const lastTracked = useRef("");

  useEffect(() => {
    setAnalyticsUser({ signedIn, mode });
  }, [signedIn, mode]);

  // Layout effect so a page's own usePageMeta (a normal effect) runs after and wins.
  useLayoutEffect(() => {
    const route = ROUTES.find((row) => row.test.test(pathname));
    const isPrivate = PRIVATE.test(pathname);
    applyPageMeta({
      title: isPrivate ? "My account" : route?.title || "",
      description: route?.description,
      noindex: isPrivate,
    });
  }, [pathname]);

  // Page view once the page has had a moment to set its title.
  useEffect(() => {
    if (lastTracked.current === pathname) return undefined;
    const timer = window.setTimeout(() => {
      lastTracked.current = pathname;
      trackPageView(pathname);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  return null;
};

export default RouteMeta;
