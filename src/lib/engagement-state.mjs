/** Build a cache key that cannot mix engagement flags between account sessions. */
export function engagementCacheKey(userId, key) {
  return `${userId === null ? "guest" : userId}\u0000${key}`;
}

/** Resolve a response without treating an unavailable public counter as missing personal state. */
export function resolveEngagementState(previous, count, countsAvailable, mine) {
  const fallback = previous || { count: 0, liked: false, saved: false };
  const countIsValid = typeof count === "number" && Number.isFinite(count) && count >= 0;
  return {
    count: countsAvailable !== false && countIsValid ? Math.floor(count) : fallback.count,
    liked: typeof mine?.liked === "boolean" ? mine.liked : fallback.liked,
    saved: typeof mine?.saved === "boolean" ? mine.saved : fallback.saved,
  };
}

/** Personal events may only update components currently bound to the same account. */
export function sameEngagementOwner(currentUserId, eventUserId) {
  return currentUserId === eventUserId;
}
