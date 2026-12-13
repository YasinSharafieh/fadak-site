import assert from "node:assert/strict";
import test from "node:test";
import { canBindEngagementBox, engagementBoxBelongsTo, isSameOrigin, isValidEngagementKey, safeEngagementLikes, safeImageRef, safeInternalHref, safeSavedItems } from "./account-safety.mjs";

test("validates engagement keys before they enter account storage", () => {
  assert.equal(isValidEngagementKey("video:abc_123"), true);
  assert.equal(isValidEngagementKey("reel:4aa9-1"), true);
  assert.equal(isValidEngagementKey("../../accounts"), false);
  assert.equal(isValidEngagementKey("video:"), false);
  assert.equal(isValidEngagementKey(`poem:${"x".repeat(129)}`), false);
});

test("prevents a pending engagement box from being reassigned across accounts", () => {
  assert.equal(canBindEngagementBox(undefined, "account-a"), true);
  assert.equal(canBindEngagementBox("account-a", "account-a"), true);
  assert.equal(canBindEngagementBox("account-a", "account-b"), false);
  assert.equal(canBindEngagementBox(undefined, ""), false);
  assert.equal(engagementBoxBelongsTo(undefined, "account-a"), false);
  assert.equal(engagementBoxBelongsTo("account-a", "account-a"), true);
  assert.equal(engagementBoxBelongsTo("account-a", "account-b"), false);
});

test("deduplicates valid account likes without dropping older entries", () => {
  const existing = Array.from({ length: 450 }, (_, index) => `video:item_${index}`);
  const likes = safeEngagementLikes([...existing, "video:item_0", "unsafe"]);
  assert.equal(likes.length, 450);
  assert.equal(likes[0], "video:item_0");
  assert.equal(likes.at(-1), "video:item_449");
});

test("preserves all valid account saves and safely repairs missing destinations", () => {
  const existing = Array.from({ length: 90 }, (_, index) => ({
    key: `audio:item_${index}`,
    title: `Track ${index}`,
    href: `/audio/${index}`,
  }));
  const saves = safeSavedItems([
    ...existing,
    { key: "audio:item_0", title: "Updated", href: "/old" },
    { key: "audio:legacy", title: "Legacy" },
  ]);
  assert.equal(saves.length, 91);
  assert.equal(saves.find((item) => item.key === "audio:item_0")?.href, "/old");
  assert.equal(saves.at(-1).href, "/");
});

test("accepts only safe same-site saved-item destinations", () => {
  assert.equal(safeInternalHref("/videos/abc?from=account#details"), "/videos/abc?from=account#details");
  assert.equal(safeInternalHref("//example.com/steal"), "/");
  assert.equal(safeInternalHref("https://example.com/"), "/");
  assert.equal(safeInternalHref("/\\\\example.com/"), "/");
  assert.equal(safeInternalHref("javascript:alert(1)"), "/");
  assert.equal(safeInternalHref("/bad\npath"), "/");
});

test("permits local and HTTPS thumbnails but rejects unsafe schemes", () => {
  assert.equal(safeImageRef("/brand/cover.webp"), "/brand/cover.webp");
  assert.equal(safeImageRef("https://cdn.example.com/cover.webp"), "https://cdn.example.com/cover.webp");
  assert.equal(safeImageRef("http://cdn.example.com/cover.webp"), undefined);
  assert.equal(safeImageRef("data:image/svg+xml,<svg/>") , undefined);
  assert.equal(safeImageRef("//cdn.example.com/cover.webp"), undefined);
});

test("same-origin checks reject missing, malformed, and cross-site origins", () => {
  assert.equal(isSameOrigin("https://fadak.example/api", "https://fadak.example", null), true);
  assert.equal(isSameOrigin("https://fadak.example/api", null, "https://fadak.example/login"), true);
  assert.equal(isSameOrigin("https://fadak.example/api", "https://attacker.example", null), false);
  assert.equal(isSameOrigin("https://fadak.example/api", "null", null), false);
  assert.equal(isSameOrigin("https://fadak.example/api", null, null), false);
});
