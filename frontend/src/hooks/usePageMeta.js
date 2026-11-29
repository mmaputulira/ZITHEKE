import { useEffect } from "react";

const SITE = "Zitheke";
export const DEFAULT_DESCRIPTION = "Zitheke is your trusted local marketplace in Malawi to buy, sell and connect with confidence.";

const setMeta = (attr, key, content) => {
  let tag = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
};

const setCanonical = (href) => {
  let link = document.head.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement("link");
    link.setAttribute("rel", "canonical");
    document.head.appendChild(link);
  }
  link.setAttribute("href", href);
};

const clip = (text, max) => {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
};

/** Writes the browser title, description, canonical address and social tags for a page. */
export const applyPageMeta = ({ title, description, image, noindex = false, path } = {}) => {
  if (typeof document === "undefined") return;
  const fullTitle = title ? `${clip(title, 60)} | ${SITE}` : `${SITE} | Buy. Sell. Connect.`;
  const desc = clip(description || DEFAULT_DESCRIPTION, 160);
  const url = `${window.location.origin}${path || window.location.pathname}`;
  document.title = fullTitle;
  setMeta("name", "description", desc);
  setMeta("name", "robots", noindex ? "noindex, nofollow" : "index, follow");
  setCanonical(url);
  setMeta("property", "og:title", fullTitle);
  setMeta("property", "og:description", desc);
  setMeta("property", "og:url", url);
  setMeta("name", "twitter:title", fullTitle);
  setMeta("name", "twitter:description", desc);
  const img = image || `${window.location.origin}/icons/icon-512.png`;
  setMeta("property", "og:image", img);
  setMeta("name", "twitter:image", img);
};

/** Use in a page to set its own title and description once its data has loaded. */
const usePageMeta = ({ title, description, image, noindex = false } = {}) => {
  useEffect(() => {
    if (!title) return;
    applyPageMeta({ title, description, image, noindex });
  }, [title, description, image, noindex]);
};

export default usePageMeta;
