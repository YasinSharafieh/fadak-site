import { NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/admin-supabase";
import { isAdminAuthenticated, isSameOriginAdminRequest } from "@/lib/admin-session";

export async function POST(req: Request) {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ ok: false }, { status: 401 });
  if (!isSameOriginAdminRequest(req)) return NextResponse.json({ ok: false }, { status: 403 });
  const declaredLength = Number(req.headers.get("content-length") || 0);
  if (declaredLength > 4_400_000) return NextResponse.json({ ok: false, error: "اندازهٔ درخواست از حد مجاز بیشتر است؛ از نشانی عمومی فایل استفاده کنید." }, { status: 413 });

  const form = await req.formData().catch(() => null);
  const eventId = String(form?.get("event_id") || "");
  const title = String(form?.get("title") || "").trim().slice(0, 180);
  const candidate = form?.get("file");
  const file = candidate instanceof File ? candidate : null;
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(eventId) || !title || !file || file.size === 0) {
    return NextResponse.json({ ok: false, error: "مراسم، عنوان و فایل صوتی لازم است." }, { status: 400 });
  }
  if (file.size > 4_000_000) {
    return NextResponse.json({ ok: false, error: "حداکثر حجم این فرم ۴ مگابایت است؛ برای فایل بزرگ‌تر از نشانی عمومی Storage استفاده کنید." }, { status: 413 });
  }

  const extensions = new Set(["mp3", "m4a", "aac", "wav", "ogg", "oga", "flac"]);
  const rawExtension = file.name.split(".").pop()?.toLowerCase() || "";
  if (!extensions.has(rawExtension) || (file.type && !file.type.startsWith("audio/"))) {
    return NextResponse.json({ ok: false, error: "قالب فایل صوتی پشتیبانی نمی‌شود." }, { status: 400 });
  }

  const db = getAdminSupabase();
  if (!db) return NextResponse.json({ ok: false, error: "دسترسی امن دیتابیس مدیریت تنظیم نشده است." }, { status: 503 });
  const { data: event } = await db.from("events").select("id").eq("id", eventId).maybeSingle();
  if (!event) return NextResponse.json({ ok: false, error: "مراسم انتخاب‌شده پیدا نشد." }, { status: 404 });

  const fileName = `${eventId}/${Date.now()}-${crypto.randomUUID()}.${rawExtension}`;
  const { error: uploadError } = await db.storage.from("audios").upload(fileName, file, {
    upsert: false,
    contentType: file.type || undefined,
  });
  if (uploadError) return NextResponse.json({ ok: false, error: "بارگذاری صوت انجام نشد." }, { status: 500 });

  const { data: urlData } = db.storage.from("audios").getPublicUrl(fileName);
  const { error: insertError } = await db.from("audios").insert({
    event_id: eventId,
    title,
    file_url: urlData.publicUrl,
  });
  if (insertError) {
    // فایل فیزیکی را خودکار حذف نمی‌کنیم؛ حذف فایل نیازمند تأیید جداگانه است.
    return NextResponse.json({ ok: false, error: "فایل بارگذاری شد، اما ثبت اطلاعات صوت انجام نشد؛ فایل برای بررسی باقی مانده است." }, { status: 500 });
  }

  return NextResponse.redirect(new URL("/admin/upload?ok=1", req.url), 303);
}
