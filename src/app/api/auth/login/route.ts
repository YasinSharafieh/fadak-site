import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { absorbCloud, signInUsername } from "@/lib/account-auth";
import { absorbBox, engagementSnapshot, loginWithPassword, normalizeUsername } from "@/lib/account-store";
import { clearAccountAuthCookies, clearBoxCookie } from "@/lib/auth-cookies";
import { isSameOriginRequest, markNoStore, readJsonObject } from "@/lib/account-request";
import { canBindEngagementBox } from "@/lib/account-safety.mjs";
import { BOX_COOKIE, decodeBox, encodeBox } from "@/lib/engage-box";
import {
  ACCESS_COOKIE,
  IDENTITY_COOKIE,
  PROFILE_COOKIE,
  REFRESH_COOKIE,
  SESSION_COOKIE,
  decodeSavedProfile,
  encodeIdentity,
  identityCookieOptions,
  sessionCookieOptions,
} from "@/lib/session";

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) return markNoStore(NextResponse.json({ ok: false }, { status: 403 }));
  const parsed = await readJsonObject(req, 8_192);
  if (!parsed.ok) return markNoStore(NextResponse.json({ ok: false }, { status: parsed.status }));

  const usernameRaw = typeof parsed.value.username === "string" ? parsed.value.username : "";
  const password = typeof parsed.value.password === "string" ? parsed.value.password : "";
  if (usernameRaw.length > 64 || password.length === 0 || password.length > 256) {
    return markNoStore(NextResponse.json({ ok: false, error: "نام کاربری یا رمز عبور اشتباه است." }, { status: 401 }));
  }

  const [localResult, cloudResult] = await Promise.all([
    loginWithPassword(usernameRaw, password).catch(() => null),
    signInUsername(usernameRaw, password).catch(() => null),
  ]);
  const local = localResult?.ok ? localResult : null;
  const cloud = cloudResult || null;
  if (!local && !cloud) {
    return markNoStore(NextResponse.json({ ok: false, error: "نام کاربری یا رمز عبور اشتباه است." }, { status: 401 }));
  }
  if (local && cloud && local.userId !== cloud.user.id) {
    return markNoStore(NextResponse.json({ ok: false, error: "اطلاعات حساب با هم سازگار نیست؛ دوباره تلاش کنید یا با پشتیبانی تماس بگیرید." }, { status: 409 }));
  }
  if ((!local?.token && !cloud?.accessToken) || !(cloud?.user.username || local?.username)) {
    return markNoStore(NextResponse.json({ ok: false, error: "ورود امن در این محیط کامل نشد." }, { status: 503 }));
  }

  const username = local?.username || cloud?.user.username || "";
  if (local && cloud && local.userId === cloud.user.id) {
    try {
      // When both stores represent the same Auth user, union the legacy profile state into Auth.
      const legacy = await engagementSnapshot(local.userId);
      if (legacy.likes.length || legacy.saves.length) await absorbCloud(cloud, legacy);
    } catch {
      // Login stays available; either durable store remains intact for a later retry.
    }
  }
  const jar = await cookies();
  const previousProfile = jar.get(PROFILE_COOKIE)?.value;
  const savedProfile = decodeSavedProfile(previousProfile);
  const targetUserId = cloud?.user.id || local?.userId || "";
  const savedProfileUsernameMatches = !savedProfile?.username || normalizeUsername(savedProfile.username) === normalizeUsername(username);
  const keepProfile = Boolean(savedProfile?.id && savedProfile.id === targetUserId && savedProfileUsernameMatches);
  const res = NextResponse.json({ ok: true, role: "user", username });
  clearAccountAuthCookies(res);
  if (local?.token) res.cookies.set(SESSION_COOKIE, local.token, sessionCookieOptions());
  res.cookies.set(IDENTITY_COOKIE, encodeIdentity({ username, role: "user", seen: Date.now() }), identityCookieOptions());
  if (keepProfile && previousProfile) res.cookies.set(PROFILE_COOKIE, previousProfile, identityCookieOptions());
  if (cloud?.accessToken) res.cookies.set(ACCESS_COOKIE, cloud.accessToken, identityCookieOptions());
  if (cloud?.refreshToken) res.cookies.set(REFRESH_COOKIE, cloud.refreshToken, identityCookieOptions());

  const box = decodeBox(jar.get(BOX_COOKIE)?.value);
  const hasPendingItems = box.likes.length > 0 || box.saves.length > 0;
  const boxBelongsToTarget = canBindEngagementBox(box.ownerId, targetUserId);
  if (hasPendingItems && targetUserId && boxBelongsToTarget) {
    let absorbed = false;
    try {
      if (cloud) absorbed = await absorbCloud(cloud, box);
      else if (local) absorbed = await absorbBox(local.userId, box);
    } catch {
      absorbed = false;
    }
    if (absorbed) clearBoxCookie(res);
    else if (!box.ownerId) {
      // Bind a failed migration to the account explicitly selected at login; never merge it into a later account.
      res.cookies.set(BOX_COOKIE, encodeBox({ ...box, ownerId: targetUserId }), identityCookieOptions());
    }
  }

  return markNoStore(res);
}
