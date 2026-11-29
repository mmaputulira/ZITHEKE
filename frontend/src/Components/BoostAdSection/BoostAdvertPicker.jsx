import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, PlusCircle, Rocket, CalendarDays } from "lucide-react";
import api from "../../api/axios";
import { useAuth } from "../../context/AuthContext.jsx";
import { formatPrice } from "../../utils/formatPrice.js";
import { handleImageFallback, toMedium } from "../../utils/imageVariants.js";

export const boostPricingPath = (adId) => `/pricing?mode=boost&adId=${encodeURIComponent(adId)}`;

const formatDate = (value) => (value ? new Date(value).toLocaleDateString("en-GB") : "");

/**
 * Lists the seller's approved adverts so they can pick the one to boost.
 * Picking an advert goes straight to the boost plans for that advert.
 */
const BoostAdvertPicker = ({ onPicked, compact = false }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [ads, setAds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    if (!user?.uid) {
      setLoading(false);
      return undefined;
    }
    (async () => {
      try {
        setLoading(true);
        const { data } = await api.get(`/ads/user/${user.uid}`, { params: { status: "Approved", limit: 60, page: 1 } });
        const rows = Array.isArray(data) ? data : Array.isArray(data?.ads) ? data.ads : [];
        if (mounted) {
          setAds(rows.filter((ad) => ad?.status === "Approved"));
          setError("");
        }
      } catch (err) {
        if (mounted) setError(err?.response?.data?.message || "We could not load your adverts. Please try again.");
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [user?.uid]);

  const pick = (ad) => {
    onPicked?.(ad);
    navigate(boostPricingPath(ad._id));
  };

  if (!user) {
    return (
      <div className="rounded-2xl border border-[#DDE4FF] bg-white p-5 text-center text-sm text-slate-600">
        Sign in to your seller account to choose an advert to boost.
        <button type="button" onClick={() => navigate("/login")} className="mt-3 block w-full rounded-xl bg-[#2E3192] py-2.5 font-semibold text-white">Sign in</button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-10 text-sm text-[#2E3192]">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading your adverts…
      </div>
    );
  }

  if (error) {
    return <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>;
  }

  if (!ads.length) {
    return (
      <div className="rounded-2xl border border-[#DDE4FF] bg-[#F8F9FF] p-6 text-center">
        <p className="font-semibold text-[#1A1D64]">You have no approved adverts yet</p>
        <p className="mt-1 text-sm text-slate-500">Only approved adverts can be boosted. Post an advert and boost it once it is approved.</p>
        <button type="button" onClick={() => navigate("/dashboard/createAd")} className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#2E3192] px-5 py-2.5 text-sm font-semibold text-white">
          <PlusCircle size={16} /> Post an advert
        </button>
      </div>
    );
  }

  return (
    <div className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"}`}>
      {ads.map((ad) => {
        const boosted = Boolean(ad.featured && (!ad.boostEndDate || new Date(ad.boostEndDate) > new Date()));
        return (
          <div key={ad._id} className="flex items-center gap-3 rounded-2xl border border-[#E4E8FF] bg-white p-3 shadow-sm">
            <img
              src={toMedium(ad.images?.[0]) || "/no-image.svg"}
              alt={ad.title || "Advert"}
              onError={(event) => handleImageFallback(event, ad.images?.[0] || "", "medium")}
              className="h-16 w-16 shrink-0 rounded-xl object-cover"
              loading="lazy"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[#1A1D64]">{ad.title}</p>
              {ad.price ? <p className="price-tag text-sm text-[#2E3192]">{formatPrice(ad.price)}</p> : null}
              {boosted ? (
                <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-[#7a5600]">
                  <CalendarDays size={12} /> Boosted until {formatDate(ad.boostEndDate)}
                </p>
              ) : null}
            </div>
            {boosted ? (
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="rounded-full bg-[#F9B233]/20 px-3 py-1 text-xs font-bold text-[#7a5600]">Boosted Ad</span>
                <button type="button" onClick={() => pick(ad)} className="text-xs font-semibold text-[#2E3192] underline">Upgrade</button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => pick(ad)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#2E3192] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#232780]"
              >
                <Rocket size={14} /> Boost
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default BoostAdvertPicker;
