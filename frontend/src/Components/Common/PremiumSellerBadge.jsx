import React, { useEffect, useState } from "react";
import { Crown } from "lucide-react";
import api from "../../api/axios";

/*
 * "Premium Seller" badge (revenue model spec, section 4). It is shown only while
 * the seller has an active paid Seller Subscription. It is a seller-level badge:
 * it never marks an advert as boosted.
 */
const badgeCache = new Map();

export const fetchPremiumSeller = (uid) => {
  const key = String(uid || "");
  if (!key) return Promise.resolve(false);
  const cached = badgeCache.get(key);
  if (cached && Date.now() - cached.at < 60_000) return cached.promise;
  const promise = api
    .get(`/public/sellers/${encodeURIComponent(key)}/badge`)
    .then(({ data }) => Boolean(data?.premiumSeller))
    .catch(() => false);
  badgeCache.set(key, { promise, at: Date.now() });
  return promise;
};

export const usePremiumSeller = (uid, known) => {
  const [premium, setPremium] = useState(typeof known === "boolean" ? known : false);
  useEffect(() => {
    if (typeof known === "boolean") {
      setPremium(known);
      return undefined;
    }
    let mounted = true;
    fetchPremiumSeller(uid).then((value) => { if (mounted) setPremium(value); });
    return () => { mounted = false; };
  }, [uid, known]);
  return premium;
};

const PremiumSellerBadge = ({ uid, premium, size = "sm", className = "" }) => {
  const active = usePremiumSeller(uid, premium);
  if (!active) return null;
  const sizing = size === "lg" ? "px-3 py-1.5 text-sm" : "px-2.5 py-1 text-xs";
  return (
    <span
      title="This seller has an active Seller Subscription"
      className={`inline-flex items-center gap-1 rounded-full border border-[#F9B233]/40 bg-[#FFF7E2] font-bold text-[#7A5600] ${sizing} ${className}`}
    >
      <Crown size={size === "lg" ? 15 : 13} /> Premium Seller
    </span>
  );
};

export default PremiumSellerBadge;
