import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { absorbCloud, cloudFromCookies, readCountsSnapshot, toggleCloudEngage } from "@/lib/account-auth";
import { absorbBox, engagementFor, itemKey, mirrorEngagement, toggleEngagement } from "@/lib/account-store";
import { signedInAccount } from "@/lib/current-account";
import { BOX_COOKIE, decodeBox } from "@/lib/engage-box";
import { engagementBoxBelongsTo, isValidEngagementKey, safeImageRef, safeInternalHref } from "@/lib/account-safety.mjs";
import { clearBoxCookie } from "@/lib/auth-cookies";
import {
  ACCESS_COOKIE,
  IDENTITY_COOKIE,
  REFRESH_COOKIE,
  decodeIdentity,
  identityCookieOptions,
  identityFresh,
} from "@/lib/session";
import { isSameOriginRequest, markNoStore, readJsonObject } from "@/lib/account-request";

const types = new Set(["video", "audio", "reel", "poem"]);

type EngageBody = {
  type?: unknown;
  id?: unknown;
  action?: unknown;
  desired?: unknown;
  title?: unknown;
  href?: unknown;
  thumb?: unknown;
};

export async function GET(req: Request) {
  const url = new URL(req.url);
  const keys = [...new Set((url.searchParams.get("keys") || "")
    .split(",")
    .map((key) => key.trim())
    .filter(isValidEngagementKey))]
    .slice(0, 80);
  const jar = await cookies();
  const cloud = await cloudFromCookies(jar.get(ACCESS_COOKIE)?.value, jar.get(REFRESH_COOKIE)?.value);
  const stored = cloud ? null : await signedInAccount();
  const countSnapshot = await readCountsSnapshot(keys);
  const counts = countSnapshot.counts;
  let countsAvailable = countSnapshot.available;
  const mine: Record<string, { liked: boolean; saved: boolean }> = {};
  const likes = cloud?.likes || [];
  const saves = cloud?.saves || [];

  if (cloud || stored) {
    const data = stored ? await engagementFor(stored.id, keys) : null;
    if (data) countsAvailable = true;
    for (const key of keys) {
      mine[key] = {
        liked: cloud ? likes.includes(key) : Boolean(data?.mine[key]?.liked),
        saved: cloud ? saves.some((item) => item.key === key) : Boolean(data?.mine[key]?.saved),
      };
      if (!counts[key] && data?.counts[key]) counts[key] = data.counts[key];
    }
    const res = NextResponse.json({ user: { id: cloud?.user.id || stored?.id || "" }, counts, mine, countsAvailable });
    if (cloud?.accessToken) res.cookies.set(ACCESS_COOKIE, cloud.accessToken, identityCookieOptions());
    if (cloud?.refreshToken) res.cookies.set(REFRESH_COOKIE, cloud.refreshToken, identityCookieOptions());
    return markNoStore(res);
  }

  const identity = decodeIdentity(jar.get(IDENTITY_COOKIE)?.value);
  const box = identity && identityFresh(identity) ? decodeBox(jar.get(BOX_COOKIE)?.value) : null;
  for (const key of keys) {
    mine[key] = {
      liked: Boolean(box?.likes.includes(key)),
      saved: Boolean(box?.saves.some((item) => item.key === key)),
    };
  }
  return markNoStore(NextResponse.json({ user: box ? { id: "" } : null, counts, mine, countsAvailable }));
}

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) return markNoStore(NextResponse.json({ ok: false }, { status: 403 }));
  const parsed = await readJsonObject(req, 4_096);
  if (!parsed.ok) return markNoStore(NextResponse.json({ ok: false }, { status: parsed.status }));
  const body = parsed.value as EngageBody;
  const type = typeof body.type === "string" ? body.type : "";
  const id = typeof body.id === "string" ? body.id : "";
  const action = typeof body.action === "string" ? body.action : "";
  if (
    !types.has(type) ||
    !/^[A-Za-z0-9_-]{1,122}$/.test(id) ||
    (action !== "like" && action !== "save") ||
    (Object.hasOwn(body, "desired") && typeof body.desired !== "boolean")
  ) {
    return markNoStore(NextResponse.json({ ok: false }, { status: 400 }));
  }
  const desired = typeof body.desired === "boolean" ? body.desired : undefined;
  const key = itemKey(type, id);
  if (!isValidEngagementKey(key)) return markNoStore(NextResponse.json({ ok: false }, { status: 400 }));
  const thumb = safeImageRef(body.thumb);
  const meta = {
    key,
    title: typeof body.title === "string" ? body.title.trim().slice(0, 180) || "بدون عنوان" : "بدون عنوان",
    href: safeInternalHref(body.href),
    ...(thumb ? { thumb } : {}),
  };

  const jar = await cookies();
  const cloud = await cloudFromCookies(jar.get(ACCESS_COOKIE)?.value, jar.get(REFRESH_COOKIE)?.value);
  const stored = cloud ? null : await signedInAccount();
  const identity = decodeIdentity(jar.get(IDENTITY_COOKIE)?.value);
  if (!cloud && !stored) {
    const message = identity && identityFresh(identity) ? "برای ماندن لایک، یک بار دوباره وارد شوید." : "برای ثبت تعامل وارد حساب شوید.";
    return markNoStore(NextResponse.json({ ok: false, login: true, error: message }, { status: 401 }));
  }

  const box = decodeBox(jar.get(BOX_COOKIE)?.value);
  const hasPendingBox = box.likes.length > 0 || box.saves.length > 0;
  const targetUserId = cloud?.user.id || stored?.id || "";
  const boxBelongsToUser = engagementBoxBelongsTo(box.ownerId, targetUserId);
  const shouldAbsorbBox = hasPendingBox && boxBelongsToUser;

  if (cloud) {
    if (shouldAbsorbBox) {
      const absorbed = await absorbCloud(cloud, box).catch(() => false);
      if (!absorbed) {
        return markNoStore(NextResponse.json({ ok: false, error: "انتقال علاقه‌مندی‌های قبلی انجام نشد؛ دوباره تلاش کنید." }, { status: 503 }));
      }
    }
    const result = await toggleCloudEngage(cloud, key, action as "like" | "save", meta, desired);
    if (!result) return markNoStore(NextResponse.json({ ok: false }, { status: 503 }));
    try {
      await mirrorEngagement(cloud.user.id, result.likes, result.saves);
    } catch {
      // Auth metadata is canonical; the private legacy mirror is best-effort.
    }
    const res = NextResponse.json({ ok: true, user: { id: cloud.user.id }, key, count: result.count, liked: result.liked, saved: result.saved });
    res.cookies.set(ACCESS_COOKIE, cloud.accessToken, identityCookieOptions());
    if (cloud.refreshToken) res.cookies.set(REFRESH_COOKIE, cloud.refreshToken, identityCookieOptions());
    if (shouldAbsorbBox) clearBoxCookie(res);
    return markNoStore(res);
  }

  if (shouldAbsorbBox) {
    const absorbed = await absorbBox(stored!.id, box).catch(() => false);
    if (!absorbed) {
      return markNoStore(NextResponse.json({ ok: false, error: "انتقال علاقه‌مندی‌های قبلی انجام نشد؛ دوباره تلاش کنید." }, { status: 503 }));
    }
  }
  const result = await toggleEngagement(stored!.id, type as "video" | "audio" | "reel" | "poem", id, action as "like" | "save", meta, desired);
  if (!result) return markNoStore(NextResponse.json({ ok: false }, { status: 503 }));
  const res = NextResponse.json({ ok: true, user: { id: stored!.id }, key, ...result });
  if (shouldAbsorbBox) clearBoxCookie(res);
  return markNoStore(res);
}
