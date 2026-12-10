"use client";

import { useEffect, useState } from "react";
import SectionSkeleton from "@/components/SectionSkeleton";
import { supabase } from "@/lib/supabase";
import { comparePersianDates } from "@/lib/jalali";
import FadakIcon from "@/components/FadakIcon";
import PageHeading from "@/components/PageHeading";

function visibleCaption(caption?: string) {
  const text = (caption || "").trim();
  if (!text || text === "عکس مراسم") return "";
  return text;
}

type Photo = {
  id: string;
  url: string;
  caption?: string;
  event_id: string;
  created_at: string;
};

type Event = {
  id: string;
  title: string;
  date_fa: string;
};

export default function GalleryPage() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [filterEvent, setFilterEvent] = useState<string>("all");
  const [lightbox, setLightbox] = useState<Photo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      if (supabase) {
        const [ph, ev] = await Promise.all([
          supabase.from("photos").select("*").order("created_at", { ascending: false }),
          supabase.from("events").select("id,title,date_fa").order("created_at", { ascending: false }),
        ]);
        setPhotos(ph.data || []);
        setEvents([...(ev.data || [])].sort((a, b) => comparePersianDates(a.date_fa || "", b.date_fa || "")));
      }
      setLoading(false);
    }
    load();
  }, []);

  const eventDate = new Map(events.map((event) => [event.id, event.date_fa || ""]));
  const filtered = photos
    .filter((p) => !(p.caption || "").includes("ویدیو"))
    .filter((p) => filterEvent === "all" || p.event_id === filterEvent)
    .sort((a, b) => {
      const byCeremony = comparePersianDates(eventDate.get(a.event_id) || "", eventDate.get(b.event_id) || "");
      if (byCeremony) return byCeremony;
      return (a.created_at || "").localeCompare(b.created_at || "");
    });

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 animate-fade-in">
      <PageHeading
        icon="gallery"
        kicker="آرشیو تصویری"
        title="گالری تصاویر"
        description="عکس‌های ثبت‌شده از مراسم‌های فدک را بر اساس شب اجرا مرور کنید."
      />

      <div className="page-filter-bar page-filter-bar-centered mt-8">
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

      {/* گالری */}
      <div data-motion-stagger="photo" className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {loading ? (
          <SectionSkeleton kind="photos" />
        ) : filtered.length === 0 ? (
          <p className="col-span-full text-center text-white/70/60">عکسی یافت نشد.</p>
        ) : (
          filtered.map((photo) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => setLightbox(photo)}
              aria-label={visibleCaption(photo.caption) || "نمایش تصویر مراسم"}
              aria-haspopup="dialog"
              className="gallery-photo-card group relative overflow-hidden rounded-2xl"
            >
              <img
                src={photo.url}
                alt=""
                className="aspect-square w-full object-cover transition group-hover:scale-105"
                loading="lazy"
              />
              {visibleCaption(photo.caption) && (
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 text-right text-xs text-white opacity-0 transition group-hover:opacity-100">
                  {visibleCaption(photo.caption)}
                </div>
              )}
            </button>
          ))
        )}
      </div>

      <p className="mt-8 text-center text-sm text-white/70/60">
        {filtered.length} عکس از {photos.length} عکس
      </p>

      {/* لایت‌باکس */}
      {lightbox && (
        <div
          className="gallery-lightbox fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={visibleCaption(lightbox.caption) || "تصویر مراسم"}
          onClick={() => setLightbox(null)}
        >
          <div className="w-full max-w-4xl" onClick={(e) => e.stopPropagation()}>
            <img src={lightbox.url} alt="" className="max-h-[80vh] w-auto max-w-full rounded-2xl" />
            {visibleCaption(lightbox.caption) && (
              <p className="mt-4 text-center text-white">{visibleCaption(lightbox.caption)}</p>
            )}
            <button
              type="button"
              onClick={() => setLightbox(null)}
              aria-label="بستن تصویر"
              className="icon-control absolute top-4 right-4 flex h-11 w-11 items-center justify-center rounded-full bg-[#1a1a1a]/70 text-white hover:bg-[#1a1a1a] transition"
            >
              <FadakIcon name="close" size={20} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
