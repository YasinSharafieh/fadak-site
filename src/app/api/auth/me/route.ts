import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { absorbCloud, cloudFromCookies, saveCloudProfile } from "@/lib/account-auth";
import { absorbBox, destroySession, normalizeUsername, touchSession, updateProfile, userFromToken } from "@/lib/account-store";
import { clearBoxCookie, clearProfileCookie } from "@/lib/auth-cookies";
import { BOX_COOKIE, decodeBox } from "@/lib/engage-box";
import {
  ACCESS_COOKIE,
  ADMIN_COOKIE,
  IDENTITY_COOKIE,
  PROFILE_COOKIE,
  REFRESH_COOKIE,
  SESSION_COOKIE,
  decodeSavedProfile,
  encodeIdentity,
  identityCookieOptions,
  sessionCookieOptions,
  type Identity,
} from "@/lib/session";
import { isValidAdminSessionValue } from "@/lib/admin-session";
import { markNoStore } from "@/lib/account-request";
import { engagementBoxBelongsTo } from "@/lib/account-safety.mjs";

export async function GET() {
  const jar = await cookies();
  const now = Date.now();
  const token = jar.get(SESSION_COOKIE)?.value;
  const adminAuthenticated = isValidAdminSessionValue(jar.get(ADMIN_COOKIE)?.value, now);
  const access = jar.get(ACCESS_COOKIE)?.value;
  const refresh = jar.get(REFRESH_COOKIE)?.value;

  const [cloudCandidate, storedCandidate] = await Promise.all([
    adminAuthenticated ? Promise.resolve(null) : cloudFromCookies(access, refresh),
    adminAuthenticated ? Promise.resolve(null) : userFromToken(token),
  ]);
  let cloud = cloudCandidate;
  let stored = storedCandidate;
  let clearStoredSession = false;
  const incompatibleSessions = Boolean(cloud && stored && cloud.user.id !== stored.id);

  if (incompatibleSessions) {
    // A stale second credential must not cause the current cloud account to inherit the other account's data.
    await destroySession(token).catch(() => {});
    stored = null;
    clearStoredSession = true;
  }

  const stamped = decodeSavedProfile(jar.get(PROFILE_COOKIE)?.value);
  const currentUsername = adminAuthenticated ? "yasin" : cloud?.user.username || stored?.username || "";
  const currentUserId = cloud?.user.id || stored?.id || "";
  const snapshotUsernameMatches = !stamped?.username || normalizeUsername(stamped.username) === normalizeUsername(currentUsername);
  const snapshotAccountMatches = !stamped?.id || stamped.id === currentUserId;
  const snapshotHasBinding = Boolean(stamped?.id && stamped.id === currentUserId);
  const profileCookieMatches = Boolean(
    stamped &&
    !adminAuthenticated &&
    !incompatibleSessions &&
    snapshotUsernameMatches &&
    snapshotAccountMatches &&
    snapshotHasBinding,
  );
  let profileCookieMigrated = false;
  if (profileCookieMatches && stamped?.name && stamped.family && cloud && (!cloud.user.name || !cloud.user.family)) {
    try {
      const migrated = await saveCloudProfile(
        cloud,
        cloud.user.name || stamped.name,
        cloud.user.family || stamped.family,
      );
      if (migrated) {
        cloud = migrated;
        profileCookieMigrated = true;
      }
    } catch {
      // A legacy display snapshot must never prevent a valid session from loading.
    }
  } else if (profileCookieMatches && stamped?.name && stamped.family && stored && (!stored.name || !stored.family)) {
    try {
      const migrated = await updateProfile(stored.id, {
        name: stored.name || stamped.name,
        family: stored.family || stamped.family,
      });
      if (migrated.ok) {
        stored = migrated.user;
        profileCookieMigrated = true;
      }
    } catch {
      // Keep sign-in available if a best-effort profile migration is temporarily unavailable.
    }
  }

  let moved = false;
  const box = decodeBox(jar.get(BOX_COOKIE)?.value);
  if (!adminAuthenticated && !incompatibleSessions && cloud && engagementBoxBelongsTo(box.ownerId, currentUserId) && (box.likes.length || box.saves.length)) {
    try {
      moved = await absorbCloud(cloud, box);
    } catch {
      moved = false;
    }
  } else if (!adminAuthenticated && !incompatibleSessions && stored && engagementBoxBelongsTo(box.ownerId, currentUserId) && (box.likes.length || box.saves.length)) {
    try {
      moved = await absorbBox(stored.id, box);
    } catch {
      moved = false;
    }
  }

  const username = currentUsername;
  if (!username) {
    const res = NextResponse.json({ user: null, durable: false });
    if (jar.get(IDENTITY_COOKIE)) res.cookies.set(IDENTITY_COOKIE, "", { ...identityCookieOptions(), maxAge: 0 });
    if (jar.get(PROFILE_COOKIE)) clearProfileCookie(res);
    return markNoStore(res);
  }

  if (token && stored && !cloud) await touchSession(token).catch(() => {});
  const role: Identity["role"] = adminAuthenticated ? "admin" : "user";
  const durable = adminAuthenticated || Boolean(cloud?.user.id || stored?.id);
  const res = NextResponse.json({
    durable,
    user: {
      id: adminAuthenticated ? "" : cloud?.user.id || stored?.id || "",
      email: adminAuthenticated ? "" : cloud?.user.email || stored?.email || "",
      phone: adminAuthenticated ? "" : cloud?.user.phone || stored?.phone || "",
      name: adminAuthenticated ? "" : cloud?.user.name || stored?.name || (profileCookieMatches ? stamped?.name : "") || "",
      family: adminAuthenticated ? "" : cloud?.user.family || stored?.family || (profileCookieMatches ? stamped?.family : "") || "",
      city: adminAuthenticated ? "" : cloud?.user.city || stored?.city || (profileCookieMatches ? stamped?.city : "") || "",
      username,
      role,
    },
  });

  res.cookies.set(IDENTITY_COOKIE, encodeIdentity({ username, role, seen: now }), identityCookieOptions());
  if (token && stored && !cloud) res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  if (clearStoredSession) res.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 });
  if (cloud?.accessToken) res.cookies.set(ACCESS_COOKIE, cloud.accessToken, identityCookieOptions());
  if (cloud?.refreshToken) res.cookies.set(REFRESH_COOKIE, cloud.refreshToken, identityCookieOptions());
  const staleProfileSnapshot = Boolean(jar.get(PROFILE_COOKIE) && (!profileCookieMatches || adminAuthenticated));
  const profileAlreadyDurable = Boolean(
    profileCookieMatches &&
    ((cloud?.user.name && cloud.user.family) || (stored?.name && stored.family)),
  );
  if (profileCookieMigrated || staleProfileSnapshot || profileAlreadyDurable) clearProfileCookie(res);
  if (moved) clearBoxCookie(res);
  return markNoStore(res);
}
