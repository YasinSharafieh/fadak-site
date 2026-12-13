import "server-only";
import type { NextResponse } from "next/server";
import { BOX_COOKIE } from "@/lib/engage-box";
import {
  ACCESS_COOKIE,
  ADMIN_COOKIE,
  IDENTITY_COOKIE,
  PROFILE_COOKIE,
  REFRESH_COOKIE,
  SESSION_COOKIE,
  adminCookieOptions,
  identityCookieOptions,
  sessionCookieOptions,
} from "@/lib/session";

function expired<T extends { maxAge: number }>(options: T) {
  return { ...options, maxAge: 0 };
}

export function clearAccountAuthCookies(response: NextResponse, includeBox = false) {
  response.cookies.set(SESSION_COOKIE, "", expired(sessionCookieOptions()));
  response.cookies.set(IDENTITY_COOKIE, "", expired(identityCookieOptions()));
  response.cookies.set(PROFILE_COOKIE, "", expired(identityCookieOptions()));
  response.cookies.set(ACCESS_COOKIE, "", expired(identityCookieOptions()));
  response.cookies.set(REFRESH_COOKIE, "", expired(identityCookieOptions()));
  response.cookies.set(ADMIN_COOKIE, "", expired(adminCookieOptions()));
  if (includeBox) response.cookies.set(BOX_COOKIE, "", expired(identityCookieOptions()));
  return response;
}

export function clearProfileCookie(response: NextResponse) {
  response.cookies.set(PROFILE_COOKIE, "", expired(identityCookieOptions()));
  return response;
}

export function clearBoxCookie(response: NextResponse) {
  response.cookies.set(BOX_COOKIE, "", expired(identityCookieOptions()));
  return response;
}
