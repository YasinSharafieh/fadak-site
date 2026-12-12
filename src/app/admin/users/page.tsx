import Link from "next/link";
import { redirect } from "next/navigation";
import { accountsConfigured, listAccounts } from "@/lib/account-store";
import { isAdminAuthenticated } from "@/lib/admin-session";
import { displayIranMobile } from "@/lib/phone";

export const instant = false;

type Props = { searchParams: Promise<{ ok?: string; error?: string }> };

export default async function AdminUsersPage({ searchParams }: Props) {
  if (!(await isAdminAuthenticated())) redirect("/admin/login");
  const params = await searchParams;
  const users = await listAccounts();
  const configured = accountsConfigured();

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:py-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/admin" className="text-sm text-[#14a3a2] hover:underline">← بازگشت به داشبورد</Link>
          <h1 className="mt-3 text-3xl font-extrabold">کاربران</h1>
        </div>
        <form action="/api/admin/logout" method="post"><button className="rounded-full border border-white/20 px-4 py-2.5 text-sm">خروج</button></form>
      </div>

      {params.ok === "1" && <p role="status" className="mt-5 rounded-xl border border-emerald-500/30 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200">حساب کاربری ساخته شد. کاربر می‌تواند با نام کاربری و رمز وارد شود و بعداً نام و نام خانوادگی‌اش را تکمیل کند.</p>}
      {params.error === "taken" && <p role="alert" className="mt-5 rounded-xl border border-red-500/30 bg-red-950/30 px-4 py-3 text-sm text-red-200">این نام کاربری قبلاً استفاده شده است.</p>}
      {params.error === "config" && <p role="alert" className="mt-5 rounded-xl border border-amber-500/30 bg-amber-950/30 px-4 py-3 text-sm text-amber-100">کلید امن سمت سرور Supabase تنظیم نشده است؛ حساب واقعی در این محیط ساخته نشد.</p>}
      {params.error === "invalid" && <p role="alert" className="mt-5 rounded-xl border border-red-500/30 bg-red-950/30 px-4 py-3 text-sm text-red-200">اطلاعات حساب معتبر نیست یا ساخت حساب در Supabase کامل نشد.</p>}

      <section className="mt-7 rounded-3xl border border-white/10 bg-[#141414] p-5 sm:p-7">
        <h2 className="text-xl font-extrabold">ساخت حساب بدون ایمیل</h2>
        <p className="mt-2 text-sm leading-7 text-white/60">این فرم فقط از پنل مدیریت قابل استفاده است. حساب به Supabase Auth و ذخیره‌سازی خصوصی متصل می‌شود؛ ایمیل خالی می‌ماند و کاربر می‌تواند بعداً نام و نام خانوادگی را وارد کند.</p>
        {!configured && <p role="alert" className="mt-4 rounded-xl border border-amber-500/30 bg-amber-950/30 px-4 py-3 text-sm leading-7 text-amber-100">برای ساخت حساب واقعی، SUPABASE_SERVICE_ROLE_KEY یا SUPABASE_SECRET_KEY باید فقط در تنظیمات امن سرور قرار داشته باشد.</p>}
        <form action="/api/admin/users" method="post" className="mt-5 grid gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="new-username" className="mb-1 block text-sm font-bold">نام کاربری *</label>
            <input id="new-username" name="username" required maxLength={32} autoComplete="off" defaultValue="rahim" dir="ltr" className="w-full rounded-xl border border-[#0e7c7b]/40 bg-black/30 px-4 py-3 text-white" />
          </div>
          <div>
            <label htmlFor="new-password" className="mb-1 block text-sm font-bold">رمز عبور *</label>
            <input id="new-password" name="password" type="password" required minLength={6} maxLength={72} autoComplete="new-password" dir="ltr" className="w-full rounded-xl border border-[#0e7c7b]/40 bg-black/30 px-4 py-3 text-white" />
            <p className="mt-1 text-xs text-white/45">برای حساب‌های مدیریت‌ساخته‌شده حداقل ۶ نویسه؛ ثبت‌نام عمومی همچنان سیاست جداگانه دارد.</p>
          </div>
          <div>
            <label htmlFor="new-name" className="mb-1 block text-sm font-bold">نام (اختیاری)</label>
            <input id="new-name" name="name" maxLength={40} className="w-full rounded-xl border border-[#0e7c7b]/40 bg-black/30 px-4 py-3 text-white" />
          </div>
          <div>
            <label htmlFor="new-family" className="mb-1 block text-sm font-bold">نام خانوادگی (اختیاری)</label>
            <input id="new-family" name="family" maxLength={40} className="w-full rounded-xl border border-[#0e7c7b]/40 bg-black/30 px-4 py-3 text-white" />
          </div>
          <div className="md:col-span-2">
            <button disabled={!configured} className="btn-green min-h-11 w-full rounded-xl px-6 py-2 font-bold disabled:cursor-not-allowed disabled:opacity-50">ساخت حساب عادی</button>
          </div>
        </form>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-extrabold">حساب‌های موجود ({users.length})</h2>
        <div className="mt-4 overflow-x-auto rounded-3xl border border-white/10">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-[#111] text-white/70">
              <tr>
                <th className="px-4 py-3 text-right">نام کاربری</th>
                <th className="px-4 py-3 text-right">نام</th>
                <th className="px-4 py-3 text-right">ایمیل</th>
                <th className="px-4 py-3 text-right">موبایل</th>
                <th className="px-4 py-3 text-right">شهر</th>
                <th className="px-4 py-3 text-right">لایک</th>
                <th className="px-4 py-3 text-right">علاقه‌مندی</th>
              </tr>
            </thead>
            <tbody>
              {users.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-white/50">{configured ? "هنوز کاربری ثبت‌نام نکرده." : "فهرست کاربران تا تنظیم کلید امن سرور در دسترس نیست."}</td></tr>
              )}
              {users.map((user) => (
                <tr key={user.id} className="border-t border-white/10">
                  <td className="px-4 py-3">{user.username || "—"}</td>
                  <td className="px-4 py-3">{user.name || "—"}</td>
                  <td className="px-4 py-3 text-xs" dir="ltr">{user.email || "—"}</td>
                  <td className="px-4 py-3" dir="ltr">{user.phone ? displayIranMobile(user.phone) : "—"}</td>
                  <td className="px-4 py-3">{user.city || "—"}</td>
                  <td className="px-4 py-3">{user.likes}</td>
                  <td className="px-4 py-3">{user.saves}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
