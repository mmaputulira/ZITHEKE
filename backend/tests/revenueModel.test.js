/*
 * Acceptance tests for the revenue model spec, section 9.
 * Seller Subscription and Boost an Ad are separate services that activate,
 * expire and rank independently. Runs on an isolated in-memory database.
 */
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "zitheke-isolated-test-access-secret";
process.env.JWT_REFRESH_SECRET = "zitheke-isolated-test-refresh-secret";
process.env.MONGOMS_DOWNLOAD_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../test-runtime/mongodb");
process.env.FIREBASE_SERVICE_ACCOUNT_PATH = path.resolve("tests/no-service-credentials.json");

const DAY = 86_400_000;

/** Calls an Express handler and returns { status, body }. */
const callHandler = async (handler, req = {}) => {
  const out = { status: 200, body: null };
  const res = {
    status(code) { out.status = code; return this; },
    json(body) { out.body = body; return this; },
    set() { return this; },
  };
  await handler({ params: {}, query: {}, body: {}, ...req }, res);
  return out;
};

test("Revenue model: subscriptions and boosts are independent (spec section 9)", { timeout: 600000 }, async (t) => {
  const replica = await MongoMemoryReplSet.create({ binary: { version: "7.0.24" }, replSet: { count: 1, storageEngine: "wiredTiger" } });
  t.after(async () => { await mongoose.disconnect(); await replica.stop(); });
  process.env.MONGO_URI = replica.getUri("zitheke_revenue_model_tests");
  await mongoose.connect(process.env.MONGO_URI);

  const { default: User } = await import("../models/User.js");
  const { default: Ad } = await import("../models/Ad.js");
  const { default: Plan } = await import("../models/Plan.js");
  const { default: Subscription } = await import("../models/Subscription.js");
  const { default: Payment } = await import("../models/Payment.js");
  const { default: PaymentEvent } = await import("../models/PaymentEvent.js");
  const { default: Deal } = await import("../models/Deal.js");
  const { default: Order } = await import("../models/Order.js");
  const { default: Offer } = await import("../models/Offer.js");
  const { default: planService } = await import("../Services/payments/plan.service.js");
  const { default: subscriptionService } = await import("../Services/payments/subscription.service.js");
  const { default: paymentVerification } = await import("../Services/payments/paymentVerification.service.js");
  const { default: expiryService } = await import("../Services/payments/subscriptionExpiry.service.js");
  const { default: NepgGateway } = await import("../Services/payments/gateways/nepg.gateway.js");
  const { rankedAdsQuery, invalidateRankingCache } = await import("../Services/promotionRanking.service.js");
  const { getRevenueModelReport } = await import("../Services/payments/revenueModelReport.service.js").then((m) => m.default);
  const { getPublicSellerBadge } = await import("../Controllers/publicSellerController.js");
  const { listPublicDeals, listAdminDeals, createAdminDeal, updateAdminDeal, setAdminDealActive } = await import("../Controllers/promotionController.js");
  const { createPurchaseRequest } = await import("../Services/orders.service.js");
  const { getPromoAds } = await import("../Controllers/adController.js");
  await Promise.all([User, Ad, Plan, Subscription, Payment, PaymentEvent, Deal, Order, Offer].map((m) => m.init()));

  // The gateway answer is controlled by the test; nothing leaves the machine.
  let gatewayStatus = "paid";
  const originalVerify = NepgGateway.prototype.verifyPayment;
  NepgGateway.prototype.verifyPayment = async () => ({
    normalizedResponse: { status: gatewayStatus, gatewayTransactionId: `tx-${Date.now()}`, customerMessage: gatewayStatus === "paid" ? "" : "Declined by the bank" },
    rawRequestPayload: { test: true },
    rawResponsePayload: { test: true, status: gatewayStatus },
  });
  t.after(() => { NepgGateway.prototype.verifyPayment = originalVerify; });

  await planService.ensureDefaultBoostPackages();
  const boost = Object.fromEntries((await Plan.find({ kind: "boost" }).lean()).map((p) => [p.slug, p]));
  assert.deepEqual(Object.keys(boost).sort(), ["boost-max", "boost-plus", "boost-standard", "boost-starter"]);
  assert.ok(boost["boost-max"].priorityLevel > boost["boost-starter"].priorityLevel);
  const membershipPlan = await Plan.create({ name: "Essentials", slug: "essentials", price: 5000, currency: "MWK", durationDays: 14, priorityLevel: 2, kind: "subscription" });

  let seq = 0;
  const seller = (uid) => User.create({ uid, name: uid, email: `${uid}@test.example`, authProvider: "google", accountType: "merchant", merchantStatus: "active" });
  const advert = (owner, title) => Ad.create({
    ownerUid: owner.uid, title, description: "A well described test advert for ranking.", category: "Electronics",
    price: 25000, images: ["/uploads/a.jpg"], status: "Approved",
  });
  const pay = async (sub, status = "paid") => {
    gatewayStatus = status;
    const plan = await Plan.findById(sub.planId?._id || sub.planId).lean();
    const payment = await Payment.create({
      userId: sub.userId?._id || sub.userId, subscriptionId: sub._id, adId: sub.adId?._id || sub.adId || null,
      purchaseType: sub.scope, gateway: "nepg", paymentMethod: "CARD", amount: plan.price, currency: "MWK",
      merchantTransactionId: `test-${++seq}-${Date.now()}`, gatewayOrderId: `order-${seq}`,
    });
    await paymentVerification.verifyPaymentRecord({ paymentId: payment._id, source: "test" });
    return Payment.findById(payment._id).lean();
  };
  const subscribe = async (owner) => pay(await subscriptionService.createPendingSubscription({ userUid: owner.uid, planId: membershipPlan._id, scope: "seller_membership" }));
  const boostAd = async (owner, ad, slug, status = "paid") => {
    const sub = await subscriptionService.createPendingSubscription({ userUid: owner.uid, planId: boost[slug]._id, adId: ad._id, scope: "ad_boost" });
    return { sub, payment: await pay(sub, status) };
  };
  const badge = async (owner) => (await callHandler(getPublicSellerBadge, { params: { sellerId: owner.uid } })).body;
  const activeOf = (owner, scope) => Subscription.find({ userId: owner._id, scope, status: "active" }).lean();
  const expireNow = async (filter) => {
    await Subscription.updateMany({ ...filter, status: "active" }, { $set: { endDate: new Date(Date.now() - 1000) } });
    await expiryService.runExpirySync({ now: new Date(), source: "test" });
  };
  const ranked = async (placement, ids) => {
    invalidateRankingCache();
    const rows = await rankedAdsQuery(Ad, { match: { _id: { $in: ids } }, placement, limit: 50, project: { title: 1 } });
    return rows;
  };

  await t.test("the two services are sold from separate package lists", async () => {
    const owner = await seller("kinds-seller");
    const ad = await advert(owner, "Kinds test advert");
    await assert.rejects(subscriptionService.createPendingSubscription({ userUid: owner.uid, planId: boost["boost-starter"]._id, scope: "seller_membership" }), (e) => e.statusCode === 409);
    await assert.rejects(subscriptionService.createPendingSubscription({ userUid: owner.uid, planId: membershipPlan._id, adId: ad._id, scope: "ad_boost" }), (e) => e.statusCode === 409);
  });

  await t.test("subscribe only: Premium Seller badge, no advert boosted", async () => {
    const owner = await seller("subscribe-only");
    const ad = await advert(owner, "Subscribe only advert");
    const payment = await subscribe(owner);
    assert.equal(payment.status, "paid");
    assert.equal((await activeOf(owner, "seller_membership")).length, 1);
    assert.equal((await badge(owner)).premiumSeller, true);
    const fresh = await Ad.findById(ad._id).lean();
    assert.equal(fresh.featured, false);
    const [row] = await ranked("category", [ad._id]);
    assert.equal(row.promotion.isBoosted, false);
    assert.equal(row.promotion.premiumSeller, true);
  });

  await t.test("boost only: advert promoted, subscription stays inactive", async () => {
    const owner = await seller("boost-only");
    const ad = await advert(owner, "Boost only advert");
    await boostAd(owner, ad, "boost-starter");
    const fresh = await Ad.findById(ad._id).lean();
    assert.equal(fresh.featured, true);
    assert.equal(fresh.boostPriority, boost["boost-starter"].priorityLevel);
    assert.equal((await activeOf(owner, "seller_membership")).length, 0);
    assert.equal((await badge(owner)).premiumSeller, false);
    const [row] = await ranked("category", [ad._id]);
    assert.equal(row.promotion.isBoosted, true);
    assert.equal(row.promotion.premiumSeller, false);
  });

  await t.test("both, then subscription expires: the boost remains", async () => {
    const owner = await seller("both-sub-expires");
    const ad = await advert(owner, "Both services advert one");
    await subscribe(owner);
    await boostAd(owner, ad, "boost-standard");
    assert.equal((await activeOf(owner, "seller_membership")).length, 1);
    assert.equal((await activeOf(owner, "ad_boost")).length, 1);
    await expireNow({ userId: owner._id, scope: "seller_membership" });
    assert.equal((await activeOf(owner, "seller_membership")).length, 0);
    assert.equal((await activeOf(owner, "ad_boost")).length, 1);
    assert.equal((await Ad.findById(ad._id).lean()).featured, true);
    assert.equal((await badge(owner)).premiumSeller, false);
  });

  await t.test("both, then boost expires: the subscription remains", async () => {
    const owner = await seller("both-boost-expires");
    const ad = await advert(owner, "Both services advert two");
    await subscribe(owner);
    await boostAd(owner, ad, "boost-standard");
    await expireNow({ userId: owner._id, scope: "ad_boost" });
    const fresh = await Ad.findById(ad._id).lean();
    assert.equal(fresh.featured, false);
    assert.equal(fresh.boostPriority, 0);
    assert.equal((await activeOf(owner, "seller_membership")).length, 1);
    assert.equal((await badge(owner)).premiumSeller, true);
    const [row] = await ranked("category", [ad._id]);
    assert.equal(row.promotion.isBoosted, false);
  });

  await t.test("higher boost package: higher priority, unused days carried over", async () => {
    const owner = await seller("upgrader");
    const ad = await advert(owner, "Upgrade advert");
    const other = await seller("starter-only");
    const otherAd = await advert(other, "Starter advert");
    await boostAd(other, otherAd, "boost-starter");

    const { sub: first } = await boostAd(owner, ad, "boost-standard");
    // Same or lower package while a boost runs is refused.
    await assert.rejects(subscriptionService.createPendingSubscription({ userUid: owner.uid, planId: boost["boost-starter"]._id, adId: ad._id, scope: "ad_boost" }), (e) => e.statusCode === 409);
    await assert.rejects(subscriptionService.createPendingSubscription({ userUid: owner.uid, planId: boost["boost-standard"]._id, adId: ad._id, scope: "ad_boost" }), (e) => e.statusCode === 409);

    const firstEnd = (await Subscription.findById(first._id).lean()).endDate;
    const { sub: upgrade } = await boostAd(owner, ad, "boost-max");
    const old = await Subscription.findById(first._id).lean();
    const now = await Subscription.findById(upgrade._id).lean();
    assert.equal(old.status, "cancelled");
    assert.equal(old.endedReason, "upgraded");
    assert.equal(String(old.replacedBy), String(upgrade._id));
    assert.equal(now.status, "active");
    const carried = now.endDate.getTime() - Date.now() - boost["boost-max"].durationDays * DAY;
    assert.ok(carried > firstEnd.getTime() - Date.now() - 60_000, "unused days of the old boost are kept");
    const fresh = await Ad.findById(ad._id).lean();
    assert.equal(fresh.boostPriority, boost["boost-max"].priorityLevel);
    assert.equal(String(fresh.boostSubscriptionId), String(upgrade._id));

    const order = (await ranked("category", [ad._id, otherAd._id])).map((r) => String(r._id));
    assert.deepEqual(order, [String(ad._id), String(otherAd._id)]);
    // Boost Starter does not include the homepage, so it gets no boost lift there.
    const home = await ranked("homepage", [ad._id, otherAd._id]);
    const starterHome = home.find((r) => String(r._id) === String(otherAd._id));
    const starterCategory = (await ranked("category", [otherAd._id]))[0];
    assert.ok(starterHome.promoScore < starterCategory.promoScore);
  });

  await t.test("payment fails: nothing activates", async () => {
    const owner = await seller("failed-payer");
    const ad = await advert(owner, "Failed payment advert");
    const { sub, payment } = await boostAd(owner, ad, "boost-plus", "failed");
    assert.equal(payment.status, "failed");
    assert.equal((await Subscription.findById(sub._id).lean()).status, "pending");
    assert.equal((await Ad.findById(ad._id).lean()).featured, false);

    const membership = await subscriptionService.createPendingSubscription({ userUid: owner.uid, planId: membershipPlan._id, scope: "seller_membership" });
    await pay(membership, "failed");
    assert.equal((await activeOf(owner, "seller_membership")).length, 0);
    assert.equal((await badge(owner)).premiumSeller, false);
  });

  await t.test("duplicate payment notification: no duplicate activation", async () => {
    const owner = await seller("duplicate-notice");
    const ad = await advert(owner, "Duplicate notice advert");
    const { sub, payment } = await boostAd(owner, ad, "boost-plus");
    const before = await Subscription.findById(sub._id).lean();
    gatewayStatus = "paid";
    const again = await paymentVerification.verifyPaymentRecord({ paymentId: payment._id, source: "test-duplicate" });
    assert.equal(again.reused, true);
    await subscriptionService.activateSubscriptionForVerifiedPayment({ subscriptionId: sub._id, paymentId: payment._id });
    const after = await Subscription.findById(sub._id).lean();
    assert.equal(after.endDate.getTime(), before.endDate.getTime());
    assert.equal((await activeOf(owner, "ad_boost")).length, 1);
  });

  await t.test("revenue is reported per service", async () => {
    const report = await getRevenueModelReport({ days: 2 });
    const paid = await Payment.find({ status: "paid" }).lean();
    const sum = (type) => paid.filter((p) => p.purchaseType === type).reduce((s, p) => s + Number(p.paidAmount ?? p.amount), 0);
    assert.equal(report.totals.subscription.revenue, sum("seller_membership"));
    assert.equal(report.totals.boost.revenue, sum("ad_boost"));
    assert.ok(report.services.boost.upgraded >= 1);
  });

  await t.test("weekly deals: linked to the advert, priced, expire and admin changes show", async () => {
    const owner = await seller("deal-seller");
    const ad = await advert(owner, "Wireless Headphones");
    await Ad.updateOne({ _id: ad._id }, { $set: { price: 50000, images: ["https://api.zitheke.com/uploads/images/headphones.jpg"] } });
    const period = { startsAt: new Date(Date.now() - DAY), endsAt: new Date(Date.now() + 6 * DAY) };

    // The deal price must be lower than the advert price.
    const tooHigh = await callHandler(createAdminDeal, { body: { adId: String(ad._id), dealPrice: 50000, ...period } });
    assert.equal(tooHigh.status, 400);

    const live = await callHandler(createAdminDeal, { body: { adId: String(ad._id), dealPrice: 35000, ...period } });
    assert.equal(live.status, 201);
    // A second deal on the same advert in the same period is refused.
    const overlap = await callHandler(createAdminDeal, { body: { adId: String(ad._id), dealPrice: 30000, ...period } });
    assert.equal(overlap.status, 409);
    await Deal.create({ title: "Last week's deal", adId: ad._id, dealPrice: 40000, startsAt: new Date(Date.now() - 20 * DAY), endsAt: new Date(Date.now() - 12 * DAY) });

    let deals = (await callHandler(listPublicDeals)).body.deals;
    assert.equal(deals.length, 1);
    assert.equal(deals[0].title, "Wireless Headphones", "the advert title is used");
    assert.equal(deals[0].originalPrice, 50000);
    assert.equal(deals[0].dealPrice, 35000);
    assert.equal(deals[0].discountPercent, 30);
    assert.equal(deals[0].savings, 15000);
    assert.equal(deals[0].link, `/ad/${ad._id}`);

    // The picture is the advert's own, by reference: a new advert picture shows at once.
    await Ad.updateOne({ _id: ad._id }, { $set: { images: ["https://api.zitheke.com/uploads/images/headphones-new.jpg"] } });
    deals = (await callHandler(listPublicDeals)).body.deals;
    assert.equal(deals[0].image, "https://api.zitheke.com/uploads/images/headphones-new.jpg");
    assert.equal((await Deal.findById(live.body.deal._id).lean()).image, "");

    // The deal price is what the buyer is charged, not just a label.
    const buyer = await User.create({ uid: "deal-buyer", name: "Deal Buyer", email: "deal-buyer@test.example", authProvider: "google", accountType: "buyer" });
    const { order } = await createPurchaseRequest({ buyer, adId: ad._id });
    assert.equal(order.amount, 35000);
    assert.equal(order.source, "weekly_deal");
    assert.equal(order.listPrice, 50000);
    assert.equal(String(order.dealId), String(live.body.deal._id));

    // Admin can follow the orders a deal brought in.
    const admin = (await callHandler(listAdminDeals)).body.deals.find((d) => String(d._id) === String(live.body.deal._id));
    assert.equal(admin.stats.orders, 1);
    assert.equal(admin.stats.open, 1);
    assert.equal(admin.warning, "");

    const id = String(live.body.deal._id);
    const changed = await callHandler(updateAdminDeal, { params: { id }, body: { title: "Headphones at 30% off", adId: String(ad._id), dealPrice: 35000, ...period } });
    assert.equal(changed.status, 200);
    assert.deepEqual((await callHandler(listPublicDeals)).body.deals.map((d) => d.title), ["Headphones at 30% off"]);

    const hidden = await callHandler(setAdminDealActive, { params: { id }, body: { isActive: false } });
    assert.equal(hidden.status, 200);
    assert.equal((await callHandler(listPublicDeals)).body.deals.length, 0);
    await callHandler(setAdminDealActive, { params: { id }, body: { isActive: true } });

    await callHandler(updateAdminDeal, { params: { id }, body: { adId: String(ad._id), dealPrice: 35000, startsAt: new Date(Date.now() - 3 * DAY), endsAt: new Date(Date.now() - 1000) } });
    assert.equal((await callHandler(listPublicDeals)).body.deals.length, 0);
    // Once the deal has ended, new orders use the normal price again.
    const other = await User.create({ uid: "late-buyer", name: "Late Buyer", email: "late-buyer@test.example", authProvider: "google", accountType: "buyer" });
    const { order: late } = await createPurchaseRequest({ buyer: other, adId: ad._id });
    assert.equal(late.amount, 50000);
    assert.equal(late.source, "listing_price");
  });

  await t.test("featured listings: every active paid boost appears, expired ones do not", async () => {
    const owner = await seller("featured-seller");
    const starterAd = await advert(owner, "Starter boosted advert");
    const jobsAd = await Ad.create({ ownerUid: owner.uid, title: "Boosted jobs advert", description: "A boosted advert in the jobs category.", category: "Jobs", price: 0, images: ["/uploads/a.jpg"], status: "Approved" });
    await boostAd(owner, starterAd, "boost-starter");
    await boostAd(owner, jobsAd, "boost-standard");
    invalidateRankingCache();
    const featured = (await callHandler(getPromoAds, { query: { placement: "any", limit: 24 } })).body.ads.map((a) => String(a._id));
    assert.ok(featured.includes(String(starterAd._id)), "a Boost Starter advert is featured");
    assert.ok(featured.includes(String(jobsAd._id)), "boosted adverts in any category are featured");

    await expireNow({ adId: starterAd._id, scope: "ad_boost" });
    const after = (await callHandler(getPromoAds, { query: { placement: "any", limit: 24 } })).body.ads.map((a) => String(a._id));
    assert.ok(!after.includes(String(starterAd._id)), "an expired boost leaves Featured Listings");
    assert.equal((await Ad.findById(starterAd._id).lean()).status, "Approved", "the advert stays in ordinary listings");
  });
});
