import { NextResponse } from "next/server";
import { adminPasswordOk } from "@/lib/account-store";
import { createAdminSessionValue, isSameOriginAdminRequest } from "@/lib/admin-session";
import { ADMIN_COOKIE, IDENTITY_COOKIE, adminCookieOptions, encodeIdentity, identityCookieOptions } from "@/lib/session";

export async function POST(req: Request) {
  if (!isSameOriginAdminRequest(req)) return NextResponse.json({ ok: false }, { status: 403 });
  const declaredLength = Number(req.headers.get("content-length") || 0);
  if (declaredLength > 8_192) return NextResponse.json({ ok: false }, { status: 413 });
  const form = await req.formData().catch(() => null);
  const username = form?.get("username")?.toString().slice(0, 64);
  const password = form?.get("password")?.toString().slice(0, 256);

  if (!adminPasswordOk(username, password)) {
    return NextResponse.json({ ok: false, error: "نام کاربری یا رمز عبور اشتباه است." }, { status: 401 });
  }

  const session = createAdminSessionValue();
  if (!session) {
    return NextResponse.json({ ok: false, error: "ورود امن مدیریت در این محیط تنظیم نشده است." }, { status: 503 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, session, adminCookieOptions());
  res.cookies.set(
    IDENTITY_COOKIE,
    encodeIdentity({ username: "yasin", role: "admin", seen: Date.now() }),
    identityCookieOptions(),
  );
  res.headers.set("Cache-Control", "no-store");
  return res;
}
