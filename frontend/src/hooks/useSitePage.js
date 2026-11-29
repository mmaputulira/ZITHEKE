import { useEffect, useState } from "react";
import api from "../api/axios";

const cache = new Map();

/** Loads a page that staff edit in Admin > Website Pages. */
const useSitePage = (slug) => {
  const [page, setPage] = useState(() => cache.get(slug) || null);
  const [loading, setLoading] = useState(!cache.has(slug));
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    api
      .get(`/site/pages/${slug}`)
      .then(({ data }) => {
        if (!mounted || !data?.page) return;
        cache.set(slug, data.page);
        setPage(data.page);
        setError("");
      })
      .catch(() => { if (mounted && !cache.has(slug)) setError("This page could not be loaded. Please refresh and try again."); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [slug]);

  return { page, loading, error };
};

export default useSitePage;
