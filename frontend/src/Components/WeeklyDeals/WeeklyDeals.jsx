import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { Clock, MapPin, Store } from "lucide-react";
import DealPrice from "../Common/DealPrice.jsx";
import { handleImageFallback, toMedium } from "../../utils/imageVariants.js";

/*
 * Weekly Deals on the homepage. Each deal is an existing advert shown with its
 * own picture (not a copy), the original price struck through, the deal price,
 * the % off and the saving. Deals disappear on their own when they end.
 */
const timeLeft = (endsAt) => {
  const ms = new Date(endsAt).getTime() - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return "";
  const days = Math.floor(ms / 86_400_000);
  if (days >= 1) return `Ends in ${days} day${days === 1 ? "" : "s"}`;
  const hours = Math.max(1, Math.floor(ms / 3_600_000));
  return `Ends in ${hours} hour${hours === 1 ? "" : "s"}`;
};

const WeeklyDeals = () => {
  const [deals, setDeals] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    let mounted = true;
    axios
      .get("/api/site/deals")
      .then(({ data }) => {
        if (!mounted) return;
        const now = Date.now();
        setDeals((data?.deals || []).filter((d) => new Date(d.endsAt).getTime() > now));
      })
      .catch(() => { if (mounted) setDeals([]); });
    return () => { mounted = false; };
  }, []);

  if (!deals.length) return null;

  const open = (deal) => {
    if (!deal.link) return;
    // Same-site links open in this tab, so the advert page's "Back" returns here.
    let path = deal.link;
    try {
      const url = new URL(deal.link, window.location.origin);
      if (url.origin === window.location.origin) path = `${url.pathname}${url.search}`;
      else return window.open(url.href, "_blank", "noopener,noreferrer");
    } catch { /* relative path */ }
    navigate(path, { state: { from: "/", fromLabel: "Weekly Deals" } });
  };

  return (
    <section className="bg-[#F8FAFC] px-4 py-10 sm:px-6" aria-labelledby="weekly-deals-heading">
      <div className="mx-auto max-w-7xl">
        <div className="mb-5">
          <p className="text-xs font-bold uppercase tracking-[.2em] text-[#2E3192]/55">This week only</p>
          <h2 id="weekly-deals-heading" className="mt-1 text-2xl font-black text-[#1A1D64]">Weekly Deals</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {deals.map((deal) => {
            const left = timeLeft(deal.endsAt);
            return (
              <button
                key={deal._id}
                type="button"
                onClick={() => open(deal)}
                disabled={!deal.link}
                className="group overflow-hidden rounded-2xl border border-[#E4E8FF] bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md disabled:cursor-default"
              >
                <div className="relative aspect-[4/3] bg-[#EEF1FF]">
                  {deal.image ? (
                    <img
                      src={toMedium(deal.image)}
                      alt={deal.title}
                      loading="lazy"
                      onError={(event) => handleImageFallback(event, deal.image, "medium")}
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                  {deal.discountPercent ? (
                    <span className="absolute right-3 top-3 rounded-lg bg-[#E63946] px-2.5 py-1 text-xs font-black text-white shadow">
                      {deal.discountPercent}% OFF
                    </span>
                  ) : null}
                </div>
                <div className="p-4">
                  <p className="line-clamp-2 font-bold text-[#1A1D64]">{deal.title}</p>
                  {deal.description ? <p className="mt-1 line-clamp-2 text-sm text-slate-500">{deal.description}</p> : null}
                  <DealPrice deal={deal} className="mt-2" />
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    {left ? <span className="inline-flex items-center gap-1 font-semibold text-[#7A5600]"><Clock size={12} /> {left}</span> : null}
                    {deal.city ? <span className="inline-flex items-center gap-1"><MapPin size={12} /> {deal.city}</span> : null}
                    {deal.sellerName ? <span className="inline-flex items-center gap-1"><Store size={12} /> {deal.sellerName}</span> : null}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default WeeklyDeals;
