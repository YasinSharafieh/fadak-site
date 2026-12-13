import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { cloudFromCookies, revokeCloud } from "@/lib/account-auth";
import { destroySession, userFromToken } from "@/lib/account-store";
import { clearAccountAuthCookies, clearBoxCookie } from "@/lib/auth-cookies";
import { BOX_COOKIE, decodeBox, encodeBox } from "@/lib/engage-box";
import { isSameOriginRequest, markNoStore } from "@/lib/account-request";
import { ACCESS_COOKIE, REFRESH_COOKIE, SESSION_COOKIE, identityCookieOptions } from "@/lib/session";

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) return markNoStore(NextResponse.json({ ok: false }, { status: 403 }));
  const jar = await cookies();
  const sessionToken = jar.get(SESSION_COOKIE)?.value;
  const [cloud, stored] = await Promise.all([
    cloudFromCookies(jar.get(ACCESS_COOKIE)?.value, jar.get(REFRESH_COOKIE)?.value),
    userFromToken(sessionToken),
  ]);
  const box = decodeBox(jar.get(BOX_COOKIE)?.value);
  const hasPendingItems = box.likes.length > 0 || box.saves.length > 0;
  const sessionsMatch = !cloud || !stored || cloud.user.id === stored.id;
  const currentUserId = sessionsMatch ? cloud?.user.id || stored?.id || "" : "";

  await destroySession(sessionToken).catch(() => {});
  await revokeCloud(cloud?.accessToken || jar.get(ACCESS_COOKIE)?.value).catch(() => {});

  const res = NextResponse.json({ ok: true });
  clearAccountAuthCookies(res);
  if (!hasPendingItems) clearBoxCookie(res);
  else if (!box.ownerId && currentUserId) {
    // Keep unsynced data but bind it to the account being logged out, so a later account cannot inherit it.
    res.cookies.set(BOX_COOKIE, encodeBox({ ...box, ownerId: currentUserId }), identityCookieOptions());
  }
  return markNoStore(res);
}
