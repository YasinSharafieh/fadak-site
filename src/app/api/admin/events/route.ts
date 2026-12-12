import { NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/admin-supabase";
import { isAdminAuthenticated, isSameOriginAdminRequest } from "@/lib/admin-session";
import { englishCeremonySlug } from "@/lib/ceremony";

export async function POST(req: Request) {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ ok: false }, { status: 401 });
  if (!isSameOriginAdminRequest(req)) return NextResponse.json({ ok: false }, { status: 403 });
  const declaredLength = Number(req.headers.get("content-length") || 0);
  if (declaredLength > 32_000) return NextResponse.json({ ok: false }, { status: 413 });

  const form = await req.formData().catch(() => null);
  const title = String(form?.get("title") || "").trim().slice(0, 180);
  const dateFa = String(form?.get("date_fa") || "").trim().slice(0, 120);
  const speaker = String(form?.get("speaker") || "").trim().slice(0, 160);
  const maddah = String(form?.get("maddah") || "کربلایی حسین طاهری").trim().slice(0, 160);
  const statusRaw = String(form?.get("status") || "past");
  const description = String(form?.get("description") || "").trim().slice(0, 5000);

  if (!title || !dateFa) {
    return NextResponse.json({ ok: false, error: "عنوان و تاریخ مراسم لازم است." }, { status: 400 });
  }
  if (statusRaw !== "upcoming" && statusRaw !== "past") {
    return NextResponse.json({ ok: false, error: "وضعیت مراسم معتبر نیست." }, { status: 400 });
  }

  const db = getAdminSupabase();
  if (!db) return NextResponse.json({ ok: false, error: "دسترسی امن دیتابیس مدیریت تنظیم نشده است." }, { status: 503 });

  const { error } = await db.from("events").insert({
    title,
    slug: englishCeremonySlug(dateFa),
    date_fa: dateFa,
    speaker,
    maddah,
    status: statusRaw,
    description,
  });

  if (error) return NextResponse.json({ ok: false, error: "ثبت مراسم انجام نشد." }, { status: 500 });
  return NextResponse.redirect(new URL("/admin/events?ok=1", req.url), 303);
}
