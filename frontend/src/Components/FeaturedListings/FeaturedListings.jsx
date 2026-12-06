import React, { useEffect, useState } from "react";
import { formatPrice } from "../../utils/formatPrice.js";
import { motion, useReducedMotion } from "framer-motion";
import axios from "axios";
import { MapPin, Loader2, Star, Store } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Swiper, SwiperSlide } from "swiper/react";
import { Autoplay, Pagination, Mousewheel, A11y } from "swiper/modules";
import {
  getCardImageOrFallback,
  getPrimaryImage,
  handleImageFallback,
} from "../../utils/imageVariants";

import "swiper/css";
import "swiper/css/pagination";

const BASE_URL = "/api";

const FeaturedListings = () => {
  const [ads, setAds] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const fetchAds = async () => {
      try {
        // Every advert with a paid, active boost qualifies for Featured Listings,
        // whatever its package or category. Higher packages are ranked first.
        const res = await axios.get(`${BASE_URL}/ads/promo?limit=12&placement=any`);
        const data = Array.isArray(res.data)
          ? res.data
          : res.data?.ads || [];
        setAds(data.slice(0, 12));
      } catch (error) {
        console.error("Error fetching featured ads:", error);
        setAds([]);
      } finally {
        setLoading(false);
      }
    };
    fetchAds();
  }, []);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh]">
        <Loader2 className="animate-spin text-[#2E3192]" size={32} />
        <p className="text-gray-600 mt-3 font-medium">
          Fetching Featured Listings...
        </p>
      </div>
    );
  }

  return (
    <section
      id="featured-ads"
      style={{
        "--brand": "#2E3192",
        "--surface": "#ffffff",
        "--border": "rgba(15,23,42,0.10)",
        "--shadow": "0 16px 40px rgba(2,6,23,0.12)",
        "--radius": "24px",
        "--space": "16px",
      }}
      className="py-20 bg-gradient-to-b from-white to-[#F8FAFC] relative overflow-hidden"
    >
      {/* subtle noise */}
      <div className="absolute inset-0 opacity-[0.05] bg-[radial-gradient(#000_1px,transparent_1px)] [background-size:18px_18px] pointer-events-none" />

      <div className="relative max-w-7xl mx-auto px-6 md:px-10 font-[Poppins]">
        {/* HEADING */}
        <div className="text-center mb-14">
          <motion.h2
            initial={{ y: 20, opacity: 0 }}
            whileInView={{ y: 0, opacity: 1 }}
            transition={{ duration: reduceMotion ? 0 : 0.6 }}
            className="text-3xl md:text-5xl font-bold text-[#0E3C57] mb-4"
          >
            Featured <span className="text-[var(--brand)]">Listings</span>
          </motion.h2>
          <p className="text-gray-600 max-w-2xl mx-auto">
            Boosted adverts from Zitheke sellers, featured here for the length of their boost.
          </p>
        </div>

        {/* SLIDER */}
        {ads.length === 0 ? (
          <p className="text-center text-gray-500">No featured adverts right now. Boost an advert to feature it here.</p>
        ) : (
          <Swiper
            modules={[Autoplay, Pagination, Mousewheel, A11y]}
            autoplay={{ delay: 3500, disableOnInteraction: false, pauseOnMouseEnter: true }}
            mousewheel={{ forceToAxis: true, sensitivity: 0.8, thresholdDelta: 6 }}
            speed={550}
            pagination={{ clickable: true }}
            spaceBetween={24}
            loop
            grabCursor
            breakpoints={{
              0: { slidesPerView: 1.15, spaceBetween: 14 },
              480: { slidesPerView: 1.4, spaceBetween: 16 },
              640: { slidesPerView: 2 },
              1024: { slidesPerView: 3 },
              1280: { slidesPerView: 4 },
            }}
            className="pb-16"
          >
            {ads.map((ad, idx) => (
              <SwiperSlide key={idx}>
                <motion.div
                  whileHover={{ y: reduceMotion ? 0 : -6 }}
                  transition={{ duration: 0.35, ease: "easeOut" }}
                  onClick={() => navigate(`/ad/${ad._id}`)}
                  className="group relative bg-white border border-[var(--border)]
                  rounded-[var(--radius)] overflow-hidden shadow-sm
                  hover:shadow-[var(--shadow)] transition-all cursor-pointer"
                >
                  {/* IMAGE */}
                  <div className="relative h-52 overflow-hidden">
                    <motion.img
                      src={getCardImageOrFallback(ad)}
                      alt={ad.title}
                      loading="lazy"
                      decoding="async"
                      onError={(e) =>
                        handleImageFallback(e, getPrimaryImage(ad), "medium")
                      }
                      className="w-full h-full object-cover"
                      whileHover={{
                        scale: reduceMotion ? 1 : 1.08,
                      }}
                      transition={{ duration: 0.7 }}
                    />

                    <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#F9B233] px-2.5 py-1 text-[11px] font-bold text-[#1A1D64] shadow">
                      <Star size={12} /> Featured
                    </span>

                    {/* OVERLAY */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition" />
                  </div>

                  {/* CONTENT */}
                  <div className="p-5 flex flex-col justify-between h-48">
                    <div>
                      <h3 className="text-lg font-semibold text-[#0E3C57] line-clamp-1 mb-1">
                        {ad.title}
                      </h3>
                      <p className="text-gray-600 text-sm line-clamp-2 mb-3">
                        {ad.description}
                      </p>

                      <p className="price-tag text-[var(--brand)] mb-3 flex items-center justify-between gap-3">
                        <span className="truncate">
                          {formatPrice(ad.price)}
                        </span>
                        {["New", "Used"].includes(ad.condition) &&
                          !["Services", "Agriculture"].includes(ad.category) && (
                          <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-[var(--brand)]/10 text-[var(--brand)]">
                            {ad.condition}
                          </span>
                        )}
                        {/* {ad.negotiable && (
                          <span className="text-sm text-[#E94F37] ml-1">
                            (Negotiable)
                          </span>
                        )} */}
                      </p>
                    </div>

                    <div className="flex items-center justify-between text-xs text-gray-500">
                      <span className="flex items-center gap-1">
                        <MapPin size={14} /> {ad.city || "Unknown"}
                      </span>
                      <span className="flex min-w-0 items-center gap-1">
                        <Store size={14} className="shrink-0" /> <span className="truncate">{ad.ownerName || "Seller"}</span>
                      </span>
                    </div>
                  </div>
                </motion.div>
              </SwiperSlide>
            ))}
          </Swiper>
        )}

        {/* CTA */}
        {/* <div className="text-center mt-14">
          <motion.button
            whileHover={{ scale: reduceMotion ? 1 : 1.05 }}
            whileTap={{ scale: reduceMotion ? 1 : 0.97 }}
            onClick={() => navigate("/all-ads")}
            className="px-10 py-3 bg-[var(--brand)] text-white font-semibold
            rounded-full shadow-md hover:bg-[#E94F37] transition"
          >
            Explore All Listings
          </motion.button>
        </div> */}
      </div>
    </section>
  );
};

export default FeaturedListings;
