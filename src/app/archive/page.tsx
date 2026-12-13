"use client";

import { useEffect, useState } from "react";
import SectionSkeleton from "@/components/SectionSkeleton";
import { supabase } from "@/lib/supabase";
import { ceremonyStatusForDate, comparePersianDates } from "@/lib/jalali";
import { useTehranNow } from "@/lib/useTehranNow";
import { ceremonyCardTitle, coverByEvent, shortPersianDate } from "@/lib/ceremony";
import CeremonyCard from "@/components/CeremonyCard";
import FadakIcon from "@/components/FadakIcon";
import PageHeading from "@/components/PageHeading";

type Event = {
  id: string;
  title: string;
  slug: string;
  date_fa: string;
  maddah?: string;
  status: string;
  poster_url?: string | null;
  created_at: string;
};

export default function ArchivePage() {
  const [events, setEvents] = useState<Event[]>([]);
  const [covers, setCovers] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const tehranNow = useTehranNow();

  useEffect(() => {
    async function load() {
      if (supabase) {
        const [ev, ph] = await Promise.all([
          supabase.from("events").select("*").order("created_at", { ascending: false }),
          supabase.from("photos").select("event_id,url,caption,created_at").order("created_at", { ascending: true }),
        ]);
        const rows = [...(ev.data || [])].sort((a, b) => comparePersianDates(a.date_fa || "", b.date_fa || ""));
        setEvents(rows);
        setCovers(coverByEvent(ph.data || []));
      }
      setLoading(false);
    }
    load();
  }, []);

  const filtered = events.filter((e) => {
    const effectiveStatus = tehranNow ? ceremonyStatusForDate(e.date_fa || "", tehranNow) : null;
    const matchFilter = filter === "all" || (effectiveStatus || e.status) === filter;
    const matchSearch = !search ||
      e.title.includes(search) ||
      (e.maddah && e.maddah.includes(search)) ||
      (e.date_fa || "").includes(search);
    return matchFilter && matchSearch;
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 animate-fade-in">
      <PageHeading
        icon="archive"
        kicker="کتابخانهٔ فدک"
        title="آرشیو مراسم‌ها"
        description="مجلس‌های برگزارشده را پیدا کنید؛ هر مراسم، آلبومی زنده و مستقل دارد."
      />

      <div className="page-filter-bar mt-8">
        <label htmlFor="archive-search" className="sr-only">جستجو در مراسم‌ها</label>
        <div className="page-filter-search">
          <FadakIcon name="search" size={18} />
          <input
            id="archive-search"
            type="search"
            placeholder="جستجو در مراسم‌ها..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="page-filter-input"
          />
        </div>
        <div className="page-filter-chips" role="group" aria-label="فیلتر وضعیت مراسم">
          <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")} className={`page-filter-chip ${filter === "all" ? "is-active" : ""}`}>
            <FadakIcon name="archive" size={16} />همه
          </button>
          <button type="button" aria-pressed={filter === "upcoming"} onClick={() => setFilter("upcoming")} className={`page-filter-chip ${filter === "upcoming" ? "is-active" : ""}`}>
            <FadakIcon name="calendar" size={16} />آینده
          </button>
          <button type="button" aria-pressed={filter === "past"} onClick={() => setFilter("past")} className={`page-filter-chip ${filter === "past" ? "is-active" : ""}`}>
            <FadakIcon name="check" size={16} />گذشته
          </button>
        </div>
      </div>

      <div data-motion-stagger="rise" className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
        {loading ? (
          <SectionSkeleton kind="archive" />
        ) : filtered.length === 0 ? (
          <p className="col-span-full text-center text-white/60">مراسمی یافت نشد.</p>
        ) : (
          filtered.map((e) => (
            <CeremonyCard
              key={e.id}
              href={`/archive/${e.slug}`}
              title={ceremonyCardTitle(e.title, e.date_fa)}
              dateLabel={shortPersianDate(e.date_fa)}
              coverUrl={e.poster_url || covers[e.id]}
              className="w-full"
            />
          ))
        )}
      </div>

      <p className="mt-8 text-center text-sm text-white/60">
        {filtered.length} مراسم از {events.length} مراسم
      </p>
    </div>
  );
}
