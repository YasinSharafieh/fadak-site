import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { absorbCloud, signInUsername } from "@/lib/account-auth";
import { absorbBox, finishSignup } from "@/lib/account-store";
import { clearAccountAuthCookies, clearBoxCookie } from "@/lib/auth-cookies";
import { isSameOriginRequest, markNoStore, readJsonObject } from "@/lib/account-request";
import { canBindEngagementBox } from "@/lib/account-safety.mjs";
import { BOX_COOKIE, decodeBox, encodeBox } from "@/lib/engage-box";
import { ACCESS_COOKIE, IDENTITY_COOKIE, REFRESH_COOKIE, SESSION_COOKIE, encodeIdentity, identityCookieOptions, sessionCookieOptions } from "@/lib/session";

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) return markNoStore(NextResponse.json({ ok: false }, { status: 403 }));
  const parsed = await readJsonObject(req, 8_192);
  if (!parsed.ok) return markNoStore(NextResponse.json({ ok: false }, { status: parsed.status }));

  const body = parsed.value;
  const password = typeof body.password === "string" ? body.password : "";
  const result = await finishSignup(
    typeof body.ticket === "string" ? body.ticket : "",
    typeof body.username === "string" ? body.username : "",
    password,
    typeof body.name === "string" ? body.name : "",
    typeof body.family === "string" ? body.family : "",
  );
  if (!result.ok) return markNoStore(NextResponse.json(result, { status: 400 }));

  const cloudResult = await signInUsername(result.username, password).catch(() => null);
  const cloud = cloudResult?.user.id === result.userId ? cloudResult : null;
  const res = NextResponse.json({ ok: true, role: "user", username: result.username });
  clearAccountAuthCookies(res);
  if (result.token) res.cookies.set(SESSION_COOKIE, result.token, sessionCookieOptions());
  res.cookies.set(
    IDENTITY_COOKIE,
    encodeIdentity({ username: result.username, role: "user", seen: Date.now() }),
    identityCookieOptions(),
  );
  if (cloud?.accessToken) res.cookies.set(ACCESS_COOKIE, cloud.accessToken, identityCookieOptions());
  if (cloud?.refreshToken) res.cookies.set(REFRESH_COOKIE, cloud.refreshToken, identityCookieOptions());

  const jar = await cookies();
  const box = decodeBox(jar.get(BOX_COOKIE)?.value);
  const hasPendingItems = box.likes.length > 0 || box.saves.length > 0;
  const boxBelongsToTarget = canBindEngagementBox(box.ownerId, result.userId);
  if (hasPendingItems && boxBelongsToTarget) {
    let absorbed = false;
    try {
      if (cloud) absorbed = await absorbCloud(cloud, box);
      else absorbed = await absorbBox(result.userId, box);
    } catch {
      absorbed = false;
    }
    if (absorbed) clearBoxCookie(res);
    else if (!box.ownerId) {
      // Bind a failed migration to the newly created account so a later login cannot reassign it.
      res.cookies.set(BOX_COOKIE, encodeBox({ ...box, ownerId: result.userId }), identityCookieOptions());
    }
  }
  return markNoStore(res);
}
