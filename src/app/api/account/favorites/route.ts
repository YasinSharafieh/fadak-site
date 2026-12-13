import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { cloudFromCookies, removeCloudSave } from "@/lib/account-auth";
import { favoritesOf, mirrorEngagement, removeSave } from "@/lib/account-store";
import { signedInAccount } from "@/lib/current-account";
import { isValidEngagementKey } from "@/lib/account-safety.mjs";
import { ACCESS_COOKIE, REFRESH_COOKIE, identityCookieOptions } from "@/lib/session";
import { isSameOriginRequest, markNoStore } from "@/lib/account-request";

export async function GET() {
  const jar = await cookies();
  const cloud = await cloudFromCookies(jar.get(ACCESS_COOKIE)?.value, jar.get(REFRESH_COOKIE)?.value);
  if (cloud) {
    const res = NextResponse.json({ ok: true, user: cloud.user, items: cloud.saves });
    res.cookies.set(ACCESS_COOKIE, cloud.accessToken, identityCookieOptions());
    if (cloud.refreshToken) res.cookies.set(REFRESH_COOKIE, cloud.refreshToken, identityCookieOptions());
    return markNoStore(res);
  }

  const user = await signedInAccount();
  if (!user) return markNoStore(NextResponse.json({ ok: false }, { status: 401 }));
  try {
    const items = await favoritesOf(user.id);
    return markNoStore(NextResponse.json({ ok: true, user, items }));
  } catch {
    return markNoStore(NextResponse.json({ ok: false, error: "علاقه‌مندی‌ها بارگذاری نشدند." }, { status: 503 }));
  }
}

export async function DELETE(req: Request) {
  if (!isSameOriginRequest(req)) return markNoStore(NextResponse.json({ ok: false }, { status: 403 }));
  const jar = await cookies();
  const key = new URL(req.url).searchParams.get("key") || "";
  if (!isValidEngagementKey(key)) return markNoStore(NextResponse.json({ ok: false }, { status: 400 }));

  const cloud = await cloudFromCookies(jar.get(ACCESS_COOKIE)?.value, jar.get(REFRESH_COOKIE)?.value);
  if (cloud) {
    const items = await removeCloudSave(cloud, key);
    if (!items) return markNoStore(NextResponse.json({ ok: false }, { status: 503 }));
    try {
      await mirrorEngagement(cloud.user.id, cloud.likes, items);
    } catch {
      // The Auth account is canonical; mirroring into the private legacy store is best-effort.
    }
    const res = NextResponse.json({ ok: true, items });
    res.cookies.set(ACCESS_COOKIE, cloud.accessToken, identityCookieOptions());
    if (cloud.refreshToken) res.cookies.set(REFRESH_COOKIE, cloud.refreshToken, identityCookieOptions());
    return markNoStore(res);
  }

  const user = await signedInAccount();
  if (!user) return markNoStore(NextResponse.json({ ok: false, error: "برای حذف، دوباره وارد شوید." }, { status: 401 }));
  const items = await removeSave(user.id, key);
  if (!items) return markNoStore(NextResponse.json({ ok: false }, { status: 503 }));
  return markNoStore(NextResponse.json({ ok: true, items }));
}
