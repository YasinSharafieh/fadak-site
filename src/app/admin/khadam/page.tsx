import { redirect } from "next/navigation";
import Link from "next/link";
import { getAdminSupabase } from "@/lib/admin-supabase";
import { isAdminAuthenticated } from "@/lib/admin-session";

export const instant = false;

type KhadamRequest = {
  id: string;
  name?: string;
  full_name?: string;
  phone?: string;
  mobile?: string;
  email?: string;
  skills?: string;
  portfolio?: string;
  availability?: string;
  message?: string;
  created_at?: string;
};

export default async function AdminKhadamPage() {
  if (!(await isAdminAuthenticated())) redirect("/admin/login");

  let requests: KhadamRequest[] = [];
  const db = getAdminSupabase();
  if (db) {
    const { data } = await db.from("khadam_requests").select("*").order("created_at", { ascending: false });
    requests = (data || []) as KhadamRequest[];
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 animate-fade-in">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-extrabold text-white">درخواست‌های خادم</h1>
        <Link href="/admin" className="text-sm text-[#14a3a2] hover:underline">← بازگشت به داشبورد</Link>
      </div>

      <div className="mt-8 space-y-4">
        {requests.length === 0 ? (
          <div className="gold-frame rounded-2xl bg-[#1a1a1a] p-8 text-center">
            <div className="text-4xl">🤝</div>
            <p className="mt-3 font-bold">درخواستی ثبت نشده</p>
            <p className="mt-1 text-sm text-white/70/70">وقتی کسی برای خادم شدن ثبت‌نام کند، اینجا نمایش داده می‌شود.</p>
          </div>
        ) : (
          requests.map((req) => (
            <div key={req.id} className="gold-frame rounded-2xl bg-[#1a1a1a] p-6">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-lg font-extrabold">{req.name || req.full_name || "درخواست خادم"}</h3>
                  <p className="mt-1 text-sm text-white/70/70">📱 {req.phone || req.mobile || "—"} {req.email && `• 📧 ${req.email}`}</p>
                </div>
                <span className="rounded-full bg-[#111111] px-3 py-1 text-xs">{req.created_at ? new Date(req.created_at).toLocaleDateString("fa-IR") : "—"}</span>
              </div>

              {req.skills && (
                <div className="mt-3">
                  <span className="text-sm font-bold">مهارت‌ها:</span>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {req.skills.split(", ").map((s: string) => (
                      <span key={s} className="rounded-full bg-[#0b3d2e] px-3 py-1 text-xs text-white">{s}</span>
                    ))}
                  </div>
                </div>
              )}

              {req.portfolio && (
                <p className="mt-3 text-sm"><span className="font-bold">سابقه:</span> {req.portfolio}</p>
              )}

              {req.availability && (
                <p className="mt-1 text-sm"><span className="font-bold">دسترس‌پذیری:</span> {req.availability}</p>
              )}

              {req.message && (
                <p className="mt-3 rounded-xl bg-[#111111] p-3 text-sm">{req.message}</p>
              )}

              <div className="mt-4 flex gap-2">
                <a href={`tel:${req.phone || req.mobile || ""}`} className="rounded-full bg-[#0b3d2e] px-4 py-2 text-sm text-white">📞 تماس</a>
                {req.email && <a href={`mailto:${req.email}`} className="rounded-full border px-4 py-2 text-sm">📧 ایمیل</a>}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
