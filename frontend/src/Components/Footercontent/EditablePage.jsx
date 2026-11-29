import React from "react";
import { motion } from "framer-motion";
import RichText from "../Common/RichText.jsx";
import useSitePage from "../../hooks/useSitePage.js";
import usePageMeta from "../../hooks/usePageMeta.js";

export const PageHero = ({ title, intro }) => (
  <section className="relative overflow-hidden bg-gradient-to-br from-[#F8FAFC] via-white to-[#F2F4FF] py-14 sm:py-20">
    <div className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-[#2E3192]/10 blur-3xl" />
    <div className="absolute bottom-0 right-0 h-96 w-96 rounded-full bg-[#F9B233]/20 blur-3xl" />
    <div className="relative mx-auto max-w-5xl px-5 sm:px-6">
      <motion.h1 initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="mb-5 text-3xl font-bold text-[#2E3192] sm:text-4xl md:text-5xl">
        {title}
      </motion.h1>
      {intro ? (
        <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="max-w-3xl text-base text-gray-600 sm:text-lg">
          {intro}
        </motion.p>
      ) : null}
    </div>
  </section>
);

export const PageSkeleton = () => (
  <div className="mx-auto max-w-5xl space-y-4 px-5 py-16 sm:px-6" aria-busy="true">
    <div className="h-10 w-2/3 animate-pulse rounded-xl bg-[#2E3192]/10" />
    <div className="h-4 w-full animate-pulse rounded bg-gray-200" />
    <div className="h-4 w-5/6 animate-pulse rounded bg-gray-200" />
    <div className="h-4 w-4/6 animate-pulse rounded bg-gray-200" />
  </div>
);

/** About Us, Privacy Policy and Terms & Conditions. The wording comes from Admin > Website Pages. */
const EditablePage = ({ slug, metaDescription }) => {
  const { page, loading, error } = useSitePage(slug);
  usePageMeta({ title: page?.title, description: page?.intro || metaDescription });

  return (
    <div className="bg-[#F4F6FF] pt-24 font-[Poppins]">
      {loading && !page ? (
        <PageSkeleton />
      ) : error && !page ? (
        <p className="mx-auto max-w-3xl px-6 py-24 text-center text-gray-600">{error}</p>
      ) : (
        <>
          <PageHero title={page.title} intro={page.intro} />
          <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
            <article className="rounded-3xl bg-white p-6 shadow-md sm:p-10">
              <RichText source={page.body} />
            </article>
            {page.updatedAt ? (
              <p className="mt-4 text-center text-xs text-gray-400">Last updated {new Date(page.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</p>
            ) : null}
          </section>
        </>
      )}
    </div>
  );
};

export default EditablePage;
