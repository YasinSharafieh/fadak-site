import { NextResponse } from "next/server";
import { accountsConfigured } from "@/lib/account-store";
import { emailSignupEnabled, sendEmailOtp } from "@/lib/email-otp";
import { isSameOriginRequest, markNoStore, readJsonObject } from "@/lib/account-request";

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) return markNoStore(NextResponse.json({ ok: false }, { status: 403 }));
  const parsed = await readJsonObject(req, 2_048);
  if (!parsed.ok) return markNoStore(NextResponse.json({ ok: false }, { status: parsed.status }));
  if (!accountsConfigured()) {
    return markNoStore(NextResponse.json({ ok: false, error: "ثبت‌نام ایمیلی در این محیط به تنظیم امن حساب‌ها نیاز دارد." }, { status: 503 }));
  }
  if (!emailSignupEnabled()) {
    return markNoStore(NextResponse.json({ ok: false, error: "ثبت‌نام عمومی تا راه‌اندازی سرویس ایمیل فعال نیست." }, { status: 503 }));
  }

  const email = typeof parsed.value.email === "string" ? parsed.value.email : "";
  const result = await sendEmailOtp(email);
  return markNoStore(NextResponse.json(result, { status: result.ok ? 200 : 400 }));
}
