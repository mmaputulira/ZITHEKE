import express from "express";
import { getSitemap } from "../Controllers/sitemapController.js";
import { getPublicFooter, getPublicPage } from "../Controllers/siteContentController.js";

const router = express.Router();
router.get("/footer", getPublicFooter);
router.get("/pages/:slug", getPublicPage);
router.get("/sitemap.xml", getSitemap);
export default router;
