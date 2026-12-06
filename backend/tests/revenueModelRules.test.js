/*
 * Database-free checks for the revenue model rules: ranking weight limits,
 * deal validation, plan kinds, report periods and admin permissions.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeRankingSettings } from "../Services/promotionRanking.service.js";
import { RANKING_DEFAULTS } from "../constants/rankingDefaults.js";
import { normalizeDeal } from "../Controllers/promotionController.js";
import { dealPricing } from "../Services/weeklyDeals.service.js";
import { planKindOf, DEFAULT_BOOST_PACKAGES } from "../constants/planKinds.js";
import { parseReportRange } from "../Services/payments/revenueModelReport.service.js";
import { permissionForRequest } from "../utils/adminAccess.js";

const DAY = 86_400_000;

test("ranking settings: defaults, clamping and rejection", () => {
  assert.deepEqual(normalizeRankingSettings({}).settings, { weights: { ...RANKING_DEFAULTS.weights }, recencyDays: RANKING_DEFAULTS.recencyDays });
  const { settings } = normalizeRankingSettings({ weights: { boostActive: "250.456", unknown: 5 }, recencyDays: 14.4 });
  assert.equal(settings.weights.boostActive, 250.46);
  assert.equal("unknown" in settings.weights, false);
  assert.equal(settings.recencyDays, 14);
  assert.match(normalizeRankingSettings({ weights: { relevance: -1 } }).error, /between 0 and/);
  assert.match(normalizeRankingSettings({ weights: { quality: "abc" } }).error, /must be a number/);
  assert.match(normalizeRankingSettings({ recencyDays: 0 }).error, /Freshness/);
});

test("default weights keep a running boost above a subscription-only seller", () => {
  const w = RANKING_DEFAULTS.weights;
  const lowestBoost = w.boostActive + w.boostPackage * 1;
  const highestSubscription = w.subscriptionActive + w.subscriptionTier * 5;
  assert.ok(lowestBoost > highestSubscription + w.quality + w.recency);
});

test("weekly deal validation: linked to an advert, with a deal price", () => {
  const now = Date.now();
  const adId = "64b000000000000000000001";
  const ok = normalizeDeal({ adId, dealPrice: "35000", startsAt: new Date(now), endsAt: new Date(now + 7 * DAY) });
  assert.ok(ok.deal);
  assert.equal(ok.deal.isActive, true);
  assert.equal(ok.deal.dealPrice, 35000);
  assert.equal(ok.deal.image, "", "no picture is copied: the advert's own picture is used");
  assert.equal(ok.deal.title, "", "title is optional: the advert title is used");
  assert.match(normalizeDeal({ dealPrice: 100, startsAt: new Date(now), endsAt: new Date(now + DAY) }).error, /advert/);
  assert.match(normalizeDeal({ adId: "nope", dealPrice: 100, startsAt: new Date(now), endsAt: new Date(now + DAY) }).error, /valid advert/);
  assert.match(normalizeDeal({ adId, startsAt: new Date(now), endsAt: new Date(now + DAY) }).error, /deal price/);
  assert.match(normalizeDeal({ adId, dealPrice: 0, startsAt: new Date(now), endsAt: new Date(now + DAY) }).error, /deal price/);
  assert.match(normalizeDeal({ adId, dealPrice: 100, startsAt: new Date(now), endsAt: new Date(now - DAY) }).error, /end after/);
  assert.match(normalizeDeal({ adId, dealPrice: 100, startsAt: new Date(now), endsAt: new Date(now + 70 * DAY) }).error, /62 days/);
});

test("weekly deal pricing: slashed price, % off and savings", () => {
  const p = dealPricing({ _id: "d1", dealPrice: 35000, endsAt: new Date() }, { price: 50000 });
  assert.equal(p.originalPrice, 50000);
  assert.equal(p.dealPrice, 35000);
  assert.equal(p.savings, 15000);
  assert.equal(p.discountPercent, 30);
  // Rounded down, never overstating the discount.
  assert.equal(dealPricing({ dealPrice: 6700 }, { price: 10000 }).discountPercent, 33);
  // No deal when it does not lower the price (e.g. the seller cut the advert price).
  assert.equal(dealPricing({ dealPrice: 50000 }, { price: 50000 }), null);
  assert.equal(dealPricing({ dealPrice: 60000 }, { price: 50000 }), null);
  assert.equal(dealPricing({ dealPrice: 100 }, { price: null }), null);
});

test("plan kinds: subscriptions by default, four boost packages with rising priority", () => {
  assert.equal(planKindOf({}), "subscription");
  assert.equal(planKindOf({ kind: "boost" }), "boost");
  const levels = DEFAULT_BOOST_PACKAGES.map((p) => p.priorityLevel);
  assert.deepEqual(levels, [...levels].sort((a, b) => a - b));
  assert.equal(new Set(DEFAULT_BOOST_PACKAGES.map((p) => p.slug)).size, DEFAULT_BOOST_PACKAGES.length);
  for (const p of DEFAULT_BOOST_PACKAGES) assert.ok(p.placements.length > 0);
});

test("report period parsing", () => {
  const { start, end } = parseReportRange({ from: "2026-11-01", to: "2026-11-30" });
  assert.equal(start.toISOString(), "2026-11-01T00:00:00.000Z");
  assert.equal(end.toISOString(), "2026-11-30T23:59:59.999Z");
  assert.throws(() => parseReportRange({ from: "2026-12-01", to: "2026-11-01" }), /before the end/);
  assert.throws(() => parseReportRange({ from: "nonsense" }), /Invalid/);
  assert.throws(() => parseReportRange({ from: "2020-01-01", to: "2026-01-01" }), /three years/);
  const last7 = parseReportRange({ days: 7 });
  assert.ok(Math.abs(last7.end - last7.start - 7 * DAY) < 1000);
});

test("admin permissions for the new pages", () => {
  const p = (method, url) => permissionForRequest({ method, originalUrl: `/api/admin${url}` });
  assert.equal(p("GET", "/site/deals"), "site.read");
  assert.equal(p("POST", "/site/deals"), "site.write");
  assert.equal(p("PUT", "/site/deals/abc123"), "site.write");
  assert.equal(p("DELETE", "/site/deals/abc123"), "site.write");
  assert.equal(p("PATCH", "/site/deals/abc123/active"), "site.write");
  assert.equal(p("GET", "/promotion/ranking"), "plans.read");
  assert.equal(p("GET", "/promotion/ranking/preview"), "plans.read");
  assert.equal(p("PUT", "/promotion/ranking"), "plans.write");
  assert.equal(p("GET", "/promotion/revenue-report"), "finance.read");
  assert.equal(p("POST", "/promotion/revenue-report"), null);
});
