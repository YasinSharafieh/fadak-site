"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import ThemeImage from "@/components/ThemeImage";
import FadakIcon from "@/components/FadakIcon";
import { safeInternalHref } from "@/lib/account-safety.mjs";

function safeNext() {
  const next = new URLSearchParams(window.location.search).get("next");
  if (!next) return "";
  const safe = safeInternalHref(next);
  return safe === "/" && next !== "/" ? "" : safe;
}

export default function SignupPage() {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "code" | "account">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [ticket, setTicket] = useState("");
  const [name, setName] = useState("");
  const [family, setFamily] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/send-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(data.error || "ارسال کد انجام نشد.");
        return;
      }
      setStep("code");
    } catch {
      setError("ارتباط برقرار نشد. کمی بعد دوباره تلاش کنید.");
    } finally {
      setLoading(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(data.error || "کد تایید معتبر نیست.");
        return;
      }
      setTicket(data.ticket || "");
      setStep("account");
    } catch {
      setError("ارتباط برقرار نشد. کمی بعد دوباره تلاش کنید.");
    } finally {
      setLoading(false);
    }
  }

  async function register(e: React.FormEvent) {
    e.preventDefault();
    if (password !== again) {
      setError("رمز عبور یکسان نیست.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket, name, family, username, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(data.error || "ثبت‌نام انجام نشد.");
        return;
      }
      router.push(safeNext() || "/account");
    } catch {
      setError("ارتباط برقرار نشد. کمی بعد دوباره تلاش کنید.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative overflow-hidden">
      <div className="islamic-pattern-dark absolute inset-0 opacity-70" />
      <div className="relative mx-auto flex min-h-[70vh] max-w-md items-center px-4 py-16">
        <div data-motion="lift" className="auth-card w-full rounded-3xl border border-[#c9a227]/40 bg-[#1a1a1a] p-7 shadow-2xl">
          <div className="flex items-center justify-center gap-3">
            <ThemeImage darkSrc="/brand/fadak-mark.png" lightSrc="/brand/fadak-mark.png" alt="" className="h-14 w-14 object-contain" />
            <div>
              <p className="text-xs text-[#c9a227]">هیأت فدائیان حضرت زهرا (س)</p>
              <h1 className="auth-title"><FadakIcon name="account" size={19} />ثبت‌نام</h1>
            </div>
          </div>

          {step === "email" && (
            <form onSubmit={sendCode} className="mt-6 space-y-4">
              <label className="block text-sm font-bold text-white" htmlFor="email">نشانی ایمیل</label>
              <input
                id="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                dir="ltr"
                className="w-full rounded-2xl border border-white/15 bg-black/40 px-4 py-3 text-center text-base text-white"
                required
              />
              <p className="text-xs leading-6 text-white/55">ارسال کد در حالت آزمایشی از طریق Supabase انجام می‌شود؛ ثبت‌نام عمومی تا تنظیم سرویس ایمیل و فعال‌سازی این محیط باز نخواهد شد.</p>
              {error && <p role="alert" className="rounded-xl bg-red-950/60 px-3 py-2 text-sm text-red-200">{error}</p>}
              <button disabled={loading} className="btn-green w-full rounded-full py-3 disabled:opacity-60">{loading ? "در حال ارسال..." : "دریافت کد ایمیل"}</button>
            </form>
          )}

          {step === "code" && (
            <form onSubmit={verify} className="mt-6 space-y-4">
              <p className="text-center text-sm leading-6 text-white/70" dir="ltr">{email}</p>
              <label className="block text-sm font-bold text-white" htmlFor="code">کد تایید ایمیل</label>
              <input
                id="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 8))}
                className="w-full rounded-2xl border border-[#c9a227]/40 bg-black/40 px-4 py-3 text-center text-2xl tracking-[0.4em] text-white"
                required
              />
              {error && <p role="alert" className="rounded-xl bg-red-950/60 px-3 py-2 text-sm text-red-200">{error}</p>}
              <button disabled={loading} className="btn-gold w-full rounded-full py-3 disabled:opacity-60">{loading ? "در حال بررسی..." : "تایید کد"}</button>
              <button type="button" onClick={() => { setStep("email"); setError(""); setCode(""); }} className="w-full py-1 text-sm text-[#14a3a2]">ویرایش ایمیل</button>
            </form>
          )}

          {step === "account" && (
            <form onSubmit={register} className="mt-6 space-y-4">
              <label className="block text-sm font-bold text-white" htmlFor="name">نام</label>
              <input
                id="name"
                autoComplete="given-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-2xl border border-white/15 bg-black/40 px-4 py-3 text-white"
                required
              />
              <label className="block text-sm font-bold text-white" htmlFor="family">نام خانوادگی</label>
              <input
                id="family"
                autoComplete="family-name"
                value={family}
                onChange={(e) => setFamily(e.target.value)}
                className="w-full rounded-2xl border border-white/15 bg-black/40 px-4 py-3 text-white"
                required
              />
              <label className="block text-sm font-bold text-white" htmlFor="username">نام کاربری</label>
              <input
                id="username"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-2xl border border-white/15 bg-black/40 px-4 py-3 text-white"
                required
              />
              <p className="text-xs text-white/50">برای ورودهای بعدی است و بالای سایت با همین نام دیده می‌شود. نام کاربری تکراری پذیرفته نمی‌شود.</p>
              <label className="block text-sm font-bold text-white" htmlFor="password">رمز عبور</label>
              <input
                id="password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-2xl border border-white/15 bg-black/40 px-4 py-3 text-white"
                required
              />
              <label className="block text-sm font-bold text-white" htmlFor="again">تکرار رمز عبور</label>
              <input
                id="again"
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
                value={again}
                onChange={(e) => setAgain(e.target.value)}
                className="w-full rounded-2xl border border-white/15 bg-black/40 px-4 py-3 text-white"
                required
              />
              {error && <p role="alert" className="rounded-xl bg-red-950/60 px-3 py-2 text-sm text-red-200">{error}</p>}
              <button disabled={loading} className="btn-green w-full rounded-full py-3 disabled:opacity-60">{loading ? "در حال ساخت..." : "ثبت‌نام"}</button>
            </form>
          )}

          <p className="mt-5 text-center text-sm text-white/70">
            <Link href="/login" className="font-bold text-[#c9a227] hover:underline">ورود</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
