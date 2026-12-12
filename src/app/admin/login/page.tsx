"use client";

import { useState } from "react";

export default function AdminLoginPage() {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const form = new FormData(e.currentTarget);
      const res = await fetch("/api/admin/login", { method: "POST", body: form, cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        window.location.href = "/admin";
        return;
      }
      setError(data.error || "نام کاربری یا رمز عبور اشتباه است.");
    } catch {
      setError("ارتباط برقرار نشد. کمی بعد دوباره تلاش کنید.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-20">
      <div className="gold-frame rounded-3xl bg-[#1a1a1a] p-8">
        <h1 className="text-center text-2xl font-extrabold text-white">ورود به پنل مدیریت</h1>
        <p className="mt-2 text-center text-sm text-white/70">هیأت فدائیان حضرت زهرا (س)</p>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="admin-username" className="mb-1 block text-sm font-bold">نام کاربری</label>
            <input id="admin-username" name="username" autoComplete="username" required className="w-full rounded-xl border border-[#0e7c7b]/40 px-4 py-3" placeholder="نام کاربری" />
          </div>
          <div>
            <label htmlFor="admin-password" className="mb-1 block text-sm font-bold">رمز عبور</label>
            <input id="admin-password" name="password" type="password" autoComplete="current-password" required className="w-full rounded-xl border border-[#0e7c7b]/40 px-4 py-3" placeholder="رمز عبور" />
          </div>
          {error && <p role="alert" className="rounded-xl bg-red-950/60 px-4 py-2 text-sm text-red-200">{error}</p>}
          <button disabled={loading} className="w-full rounded-xl bg-[#0b3d2e] py-3 font-bold text-[#F7F3E8] disabled:opacity-50">
            {loading ? "در حال ورود..." : "ورود"}
          </button>
        </form>
      </div>
    </div>
  );
}
