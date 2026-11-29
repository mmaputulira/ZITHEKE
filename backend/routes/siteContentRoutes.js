import express from "express";
import { getSitemap } from "../Controllers/sitemapController.js";
import { getPublicFooter, getPublicPage } from "../Controllers/siteContentController.js";
import { listPublicDeals } from "../Controllers/promotionController.js";

const router = express.Router();
router.get("/footer", getPublicFooter);
router.get("/pages/:slug", getPublicPage);
router.get("/sitemap.xml", getSitemap);
router.get("/deals", listPublicDeals);
export default router;
