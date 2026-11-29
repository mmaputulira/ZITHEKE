import Ad from "../models/Ad.js";
import Category from "../models/Category.js";

// Search engines read this list to find every public Zitheke page.
// robots.txt points to it, so new adverts are found without a developer.
const SITE_URL = String(process.env.APP_BASE_URL || process.env.FRONTEND_BASE_URL || "https://zitheke.com").replace(/\/+$/, "");
const MAX_ADS = 45000;
const CACHE_MS = 30 * 60 * 1000;

const STATIC_PAGES = [
  { path: "/", priority: "1.0", changefreq: "daily" },
  { path: "/all-ads", priority: "0.9", changefreq: "hourly" },
  { path: "/boosted-ads", priority: "0.8", changefreq: "daily" },
  { path: "/browse-listings", priority: "0.8", changefreq: "daily" },
  { path: "/sellers", priority: "0.6", changefreq: "daily" },
  { path: "/pricing", priority: "0.5", changefreq: "monthly" },
  { path: "/safety-tips", priority: "0.5", changefreq: "monthly" },
  { path: "/about", priority: "0.6", changefreq: "monthly" },
  { path: "/contact", priority: "0.6", changefreq: "monthly" },
  { path: "/privacy-policy", priority: "0.4", changefreq: "yearly" },
  { path: "/terms", priority: "0.4", changefreq: "yearly" },
];

const xmlEscape = (value) =>
  String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

const urlEntry = ({ loc, lastmod, changefreq, priority }) =>
  [
    "  <url>",
    `    <loc>${xmlEscape(loc)}</loc>`,
    lastmod ? `    <lastmod>${new Date(lastmod).toISOString().slice(0, 10)}</lastmod>` : "",
    changefreq ? `    <changefreq>${changefreq}</changefreq>` : "",
    priority ? `    <priority>${priority}</priority>` : "",
    "  </url>",
  ].filter(Boolean).join("\n");

export const buildSitemapXml = async () => {
  const [categories, ads] = await Promise.all([
    Category.find({ isActive: true }).select("name updatedAt").lean(),
    Ad.find({ status: "Approved", deletedAt: null }).select("_id updatedAt").sort({ updatedAt: -1 }).limit(MAX_ADS).lean(),
  ]);
  const entries = [
    ...STATIC_PAGES.map((page) => ({ loc: `${SITE_URL}${page.path}`, changefreq: page.changefreq, priority: page.priority })),
    ...categories.map((category) => ({ loc: `${SITE_URL}/category/${encodeURIComponent(category.name)}`, lastmod: category.updatedAt, changefreq: "daily", priority: "0.7" })),
    ...ads.map((ad) => ({ loc: `${SITE_URL}/ad/${ad._id}`, lastmod: ad.updatedAt, changefreq: "weekly", priority: "0.6" })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.map(urlEntry).join("\n")}\n</urlset>\n`;
};

let cached = { xml: "", at: 0 };

export const getSitemap = async (req, res) => {
  try {
    if (!cached.xml || Date.now() - cached.at > CACHE_MS) {
      cached = { xml: await buildSitemapXml(), at: Date.now() };
    }
    res.set("Content-Type", "application/xml; charset=utf-8");
    res.set("Cache-Control", "public, max-age=1800");
    return res.send(cached.xml);
  } catch (error) {
    console.error("getSitemap", error);
    return res.status(500).type("text/plain").send("Sitemap unavailable");
  }
};
