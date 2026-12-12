import { redirect } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { getAdminSupabase } from "@/lib/admin-supabase";
import { comparePersianDates } from "@/lib/jalali";
import { isAdminAuthenticated } from "@/lib/admin-session";

export const instant = false;

type UploadEvent = { id: string; title: string; date_fa?: string };

export default async function AdminUploadPage() {
  if (!(await isAdminAuthenticated())) redirect("/admin/login");

  let events: UploadEvent[] = [];
  const db = getAdminSupabase() || supabase;
  if (db) {
    const { data } = await db.from("events").select("id,title,date_fa").order("created_at", { ascending: false });
    events = [...((data || []) as UploadEvent[])].sort((a, b) => comparePersianDates(a.date_fa || "", b.date_fa || ""));
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-2xl font-extrabold text-white">آپلود صوت مراسم</h1>
      <p className="mt-2 text-sm leading-7 text-white/70">صوت را انتخاب کنید، مراسم را مشخص کنید و عنوان را بنویسید. سقف حجم این فرم ۴ مگابایت است؛ فایل بزرگ‌تر را در Storage بارگذاری کنید و پیوندش را از بخش مدیریت صوت‌ها ثبت کنید.</p>

      <form action="/api/admin/upload-audio" method="POST" encType="multipart/form-data" className="gold-frame mt-6 rounded-3xl bg-[#1a1a1a] p-6 space-y-4">
        <div>
          <label className="mb-1 block text-sm font-bold">مراسم</label>
          <select name="event_id" required className="w-full rounded-xl border border-[#0e7c7b]/40 px-4 py-3">
            {events.map((e) => (
              <option key={e.id} value={e.id}>{e.title} — {e.date_fa}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-bold">عنوان صوت</label>
          <input name="title" required className="w-full rounded-xl border border-[#0e7c7b]/40 px-4 py-3" placeholder="مثلاً: شور | یوحنا" />
        </div>
        <div>
          <label className="mb-1 block text-sm font-bold">فایل صوتی</label>
          <input name="file" type="file" accept="audio/*" required className="w-full rounded-xl border border-[#0e7c7b]/40 px-4 py-3" />
        </div>
        <button className="w-full rounded-xl bg-[#0b3d2e] py-3 font-bold text-[#F7F3E8]">آپلود صوت</button>
      </form>

      <div className="mt-8 flex gap-4">
        <Link href="/admin" className="text-sm text-[#14a3a2]">← بازگشت به پنل</Link>
        <Link href="/archive" className="text-sm text-[#14a3a2]">مشاهده آرشیو</Link>
      </div>
    </div>
  );
}
