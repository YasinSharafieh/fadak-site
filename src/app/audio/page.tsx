"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import AudioPlayer from "@/components/AudioPlayer";
import SectionSkeleton from "@/components/SectionSkeleton";
import { comparePersianDates } from "@/lib/jalali";
import FadakIcon from "@/components/FadakIcon";
import PageHeading from "@/components/PageHeading";

type Audio = {
  id: string;
  title: string;
  file_url: string;
  event_id: string;
  created_at: string;
};

type Event = {
  id: string;
  title: string;
  date_fa: string;
  slug?: string;
};

export default function AudioPage() {
  const [audios, setAudios] = useState<Audio[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [filterEvent, setFilterEvent] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      if (supabase) {
        const [au, ev] = await Promise.all([
          supabase.from("audios").select("*").order("created_at", { ascending: false }),
          supabase.from("events").select("id,title,date_fa,slug").order("created_at", { ascending: false }),
        ]);
        setAudios(au.data || []);
        setEvents([...(ev.data || [])].sort((a, b) => comparePersianDates(a.date_fa || "", b.date_fa || "")));
      }
      setLoading(false);
    }
    load();
  }, []);

  const eventDate = new Map(events.map((event) => [event.id, event.date_fa || ""]));
  const filtered = audios
    .filter((a) => {
      const matchEvent = filterEvent === "all" || a.event_id === filterEvent;
      const matchSearch = !search || a.title.includes(search);
      return matchEvent && matchSearch;
    })
    .sort((a, b) => {
      const byCeremony = comparePersianDates(eventDate.get(a.event_id) || "", eventDate.get(b.event_id) || "");
      if (byCeremony) return byCeremony;
      return (a.created_at || "").localeCompare(b.created_at || "");
    });

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 animate-fade-in">
      <PageHeading
        icon="headphones"
        kicker="از آرشیو فدک"
        title="کتابخانهٔ صوتی"
        description="صوت‌های مراسم‌های فدک را جستجو کنید یا بر اساس شب اجرا مرور کنید."
      />

      <div className="page-filter-bar mt-8">
        <label htmlFor="audio-search" className="sr-only">جستجو در صوت‌ها</label>
        <div className="page-filter-search">
          <FadakIcon name="search" size={18} />
          <input
            id="audio-search"
            type="search"
            placeholder="جستجو در صوت‌ها..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="page-filter-input"
          />
        </div>
        <label className="page-filter-select-wrap">
          <FadakIcon name="calendar" size={17} />
          <span className="sr-only">فیلتر بر اساس مراسم</span>
          <select
            value={filterEvent}
            onChange={(e) => setFilterEvent(e.target.value)}
            className="page-filter-select"
          >
            <option value="all">همهٔ مراسم‌ها</option>
            {events.map((e) => (
              <option key={e.id} value={e.id}>{e.title} — {e.date_fa}</option>
            ))}
          </select>
          <FadakIcon name="chevronDown" size={16} className="page-filter-select-chevron" />
        </label>
      </div>

      {/* لیست صوت‌ها */}
      <div data-motion-stagger="row" className="mt-8 space-y-3">
        {loading ? (
          <SectionSkeleton kind="audio" />
        ) : filtered.length === 0 ? (
          <p className="text-center text-white/70/60">صوتی یافت نشد.</p>
        ) : (
          filtered.map((a) => (
            <AudioPlayer key={a.id} id={a.id} title={a.title} src={a.file_url} href={events.find((event) => event.id === a.event_id)?.slug ? `/archive/${events.find((event) => event.id === a.event_id)?.slug}` : "/audio"} />
          ))
        )}
      </div>

      <p className="mt-8 text-center text-sm text-white/70/60">
        {filtered.length} صوت از {audios.length} صوت
      </p>
    </div>
  );
}
