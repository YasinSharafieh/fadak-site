import test from "node:test";
import assert from "node:assert/strict";
import { engagementCacheKey, resolveEngagementState, sameEngagementOwner } from "./engagement-state.mjs";

test("an unavailable public count does not overwrite returned personal flags", () => {
  const state = resolveEngagementState(
    { count: 17, liked: false, saved: false },
    0,
    false,
    { liked: true, saved: true },
  );
  assert.deepEqual(state, { count: 17, liked: true, saved: true });
});

test("account engagement cache entries are isolated", () => {
  const yasin = engagementCacheKey("user-yasin", "video:clip_1");
  const rahim = engagementCacheKey("user-rahim", "video:clip_1");
  const guest = engagementCacheKey(null, "video:clip_1");
  assert.notEqual(yasin, rahim);
  assert.notEqual(yasin, guest);
  assert.notEqual(rahim, guest);
});

test("personal engagement events only match their owning account", () => {
  assert.equal(sameEngagementOwner("user-yasin", "user-yasin"), true);
  assert.equal(sameEngagementOwner("user-rahim", "user-yasin"), false);
  assert.equal(sameEngagementOwner(null, "user-yasin"), false);
  assert.equal(sameEngagementOwner(null, null), true);
});
