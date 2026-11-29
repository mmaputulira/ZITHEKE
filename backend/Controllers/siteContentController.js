import SiteContent from "../models/SiteContent.js";
import { FOOTER_DEFAULTS } from "../constants/footerDefaults.js";
import { PAGE_DEFAULTS, PAGE_SLUGS } from "../constants/pageDefaults.js";

const MAX_LINKS = 12;
const text = (value, max) => String(value ?? "").trim().slice(0, max);

// Links may point inside Zitheke ("/about") or to a full web address.
const cleanUrl = (value) => {
  const url = text(value, 300);
  if (!url) return "";
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  if (/^https?:\/\/[^\s]+$/i.test(url)) return url;
  if (/^(mailto|tel):[^\s]+$/i.test(url)) return url;
  return null;
};

const cleanLinks = (rows, field) => {
  if (!Array.isArray(rows)) return { error: `${field} must be a list of links.` };
  if (rows.length > MAX_LINKS) return { error: `${field} can have at most ${MAX_LINKS} links.` };
  const links = [];
  for (const [index, row] of rows.entries()) {
    const label = text(row?.label, 60);
    const url = cleanUrl(row?.url);
    if (!label && !row?.url) continue;
    if (!label) return { error: `${field}: link ${index + 1} needs a name.` };
    if (!url) return { error: `${field}: "${label}" needs a web address starting with / or https://.` };
    links.push({ label, url });
  }
  return { links };
};

export const normalizeFooter = (input = {}) => {
  const quick = cleanLinks(input.quickLinks ?? FOOTER_DEFAULTS.quickLinks, "Quick links");
  if (quick.error) return { error: quick.error };
  const popular = cleanLinks(input.popularCategories ?? FOOTER_DEFAULTS.popularCategories, "Popular categories");
  if (popular.error) return { error: popular.error };

  const social = {};
  for (const network of ["facebook", "twitter", "instagram"]) {
    const raw = input.social?.[network];
    if (!raw) { social[network] = ""; continue; }
    const url = cleanUrl(raw);
    if (!url || !/^https?:\/\//i.test(url)) return { error: `The ${network} link must be a full web address starting with https://.` };
    social[network] = url;
  }

  const email = text(input.contact?.email, 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid contact email address." };

  return {
    footer: {
      about: text(input.about ?? FOOTER_DEFAULTS.about, 400),
      social,
      quickLinks: quick.links,
      popularCategories: popular.links,
      contact: {
        address: text(input.contact?.address, 160),
        email,
        phone: text(input.contact?.phone, 40),
      },
    },
  };
};

const readFooter = async () => {
  const row = await SiteContent.findOne({ key: "footer" }).lean();
  return { footer: { ...FOOTER_DEFAULTS, ...(row?.data || {}) }, updatedAt: row?.updatedAt || null, updatedBy: row?.updatedBy || "" };
};

export const getPublicFooter = async (req, res) => {
  try {
    const { footer } = await readFooter();
    res.set("Cache-Control", "public, max-age=60");
    return res.json({ success: true, footer });
  } catch (error) {
    console.error("getPublicFooter", error);
    return res.json({ success: true, footer: FOOTER_DEFAULTS });
  }
};

export const getAdminFooter = async (req, res) => {
  try {
    return res.json({ success: true, ...(await readFooter()), defaults: FOOTER_DEFAULTS });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to load the footer." });
  }
};

export const updateAdminFooter = async (req, res) => {
  try {
    const { footer, error } = normalizeFooter(req.body?.footer || req.body || {});
    if (error) return res.status(400).json({ success: false, message: error });
    const row = await SiteContent.findOneAndUpdate(
      { key: "footer" },
      { $set: { data: footer, updatedBy: req.admin?.email || "" } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();
    return res.json({ success: true, footer: row.data, updatedAt: row.updatedAt, updatedBy: row.updatedBy, message: "Footer saved. The website shows the changes within a minute." });
  } catch (error) {
    console.error("updateAdminFooter", error);
    return res.status(500).json({ success: false, message: "Unable to save the footer." });
  }
};

// ---------------------------------------------------------------------------
// Website pages (About Us, Privacy Policy, Terms & Conditions, Contact Support)
// ---------------------------------------------------------------------------

const PAGE_LIMITS = { title: 120, intro: 600, body: 60000 };
// Keep line breaks and tabs, drop other control characters.
const cleanBlock = (value, max) =>
  String(value ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, max);

export const normalizePage = (input = {}) => {
  const title = cleanBlock(input.title, PAGE_LIMITS.title).replace(/\n+/g, " ");
  const intro = cleanBlock(input.intro, PAGE_LIMITS.intro);
  const body = cleanBlock(input.body, PAGE_LIMITS.body);
  if (!title) return { error: "The page needs a title." };
  if (!body) return { error: "The page text cannot be empty." };
  if (String(input.body ?? "").length > PAGE_LIMITS.body) return { error: "The page text is too long (60,000 characters at most)." };
  return { page: { title, intro, body } };
};

const pageKey = (slug) => `page:${slug}`;

const readPage = async (slug) => {
  const defaults = PAGE_DEFAULTS[slug];
  const row = await SiteContent.findOne({ key: pageKey(slug) }).lean();
  const saved = row?.data || {};
  return {
    slug,
    label: defaults.label,
    path: defaults.path,
    title: saved.title || defaults.title,
    intro: saved.intro ?? defaults.intro,
    body: saved.body || defaults.body,
    edited: Boolean(row),
    updatedAt: row?.updatedAt || null,
    updatedBy: row?.updatedBy || "",
  };
};

const knownSlug = (slug) => PAGE_SLUGS.includes(String(slug || ""));

export const getPublicPage = async (req, res) => {
  const { slug } = req.params;
  if (!knownSlug(slug)) return res.status(404).json({ success: false, message: "Page not found." });
  try {
    const { title, intro, body, updatedAt } = await readPage(slug);
    res.set("Cache-Control", "public, max-age=60");
    return res.json({ success: true, page: { slug, title, intro, body, updatedAt } });
  } catch (error) {
    console.error("getPublicPage", error);
    const { title, intro, body } = PAGE_DEFAULTS[slug];
    return res.json({ success: true, page: { slug, title, intro, body, updatedAt: null } });
  }
};

export const listAdminPages = async (req, res) => {
  try {
    const pages = await Promise.all(PAGE_SLUGS.map(readPage));
    return res.json({ success: true, pages });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to load the website pages." });
  }
};

export const updateAdminPage = async (req, res) => {
  const { slug } = req.params;
  if (!knownSlug(slug)) return res.status(404).json({ success: false, message: "Page not found." });
  try {
    if (req.body?.restoreOriginal === true) {
      await SiteContent.deleteOne({ key: pageKey(slug) });
      return res.json({ success: true, page: await readPage(slug), message: "The original wording is back on the website." });
    }
    const { page, error } = normalizePage(req.body?.page || req.body || {});
    if (error) return res.status(400).json({ success: false, message: error });
    await SiteContent.findOneAndUpdate(
      { key: pageKey(slug) },
      { $set: { data: page, updatedBy: req.admin?.email || "" } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return res.json({ success: true, page: await readPage(slug), message: "Page published. The website shows the changes within a minute." });
  } catch (error) {
    console.error("updateAdminPage", error);
    return res.status(500).json({ success: false, message: "Unable to save the page." });
  }
};
