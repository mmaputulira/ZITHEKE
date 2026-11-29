import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  Mail,
  Phone,
  MapPin,
  MessageSquare,
} from "lucide-react";
import axios from "axios";
import { trackEvent } from "../../utils/analytics.js";
import RichText from "../Common/RichText.jsx";
import useSitePage from "../../hooks/useSitePage.js";
import usePageMeta from "../../hooks/usePageMeta.js";
import { PageHero, PageSkeleton } from "./EditablePage.jsx";

// The Contact page text is a list of "### Heading" sections; each one becomes a card.
const splitIntoCards = (body) => {
  const parts = String(body || "").split(/^###\s+/m);
  if (parts[0].trim()) return [];
  return parts.slice(1).map((part) => {
    const [heading, ...rest] = part.split("\n");
    return { heading: heading.trim(), text: rest.join("\n").trim() };
  }).filter((card) => card.heading);
};

const iconFor = (heading) => {
  const h = heading.toLowerCase();
  if (h.includes("mail")) return Mail;
  if (h.includes("phone") || h.includes("call") || h.includes("whatsapp")) return Phone;
  if (h.includes("address") || h.includes("office") || h.includes("location") || h.includes("visit")) return MapPin;
  return MessageSquare;
};

const Contact = () => {
  const { page, loading: pageLoading } = useSitePage("contact");
  usePageMeta({ title: page?.title || "Contact Support", description: page?.intro || "Contact the Zitheke.com support team." });
  const contactCards = splitIntoCards(page?.body);
  const [form, setForm] = useState({
    name: "",
    email: "",
    subject: "",
    message: "",
  });
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState({ type: "", message: "" });

  const BASE_URL = "/api";

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus({ type: "", message: "" });
    setLoading(true);

    try {
      const res = await axios.post(`${BASE_URL}/contact/submit`, form);
      setStatus({
        type: "success",
        message: res.data?.message || "Message submitted successfully",
      });
      trackEvent("generate_lead", { lead_method: "contact_form" });
      setForm({ name: "", email: "", subject: "", message: "" });
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        "Failed to submit. Please try again.";
      setStatus({ type: "error", message: msg });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="font-[Poppins] bg-[#F4F6FF] pt-24">
      {pageLoading && !page ? (
        <PageSkeleton />
      ) : (
        <PageHero title={page?.title || "Contact Support"} intro={page?.intro || ""} />
      )}

      {/* ================= CONTACT INFO (edited in Admin > Website Pages) ================= */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        {contactCards.length ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8 mb-12 sm:mb-16">
            {contactCards.map((card, index) => {
              const Icon = iconFor(card.heading);
              return (
                <motion.div
                  key={`${card.heading}-${index}`}
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4 + index * 0.1 }}
                  className="bg-white rounded-2xl shadow-md p-6 sm:p-8 text-center"
                >
                  <div className="w-14 h-14 mx-auto flex items-center justify-center rounded-full bg-[#2E3192]/10 text-[#2E3192] mb-4">
                    <Icon size={26} />
                  </div>
                  <h3 className="font-semibold text-lg mb-2">{card.heading}</h3>
                  <RichText source={card.text} className="!space-y-1 !text-sm !leading-6 text-gray-600" />
                </motion.div>
              );
            })}
          </div>
        ) : page?.body ? (
          <article className="mb-12 rounded-3xl bg-white p-6 shadow-md sm:p-10">
            <RichText source={page.body} />
          </article>
        ) : null}

        {/* ================= CONTACT FORM ================= */}
        <div className="max-w-4xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="bg-white rounded-2xl shadow-md p-10"
          >
            <div className="flex items-center gap-3 mb-6">
              <MessageSquare className="text-[#2E3192]" />
              <h2 className="text-2xl font-semibold text-[#2E3192]">
                Send Us a Message
              </h2>
            </div>

            <form className="space-y-6" onSubmit={handleSubmit}>
              <div className="grid md:grid-cols-2 gap-6">
                <input
                  type="text"
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  placeholder="Your Name"
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-[#2E3192]/40"
                />
                <input
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="Your Email"
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-[#2E3192]/40"
                />
              </div>

              <input
                type="text"
                name="subject"
                value={form.subject}
                onChange={handleChange}
                placeholder="Subject"
                className="w-full border border-gray-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-[#2E3192]/40"
              />

              <textarea
                rows="5"
                name="message"
                value={form.message}
                onChange={handleChange}
                placeholder="Your Message"
                className="w-full border border-gray-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-[#2E3192]/40"
              ></textarea>

              {status.message && (
                <p
                  className={`text-sm ${
                    status.type === "success"
                      ? "text-green-600"
                      : "text-red-600"
                  }`}
                >
                  {status.message}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="bg-[#2E3192] text-white px-8 py-3 rounded-lg font-medium hover:opacity-90 transition disabled:opacity-60"
              >
                {loading ? "Submitting..." : "Submit Message"}
              </button>
            </form>
          </motion.div>
        </div>
      </section>
    </div>
  );
};

export default Contact;
