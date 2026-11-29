import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { Tag, Clock, MapPin } from "lucide-react";
import { formatPrice } from "../../utils/formatPrice.js";
import { handleImageFallback, toMedium } from "../../utils/imageVariants.js";

/*
 * Weekly deals on the homepage (revenue model spec, section 6). Management adds,
 * edits and ends deals in Admin > Weekly Deals; a deal disappears on its own once
 * its end date passes. The section hides itself when there is no running deal.
 */
const timeLeft = (endsAt) => {
  const ms = new Date(endsAt).getTime() - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return "";
  const days = Math.floor(ms / 86_400_000);
  if (days >= 1) return `${days} day${days === 1 ? "" : "s"} left`;
  const hours = Math.max(1, Math.floor(ms / 3_600_000));
  return `${hours} hour${hours === 1 ? "" : "s"} left`;
};

const isInternal = (link) => typeof link === "string" && link.startsWith("/");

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
    if (isInternal(deal.link)) navigate(deal.link);
    else window.open(deal.link, "_blank", "noopener,noreferrer");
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
            const showOriginal = deal.originalPrice && deal.dealPrice && Number(deal.originalPrice) > Number(deal.dealPrice);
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
                      src={toMedium(deal.image) || deal.image}
                      alt={deal.title}
                      loading="lazy"
                      onError={(event) => handleImageFallback(event, deal.image, "medium")}
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                  {deal.badge ? (
                    <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#F9B233] px-2.5 py-1 text-[11px] font-bold text-[#1A1D64]">
                      <Tag size={12} /> {deal.badge}
                    </span>
                  ) : null}
                </div>
                <div className="p-4">
                  <p className="line-clamp-2 font-bold text-[#1A1D64]">{deal.title}</p>
                  {deal.description ? <p className="mt-1 line-clamp-2 text-sm text-slate-500">{deal.description}</p> : null}
                  <div className="mt-2 flex flex-wrap items-baseline gap-2">
                    {deal.dealPrice ? <span className="price-tag text-lg font-black text-[#2E3192]">{formatPrice(deal.dealPrice)}</span> : null}
                    {showOriginal ? <span className="text-sm text-slate-400 line-through">{formatPrice(deal.originalPrice)}</span> : null}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    {left ? <span className="inline-flex items-center gap-1 font-semibold text-[#7A5600]"><Clock size={12} /> {left}</span> : null}
                    {deal.city ? <span className="inline-flex items-center gap-1"><MapPin size={12} /> {deal.city}</span> : null}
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
