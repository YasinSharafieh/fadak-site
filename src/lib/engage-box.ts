import { isValidEngagementKey, safeImageRef, safeInternalHref } from "@/lib/account-safety.mjs";

export const BOX_COOKIE = "fadak_box";

export type SavedItem = { key: string; title: string; href: string; thumb?: string };
export type EngageBox = { likes: string[]; saves: SavedItem[]; ownerId?: string };

export function emptyBox(): EngageBox {
  return { likes: [], saves: [] };
}

function savedItem(value: unknown): SavedItem | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Partial<SavedItem>;
  if (!isValidEngagementKey(item.key) || typeof item.href !== "string") return null;
  const thumb = safeImageRef(item.thumb);
  return {
    key: item.key,
    title: typeof item.title === "string" ? item.title.slice(0, 180) || "بدون عنوان" : "بدون عنوان",
    href: safeInternalHref(item.href),
    ...(thumb ? { thumb } : {}),
  };
}

export function decodeBox(raw: string | undefined): EngageBox {
  if (!raw) return emptyBox();
  try {
    const data = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Partial<EngageBox>;
    const likes = Array.isArray(data.likes)
      ? [...new Set(data.likes.filter(isValidEngagementKey))].slice(-120)
      : [];
    const saves = Array.isArray(data.saves)
      ? data.saves.map(savedItem).filter((item): item is SavedItem => item !== null).slice(-36)
      : [];
    const ownerId = typeof data.ownerId === "string" && data.ownerId.length > 0 && data.ownerId.length <= 128
      ? data.ownerId
      : undefined;
    return { likes, saves, ...(ownerId ? { ownerId } : {}) };
  } catch {
    return emptyBox();
  }
}

export function encodeBox(box: EngageBox) {
  const safe = decodeBox(Buffer.from(JSON.stringify(box), "utf8").toString("base64url"));
  return Buffer.from(
    JSON.stringify({
      likes: safe.likes,
      saves: safe.saves,
      ...(safe.ownerId ? { ownerId: safe.ownerId } : {}),
    }),
    "utf8",
  ).toString("base64url");
}

export function toggleBox(box: EngageBox, key: string, action: "like" | "save", meta: SavedItem) {
  if (!isValidEngagementKey(key)) return box;
  const next: EngageBox = {
    likes: [...new Set(box.likes.filter(isValidEngagementKey))],
    saves: box.saves.map(savedItem).filter((item): item is SavedItem => item !== null),
    ...(box.ownerId ? { ownerId: box.ownerId } : {}),
  };
  if (action === "like") {
    next.likes = next.likes.includes(key) ? next.likes.filter((item) => item !== key) : [...next.likes, key].slice(-120);
  } else if (next.saves.some((item) => item.key === key)) {
    next.saves = next.saves.filter((item) => item.key !== key);
  } else {
    const item = savedItem({ ...meta, key });
    if (item) next.saves = [...next.saves, item].slice(-36);
  }
  return next;
}
