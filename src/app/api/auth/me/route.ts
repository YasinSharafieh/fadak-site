import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { absorbCloud, cloudFromCookies, saveCloudProfile } from "@/lib/account-auth";
import { absorbBox, destroySession, touchSession, userById, userFromToken, userIdByUsername } from "@/lib/account-store";
import { BOX_COOKIE, decodeBox } from "@/lib/engage-box";
import {
  ACCESS_COOKIE,
  ADMIN_COOKIE,
  IDENTITY_COOKIE,
  PROFILE_COOKIE,
  REFRESH_COOKIE,
  SESSION_COOKIE,
  decodeIdentity,
  decodeSavedProfile,
  encodeIdentity,
  identityCookieOptions,
  identityFresh,
  sessionCookieOptions,
  type Identity,
} from "@/lib/session";
import { isValidAdminSessionValue } from "@/lib/admin-session";

function clearAuth(res: NextResponse) {
  const dead = { httpOnly: true, path: "/", maxAge: 0 };
  res.cookies.set(IDENTITY_COOKIE, "", dead);
  res.cookies.set(SESSION_COOKIE, "", dead);
  res.cookies.set(ADMIN_COOKIE, "", dead);
  res.cookies.set(BOX_COOKIE, "", dead);
  res.cookies.set(PROFILE_COOKIE, "", dead);
  res.cookies.set(ACCESS_COOKIE, "", dead);
  res.cookies.set(REFRESH_COOKIE, "", dead);
}

export async function GET() {
  const jar = await cookies();
  const now = Date.now();
  const token = jar.get(SESSION_COOKIE)?.value;
  const adminAuthenticated = isValidAdminSessionValue(jar.get(ADMIN_COOKIE)?.value, now);
  const identity = decodeIdentity(jar.get(IDENTITY_COOKIE)?.value);

  if (!adminAuthenticated && identity && !identityFresh(identity, now)) {
    await destroySession(token);
    const res = NextResponse.json({ user: null, durable: false });
    clearAuth(res);
    res.headers.set("Cache-Control", "no-store");
    return res;
  }

  const cloud = await cloudFromCookies(jar.get(ACCESS_COOKIE)?.value, jar.get(REFRESH_COOKIE)?.value);
  let stored = await userFromToken(token);
  if (!stored && identity && identityFresh(identity, now)) {
    const id = await userIdByUsername(identity.username);
    if (id) stored = await userById(id);
  }
  const stamped = decodeSavedProfile(jar.get(PROFILE_COOKIE)?.value);
  if (cloud && stamped?.name && stamped.family && !cloud.user.name) {
    const migrated = await saveCloudProfile(cloud, stamped.name, stamped.family);
    if (migrated) {
      cloud.user = migrated.user;
      cloud.likes = migrated.likes;
      cloud.saves = migrated.saves;
    }
  }

  let moved = false;
  const box = decodeBox(jar.get(BOX_COOKIE)?.value);
  if (cloud && (box.likes.length || box.saves.length)) {
    try {
      moved = await absorbCloud(cloud, box);
    } catch {
      moved = false;
    }
  } else if (stored && (box.likes.length || box.saves.length)) {
    try {
      moved = await absorbBox(stored.id, box);
    } catch {
      moved = false;
    }
  }

  const username = adminAuthenticated ? "yasin" : cloud?.user.username || stored?.username || identity?.username || "";
  if (!username) {
    const res = NextResponse.json({ user: null, durable: false });
    res.headers.set("Cache-Control", "no-store");
    return res;
  }

  if (token && stored) await touchSession(token);
  // The unsigned identity cookie is only a display hint. Admin authority comes exclusively from
  // the signed, short-lived admin session validated above.
  const role: Identity["role"] = adminAuthenticated ? "admin" : "user";
  const durable = adminAuthenticated || Boolean(cloud?.user.id || stored?.id);
  const res = NextResponse.json({
    durable,
    user: {
      id: adminAuthenticated ? "" : cloud?.user.id || stored?.id || "",
      email: adminAuthenticated ? "" : cloud?.user.email || stored?.email || "",
      phone: adminAuthenticated ? "" : cloud?.user.phone || stored?.phone || "",
      name: adminAuthenticated ? "" : cloud?.user.name || stored?.name || stamped?.name || "",
      family: adminAuthenticated ? "" : cloud?.user.family || stored?.family || stamped?.family || "",
      city: adminAuthenticated ? "" : cloud?.user.city || stored?.city || stamped?.city || "",
      username,
      role,
    },
  });
  res.cookies.set(IDENTITY_COOKIE, encodeIdentity({ username, role, seen: now }), identityCookieOptions());
  if (token) res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  if (adminAuthenticated) {
    // Keep the already-signed cookie unchanged; never mint admin authority from account metadata.
  } else if (jar.get(ADMIN_COOKIE)) {
    res.cookies.set(ADMIN_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  }
  if (cloud?.accessToken) res.cookies.set(ACCESS_COOKIE, cloud.accessToken, identityCookieOptions());
  if (cloud?.refreshToken) res.cookies.set(REFRESH_COOKIE, cloud.refreshToken, identityCookieOptions());
  if (moved) res.cookies.set(BOX_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  res.headers.set("Cache-Control", "no-store");
  return res;
}
