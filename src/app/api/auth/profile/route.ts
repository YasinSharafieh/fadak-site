import { connection } from "next/server";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { cloudFromCookies, saveCloudProfile } from "@/lib/account-auth";
import { cleanLabel, updateProfile } from "@/lib/account-store";
import { signedInAccount } from "@/lib/current-account";
import { ACCESS_COOKIE, PROFILE_COOKIE, REFRESH_COOKIE, encodeSavedProfile, identityCookieOptions } from "@/lib/session";
import { isSameOriginRequest, markNoStore, readJsonObject } from "@/lib/account-request";

export async function POST(req: Request) {
  await connection();
  if (!isSameOriginRequest(req)) return markNoStore(NextResponse.json({ ok: false }, { status: 403 }));

  const jar = await cookies();
  const [cloud, stored] = await Promise.all([
    cloudFromCookies(jar.get(ACCESS_COOKIE)?.value, jar.get(REFRESH_COOKIE)?.value),
    signedInAccount(req.headers.get("cookie")),
  ]);
  if (!cloud && !stored) {
    return markNoStore(NextResponse.json({ ok: false, error: "وارد حساب شوید." }, { status: 401 }));
  }

  const parsed = await readJsonObject(req, 4_096);
  if (!parsed.ok) return markNoStore(NextResponse.json({ ok: false }, { status: parsed.status }));
  const name = cleanLabel(typeof parsed.value.name === "string" ? parsed.value.name : "", 40);
  const family = cleanLabel(typeof parsed.value.family === "string" ? parsed.value.family : "", 40);
  if (!name || !family) {
    return markNoStore(NextResponse.json({ ok: false, error: "نام و نام خانوادگی را کامل وارد کنید." }, { status: 400 }));
  }

  const savedCloud = cloud ? await saveCloudProfile(cloud, name, family) : null;
  if (cloud && !savedCloud) {
    return markNoStore(NextResponse.json({ ok: false, error: "ذخیره انجام نشد؛ کمی بعد دوباره تلاش کنید." }, { status: 503 }));
  }

  const storedId = cloud?.user.id || stored?.id || "";
  let storedProfile: Awaited<ReturnType<typeof updateProfile>> | null = null;
  if (storedId) {
    try {
      storedProfile = await updateProfile(storedId, { name, family });
    } catch {
      storedProfile = null;
    }
  }
  if (!savedCloud && !storedProfile?.ok) {
    return markNoStore(NextResponse.json({ ok: false, error: "ذخیره انجام نشد؛ دوباره وارد شوید و تلاش کنید." }, { status: 503 }));
  }

  const saved = savedCloud?.user || storedProfile?.user || {
    id: storedId,
    email: stored?.email || "",
    phone: stored?.phone || "",
    name,
    family,
    city: stored?.city || "",
    username: cloud?.user.username || stored?.username || "",
    role: "user" as const,
  };
  const res = NextResponse.json({ ok: true, user: { ...saved, name, family }, durable: true });
  res.cookies.set(
    PROFILE_COOKIE,
    encodeSavedProfile({ name, family, city: saved.city || "", id: saved.id, username: saved.username }),
    identityCookieOptions(),
  );
  if (savedCloud?.accessToken) res.cookies.set(ACCESS_COOKIE, savedCloud.accessToken, identityCookieOptions());
  if (savedCloud?.refreshToken) res.cookies.set(REFRESH_COOKIE, savedCloud.refreshToken, identityCookieOptions());
  return markNoStore(res);
}
