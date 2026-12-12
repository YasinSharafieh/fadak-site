import { NextResponse } from "next/server";
import { accountsConfigured } from "@/lib/account-store";
import { sendEmailOtp } from "@/lib/email-otp";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (!accountsConfigured()) {
    return NextResponse.json({ ok: false, error: "ثبت‌نام ایمیلی در این محیط به تنظیم امن حساب‌ها نیاز دارد." }, { status: 503 });
  }
  const result = await sendEmailOtp(String(body.email || ""));
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
