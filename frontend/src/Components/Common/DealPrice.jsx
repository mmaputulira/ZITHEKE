import React from "react";
import { Tag } from "lucide-react";
import { formatPrice } from "../../utils/formatPrice.js";

/*
 * Weekly Deal price: the original price struck through, the deal price shown
 * prominently, the discount percentage and how much the buyer saves.
 * The deal price is also what the buyer is charged (see orders on the server).
 */
const DealPrice = ({ deal, size = "md", showLabel = true, className = "" }) => {
  if (!deal || !(Number(deal.dealPrice) > 0)) return null;
  const big = size === "lg";
  const showOriginal = Number(deal.originalPrice) > Number(deal.dealPrice);
  return (
    <div className={className}>
      {showLabel ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-[0.14em] text-[#1A1D64]">
            <Tag size={12} /> Weekly Deal
          </span>
          {deal.discountPercent ? (
            <span className="rounded-md bg-[#E63946] px-2 py-0.5 text-[11px] font-black text-white">{deal.discountPercent}% OFF</span>
          ) : null}
        </div>
      ) : null}
      {showOriginal ? (
        <p className={`mt-1 text-slate-400 line-through ${big ? "text-base" : "text-sm"}`} aria-label={`Was ${formatPrice(deal.originalPrice)}`}>
          {formatPrice(deal.originalPrice)}
        </p>
      ) : null}
      <p className={`price-tag font-black text-[#2E3192] ${big ? "text-3xl" : "text-xl"}`}>{formatPrice(deal.dealPrice)}</p>
      {deal.savings > 0 ? (
        <p className={`font-semibold text-[#1B7F3B] ${big ? "text-sm" : "text-xs"}`}>You save {formatPrice(deal.savings)}</p>
      ) : null}
    </div>
  );
};

export default DealPrice;
