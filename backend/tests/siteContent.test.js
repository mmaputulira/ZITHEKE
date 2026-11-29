// Checks that need no database: website page validation, page defaults and admin permissions.
import test from "node:test";
import assert from "node:assert/strict";
import { normalizePage } from "../Controllers/siteContentController.js";
import { PAGE_DEFAULTS, PAGE_SLUGS } from "../constants/pageDefaults.js";
import { permissionForRequest, hasPermission } from "../utils/adminAccess.js";

test("website pages: defaults exist for all four footer pages", () => {
  assert.deepEqual([...PAGE_SLUGS], ["about", "privacy-policy", "terms", "contact"]);
  for (const slug of PAGE_SLUGS) {
    const page = PAGE_DEFAULTS[slug];
    assert.ok(page.title && page.body && page.path, `${slug} has a title, body and path`);
    assert.ok(normalizePage(page).page, `${slug} default passes validation`);
  }
});

test("website pages: validation trims, keeps formatting and rejects bad input", () => {
  const ok = normalizePage({ title: "  About\nUs ", intro: " Hi ", body: "## Heading\r\n\r\n- one\n- **two**\u0007" });
  assert.equal(ok.page.title, "About Us");
  assert.equal(ok.page.intro, "Hi");
  assert.equal(ok.page.body, "## Heading\n\n- one\n- **two**");
  assert.match(normalizePage({ title: "", body: "x" }).error, /title/);
  assert.match(normalizePage({ title: "x", body: "   " }).error, /empty/);
  assert.match(normalizePage({ title: "x", body: "a".repeat(60001) }).error, /too long/);
});

test("website pages: only content and marketplace staff can publish", () => {
  const req = (method, url) => ({ method, originalUrl: `/api/admin${url}` });
  assert.equal(permissionForRequest(req("GET", "/site/pages")), "site.read");
  assert.equal(permissionForRequest(req("PUT", "/site/pages/about")), "site.write");
  assert.equal(permissionForRequest(req("PUT", "/site/pages/privacy-policy")), "site.write");
  assert.equal(permissionForRequest(req("PUT", "/site/footer")), "site.write");
  assert.equal(hasPermission({ roles: ["content"] }, "site.write"), true);
  assert.equal(hasPermission({ roles: ["marketplace"] }, "site.write"), true);
  assert.equal(hasPermission({ roles: ["support"] }, "site.write"), false);
  assert.equal(hasPermission({ roles: ["finance"] }, "site.read"), false);
});
