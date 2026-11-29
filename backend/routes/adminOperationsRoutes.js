import { reviewMerchant } from "../Controllers/accountController.js";
import { listAdminOrders } from "../Controllers/orderController.js";
import express from "express";
import { getAdminFooter, updateAdminFooter, listAdminPages, updateAdminPage } from "../Controllers/siteContentController.js";
import { requireAdminRoles } from "../middlewares/requireAdminRoles.js";
import { singleImageUpload } from "../middlewares/localUpload.js";
import {
  getAdminRanking, updateAdminRanking, previewAdminRanking, getRevenueModelReport,
  listAdminDeals, createAdminDeal, updateAdminDeal, deleteAdminDeal, uploadDealImage, searchDealAdverts,
} from "../Controllers/promotionController.js";
import {
  getOperationsDashboard,
  getReconciliation,
  updateUserLifecycle,
  updateVerifiedSeller,
  getSeller360,
  bulkModerateAds,
  getRiskFlags,
  getAuditLogs,
  getSystemHealth,
  manualPaymentRecovery,
  listNotifications,
  createNotification,
  toggleNotification,
  listAdminAccess,
  updateAdminRole,
  createStaff,
  updateStaff,
  setStaffPassword,
  applyStaffRoster,
  getSupportCentre,
  getOwnAdminProfile,
  updateOwnAdminProfile,
  changeOwnAdminPassword,
} from "../Controllers/adminOperationsController.js";

const router = express.Router();

router.get("/ops/orders", requireAdminRoles("marketplace", "support", "reporting"), listAdminOrders);
router.patch("/ops/users/:id/merchant", requireAdminRoles("marketplace"), reviewMerchant);
router.get("/ops/dashboard", requireAdminRoles(), getOperationsDashboard);
router.get("/ops/reconciliation", requireAdminRoles("finance","admin","reporting"), getReconciliation);
router.patch("/ops/users/:id/status", requireAdminRoles("marketplace","admin","support"), updateUserLifecycle);
router.patch("/ops/users/:id/verified", requireAdminRoles("marketplace","admin"), updateVerifiedSeller);
router.get("/ops/users/:id/360", requireAdminRoles("marketplace","admin","support","finance","moderator"), getSeller360);
router.post("/ops/ads/bulk", requireAdminRoles("marketplace","admin","moderator"), bulkModerateAds);
router.get("/ops/risk-flags", requireAdminRoles("marketplace","admin","finance","moderator"), getRiskFlags);
router.get("/ops/audit-log", requireAdminRoles("admin","reporting"), getAuditLogs);
router.get("/ops/system-health", requireAdminRoles("admin","reporting"), getSystemHealth);
router.post("/ops/payments/:paymentId/recover", requireAdminRoles("finance","admin"), manualPaymentRecovery);
router.get("/ops/notifications", requireAdminRoles("admin","support","marketplace"), listNotifications);
router.post("/ops/notifications", requireAdminRoles("admin","support","marketplace"), createNotification);
router.patch("/ops/notifications/:id", requireAdminRoles("admin","support","marketplace"), toggleNotification);
router.get("/ops/admin-access", requireAdminRoles("admin"), listAdminAccess);
router.patch("/ops/admin-access/:id/role", requireAdminRoles("admin"), updateAdminRole);
router.post("/ops/admin-access", requireAdminRoles("admin"), createStaff);
router.post("/ops/admin-access/apply-roster", requireAdminRoles("admin"), applyStaffRoster);
router.patch("/ops/admin-access/:id", requireAdminRoles("admin"), updateStaff);
router.post("/ops/admin-access/:id/password", requireAdminRoles("admin"), setStaffPassword);
router.get("/ops/support", requireAdminRoles("support","admin","marketplace","moderator"), getSupportCentre);

router.get("/site/footer", requireAdminRoles("marketplace", "content"), getAdminFooter);
router.put("/site/footer", requireAdminRoles("marketplace", "content"), updateAdminFooter);
router.get("/site/pages", requireAdminRoles("marketplace", "content"), listAdminPages);
router.put("/site/pages/:slug", requireAdminRoles("marketplace", "content"), updateAdminPage);
// Promotional ranking (revenue model spec section 5)
router.get("/promotion/ranking", requireAdminRoles("marketplace", "finance", "reporting"), getAdminRanking);
router.put("/promotion/ranking", requireAdminRoles("marketplace"), updateAdminRanking);
router.get("/promotion/ranking/preview", requireAdminRoles("marketplace", "finance", "reporting"), previewAdminRanking);
// Revenue and seller performance report (section 7)
router.get("/promotion/revenue-report", requireAdminRoles("finance", "reporting"), getRevenueModelReport);
// Weekly deals
router.get("/site/deals", requireAdminRoles("marketplace", "content"), listAdminDeals);
router.get("/site/deals/adverts", requireAdminRoles("marketplace", "content"), searchDealAdverts);
router.post("/site/deals/image", requireAdminRoles("marketplace", "content"), singleImageUpload, uploadDealImage);
router.post("/site/deals", requireAdminRoles("marketplace", "content"), createAdminDeal);
router.put("/site/deals/:id", requireAdminRoles("marketplace", "content"), updateAdminDeal);
router.delete("/site/deals/:id", requireAdminRoles("marketplace", "content"), deleteAdminDeal);

router.get("/ops/me/profile", requireAdminRoles(), getOwnAdminProfile);
router.patch("/ops/me/profile", requireAdminRoles(), updateOwnAdminProfile);
router.patch("/ops/me/password", requireAdminRoles(), changeOwnAdminPassword);

export default router;
