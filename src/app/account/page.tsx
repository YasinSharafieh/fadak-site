"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { rememberEngage } from "@/components/EngageBar";
import SectionSkeleton from "@/components/SectionSkeleton";
import { displayIranMobile } from "@/lib/phone";

type User = {
  id: string;
  email: string;
  phone: string;
  name: string;
  family: string;
  city: string;
  username: string;
  role: "user" | "admin";
};
type Saved = { key: string; title: string; href: string; thumb?: string };

export default function AccountPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [items, setItems] = useState<Saved[]>([]);
  const [name, setName] = useState("");
  const [family, setFamily] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [loading, setLoading] = useState(true);
  const [durable, setDurable] = useState(true);
  const applyUser = useCallback((next: User) => {
    setUser(next);
    setName(next.name || "");
    setFamily(next.family || "");
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const me = await fetch("/api/auth/me", { cache: "no-store" });
        const who = await me.json();
        if (!me.ok || !who.user) {
          router.replace("/login?next=/account");
          return;
        }
        if (!active) return;
        applyUser(who.user);
        setDurable(who.durable !== false);
        const res = await fetch("/api/account/favorites", { cache: "no-store" });
        if (res.status === 401) {
          router.replace("/login?next=/account");
          return;
        }
        if (res.ok) {
          const data = await res.json();
          if (data.user?.id) {
            applyUser({
              ...data.user,
              name: data.user.name || who.user.name || "",
              family: data.user.family || who.user.family || "",
              city: data.user.city || who.user.city || "",
            });
          }
          setItems(Array.isArray(data.items) ? data.items : []);
        } else {
          setNotice("علاقه‌مندی‌ها بارگذاری نشدند؛ دوباره تلاش کنید.");
        }
      } catch {
        if (active) router.replace("/login?next=/account");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [applyUser, router]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice("");
    try {
      const res = await fetch("/api/auth/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, family }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.user?.name || !data.user?.family) {
        setNotice(data.error || "ذخیره انجام نشد.");
        return;
      }
      applyUser(data.user);
    } catch {
      setNotice("ارتباط برقرار نشد؛ اطلاعات هنوز ذخیره نشده‌اند.");
    } finally {
      setSaving(false);
    }
  }

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    setNotice("");
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) {
        setNotice("خروج انجام نشد؛ دوباره تلاش کنید.");
        return;
      }
      router.replace("/");
    } catch {
      setNotice("ارتباط برقرار نشد؛ خروج از حساب تایید نشد.");
    } finally {
      setLoggingOut(false);
    }
  }

  async function removeItem(key: string) {
    const previous = items;
    setNotice("");
    setItems((list) => list.filter((item) => item.key !== key));
    try {
      const res = await fetch(`/api/account/favorites?key=${encodeURIComponent(key)}`, { method: "DELETE" });
      if (!res.ok) {
        setItems(previous);
        setNotice("حذف انجام نشد؛ دوباره تلاش کنید.");
        return;
      }
      const data = await res.json();
      if (Array.isArray(data.items)) setItems(data.items);
      const [type, id] = key.split(":");
      if (type && id && user?.id) rememberEngage(type, id, { saved: false }, user.id);
    } catch {
      setItems(previous);
      setNotice("ارتباط برقرار نشد؛ علاقه‌مندی شما همچنان ذخیره است.");
    }
  }

  async function reenter() {
    if (loggingOut) return;
    setLoggingOut(true);
    setNotice("");
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) {
        setNotice("خروج امن انجام نشد؛ دوباره تلاش کنید.");
        return;
      }
      router.replace("/login?next=/account");
    } catch {
      setNotice("ارتباط برقرار نشد؛ خروج از حساب تایید نشد.");
    } finally {
      setLoggingOut(false);
    }
  }

  if (loading) return <SectionSkeleton kind="account" />;
  if (!user) return null;

  const fullName = [user.name, user.family].filter(Boolean).join(" ");
  const profileReady = Boolean(user.name && user.family);
  const videos = items.filter((item) => item.key.startsWith("video:"));
  const reels = items.filter((item) => item.key.startsWith("reel:"));
  const audios = items.filter((item) => item.key.startsWith("audio:"));
  const poems = items.filter((item) => item.key.startsWith("poem:"));
  const rest = items.filter((item) => !videos.includes(item) && !audios.includes(item) && !reels.includes(item) && !poems.includes(item));

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-[#c9a227]">حساب کاربری</p>
          <h1 className="mt-1 text-3xl font-extrabold">{fullName || user.username || "کاربر فدک"}</h1>
          {fullName && user.username && <p className="mt-1 text-sm text-white/60">{user.username}</p>}
          {user.email && <p className="mt-1 text-sm text-white/60" dir="ltr">{user.email}</p>}
          {user.phone && <p className="mt-1 text-sm text-white/60" dir="ltr">{displayIranMobile(user.phone)}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {user.role === "admin" && <Link href="/admin" className="rounded-full border border-[#c9a227]/50 px-4 py-2 text-sm text-[#c9a227]">مدیریت</Link>}
          <button disabled={loggingOut} onClick={logout} className="rounded-full border border-white/15 px-4 py-2 text-sm hover:border-red-400 hover:text-red-300 disabled:opacity-50">{loggingOut ? "در حال خروج..." : "خروج"}</button>
        </div>
      </div>
      {notice && <p role="alert" className="mt-4 rounded-2xl border border-red-400/30 bg-red-950/20 p-3 text-sm text-red-200">{notice}</p>}

      <section data-motion="rise" className="mt-8 rounded-3xl border border-[#c9a227]/30 bg-[#111] p-6">
        <h2 className="text-lg font-extrabold">اطلاعات من</h2>
        {!durable ? (
          <div className="mt-4">
            <p className="text-sm leading-7 text-white/75">برای اینکه نام، لایک و ذخیره‌ها روی همین حساب بمانند و با خروج نپرند، یک بار دوباره وارد شوید.</p>
            <button type="button" disabled={loggingOut} onClick={reenter} className="btn-green mt-4 rounded-full px-6 py-2.5 text-sm disabled:opacity-50">{loggingOut ? "در حال خروج..." : "ورود دوباره"}</button>
          </div>
        ) : profileReady ? (
          <dl className="mt-4 grid gap-3 sm:grid-cols-2">
            <Info label="نام" value={user.name} />
            <Info label="نام خانوادگی" value={user.family} />
            <Info label="نام کاربری" value={user.username} />
          </dl>
        ) : (
          <form onSubmit={saveProfile} className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              نام
              <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2.5" required />
            </label>
            <label className="block text-sm">
              نام خانوادگی
              <input value={family} onChange={(e) => setFamily(e.target.value)} className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2.5" required />
            </label>
            <div className="sm:col-span-2">
              <button disabled={saving} className="btn-green rounded-full px-6 py-2.5 text-sm">{saving ? "در حال ذخیره..." : "ذخیره اطلاعات"}</button>
            </div>
          </form>
        )}
      </section>

      <section data-motion="fade" className="mt-8">
        <h2 className="text-lg font-extrabold">علاقه‌مندی‌ها</h2>
        <p className="mt-1 text-sm text-white/55">ویدیوها، ریلزها، صوت‌ها و شعرهایی که ذخیره کرده‌اید.</p>
        {items.length === 0 && <p className="mt-4 rounded-2xl bg-[#1a1a1a] p-5 text-sm text-white/60">هنوز چیزی ذخیره نکرده‌اید.</p>}
        {reels.length > 0 && <SavedList title="ریلزها" items={reels} onRemove={removeItem} portrait />}
        {videos.length > 0 && <SavedList title="ویدیوها" items={videos} onRemove={removeItem} />}
        {audios.length > 0 && <SavedList title="صوت‌ها" items={audios} onRemove={removeItem} />}
        {poems.length > 0 && <SavedList title="اشعار" items={poems} onRemove={removeItem} mark="ش" />}
        {rest.length > 0 && <SavedList title="سایر" items={rest} onRemove={removeItem} />}
      </section>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-black/30 px-4 py-3">
      <dt className="text-xs text-[#c9a227]">{label}</dt>
      <dd className="mt-1 font-bold">{value || "ثبت نشده"}</dd>
    </div>
  );
}

function SavedList({ title, items, onRemove, portrait = false, mark = "♪" }: { title: string; items: Saved[]; onRemove: (key: string) => void; portrait?: boolean; mark?: string }) {
  return (
    <div className="mt-4">
      <h3 className="text-sm font-bold text-[#14a3a2]">{title}</h3>
      <div className="mt-2 space-y-2">
        {items.map((item) => (
          <div key={item.key} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#1a1a1a] p-3">
            <Link href={item.href || "/"} className="flex min-w-0 flex-1 items-center gap-3 hover:text-[#e8c766]">
              {item.thumb ? <img src={item.thumb} alt="" className={portrait ? "h-16 w-11 rounded-lg object-cover" : "h-12 w-16 rounded-lg object-cover"} /> : <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-[#0b3d2e] text-sm font-bold text-white">{mark}</span>}
              <span className="min-w-0 flex-1 truncate font-bold">{item.title}</span>
            </Link>
            <button
              type="button"
              onClick={() => onRemove(item.key)}
              className="shrink-0 rounded-full border border-white/15 px-3 py-1.5 text-xs hover:border-red-400 hover:text-red-300"
            >
              حذف از علاقه‌مندی
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
