/** @param {unknown} key @returns {key is string} */
export function isValidEngagementKey(key) {
  return typeof key === "string" && /^(video|audio|reel|poem):[A-Za-z0-9_-]{1,128}$/.test(key);
}

/** @param {unknown} ownerId @param {unknown} targetId */
export function canBindEngagementBox(ownerId, targetId) {
  return typeof targetId === "string" && targetId.length > 0
    && (typeof ownerId !== "string" || ownerId.length === 0 || ownerId === targetId);
}

/** @param {unknown} ownerId @param {unknown} targetId */
export function engagementBoxBelongsTo(ownerId, targetId) {
  return typeof ownerId === "string" && ownerId.length > 0 && ownerId === targetId;
}

/** @param {unknown} value @returns {string[]} */
export function safeEngagementLikes(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter(isValidEngagementKey))];
}

/** @param {unknown} value @returns {{key: string, title: string, href: string, thumb?: string} | null} */
export function safeSavedItem(value) {
  if (!value || typeof value !== "object") return null;
  const item = /** @type {{key?: unknown, title?: unknown, href?: unknown, thumb?: unknown}} */ (value);
  if (!isValidEngagementKey(item.key)) return null;
  const thumb = safeImageRef(item.thumb);
  return {
    key: item.key,
    title: typeof item.title === "string" ? item.title.slice(0, 180) || "بدون عنوان" : "بدون عنوان",
    href: safeInternalHref(item.href),
    ...(thumb ? { thumb } : {}),
  };
}

/** @param {unknown} value @returns {{key: string, title: string, href: string, thumb?: string}[]} */
export function safeSavedItems(value) {
  if (!Array.isArray(value)) return [];
  const byKey = new Map();
  for (const raw of value) {
    const item = safeSavedItem(raw);
    if (!item) continue;
    byKey.delete(item.key);
    byKey.set(item.key, item);
  }
  return [...byKey.values()];
}

/** @param {unknown} value */
export function safeInternalHref(value) {
  if (typeof value !== "string") return "/";
  const input = value.trim();
  if (
    input.length === 0 ||
    input.length > 240 ||
    !input.startsWith("/") ||
    input.startsWith("//") ||
    input.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(input)
  ) {
    return "/";
  }

  try {
    const parsed = new URL(input, "https://fadak.invalid");
    if (parsed.origin !== "https://fadak.invalid") return "/";
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/";
  }
}

/** @param {unknown} value */
export function safeImageRef(value) {
  if (typeof value !== "string") return undefined;
  const input = value.trim();
  if (!input || input.length > 400 || /[\u0000-\u001f\u007f\\]/.test(input)) return undefined;
  if (input.startsWith("/") && !input.startsWith("//")) return safeInternalHref(input);

  try {
    const parsed = new URL(input);
    return parsed.protocol === "https:" ? parsed.href.slice(0, 400) : undefined;
  } catch {
    return undefined;
  }
}

/** @param {string} requestUrl @param {string | null} origin @param {string | null} referer */
export function isSameOrigin(requestUrl, origin, referer) {
  const supplied = origin || referer;
  if (!supplied) return false;
  try {
    return new URL(supplied).origin === new URL(requestUrl).origin;
  } catch {
    return false;
  }
}
