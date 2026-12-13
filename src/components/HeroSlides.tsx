"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import FadakIcon from "@/components/FadakIcon";
import type { NextMajles } from "@/lib/jalali";

type Recent = {
  id: string;
  href: string;
  title: string;
  date: string;
  cover?: string;
};

type Announcement = {
  title: string;
  slug: string;
  date_fa: string;
  speaker?: string | null;
  maddah?: string | null;
  location?: string | null;
  map_url?: string | null;
  poster_url?: string | null;
};

type Props = {
  nextMajles: NextMajles | null;
  announcement?: Announcement | null;
  recent: Recent[];
};

export default function HeroSlides({ nextMajles, announcement, recent }: Props) {
  const count = 1 + recent.length;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [mobileFrameHeight, setMobileFrameHeight] = useState<number | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (paused || count < 2) return;
    if (window.matchMedia("(pointer: coarse)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % count);
    }, 9000);
    return () => window.clearInterval(timer);
  }, [paused, count]);

  const activeIndex = index % count;
  const go = (dir: 1 | -1) => setIndex((current) => ((current % count) + dir + count) % count);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const media = window.matchMedia("(max-width: 767px)");
    const slide = track.children.item(activeIndex) as HTMLElement | null;
    if (!slide) return;

    const updateHeight = () => {
      if (!media.matches || activeIndex !== 0) {
        setMobileFrameHeight(null);
        return;
      }
      const height = Math.ceil(slide.getBoundingClientRect().height);
      if (height > 0) setMobileFrameHeight((current) => (current === height ? current : height));
    };

    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateHeight);
    observer?.observe(slide);
    window.addEventListener("resize", updateHeight);
    media.addEventListener("change", updateHeight);
    track.addEventListener("load", updateHeight, true);
    updateHeight();

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateHeight);
      media.removeEventListener("change", updateHeight);
      track.removeEventListener("load", updateHeight, true);
    };
  }, [activeIndex, count]);

  return (
    <div
      className="hero-slides-frame relative overflow-hidden rounded-3xl border border-[#c9a227]/30 bg-[#0b3d2e] shadow-2xl"
      data-active-slide={activeIndex === 0 ? "next" : "recent"}
      style={{ height: activeIndex === 0 && mobileFrameHeight ? `${mobileFrameHeight}px` : undefined }}
      dir="ltr"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onFocusCapture={() => setPaused(true)}
    >
      <div
        ref={trackRef}
        className="hero-slides-track flex transition-transform duration-700 ease-out"
        style={{ transform: `translateX(-${activeIndex * 100}%)` }}
      >
        <article dir="rtl" className="hero-announcement-slide keep-contrast relative min-h-[340px] w-full shrink-0 overflow-hidden bg-gradient-to-br from-[#0b3d2e] via-[#0e7c7b] to-[#08261f] p-4 text-white sm:min-h-[380px] sm:p-6">
          <div className="islamic-pattern-dark pointer-events-none absolute inset-0 opacity-35" />
          <div className="hero-announcement-content relative grid grid-cols-1 gap-4 md:min-h-[340px] md:grid-cols-[minmax(0,1fr)_minmax(220px,0.85fr)]">
            {announcement?.poster_url && (
              <a
                href={announcement.poster_url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="باز کردن پوستر مراسم بعدی در اندازهٔ کامل، در زبانهٔ جدید"
                className="hero-announcement-poster group flex min-h-[220px] w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-black/35 p-2 transition hover:border-[#c9a227]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c9a227] sm:min-h-[280px] md:min-h-[340px]"
              >
                <img
                  src={announcement.poster_url}
                  alt="پوستر کامل مراسم بعدی؛ برای بزرگ‌نمایی کلیک کنید"
                  className="hero-announcement-poster-image h-auto max-h-[65vh] w-full max-w-full object-contain md:max-h-[340px] md:w-auto"
                />
                <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-black/80 px-3 py-1.5 text-xs font-semibold text-white transition group-hover:bg-black">
                  مشاهدهٔ پوستر کامل<FadakIcon name="external" size={13} />
                </span>
              </a>
            )}
            <div className="hero-announcement-details relative flex min-h-[220px] flex-col justify-between rounded-2xl bg-black/20 p-4 sm:min-h-[280px]">
              <div>
                <span className="rounded-full border border-[#c9a227]/50 bg-black/20 px-3 py-1 text-xs font-bold text-[#c9a227]">مراسم بعدی</span>
                <h2 className="mt-4 text-2xl font-extrabold leading-10 sm:text-3xl">{announcement?.title || "مجلس روضه هفتگی"}</h2>
                <p className="mt-3 text-lg text-white/90">{announcement?.date_fa || (nextMajles ? nextMajles.label : "هر سه‌شنبه")}</p>
                {announcement?.speaker && <p className="mt-1 text-sm text-white/80">سخنران: {announcement.speaker}</p>}
                {announcement?.maddah && <p className="mt-1 text-sm text-white/80">مداحان: {announcement.maddah}</p>}
                {announcement?.location ? (
                  <p className="mt-1 flex items-start gap-1.5 text-sm text-white/80"><FadakIcon name="mapPin" size={15} />{announcement.location}</p>
                ) : (
                  <p className="mt-1 text-sm text-white/70">ساعت ۱۹:۳۰ · حسینیه سیدالشهدا (ع)</p>
                )}
              </div>
              <div className="mt-6 flex flex-wrap gap-2">
                <Link href="/events" className="btn-gold inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm"><FadakIcon name="calendar" size={15} />جزئیات و مسیریابی</Link>
                <Link href="/archive" className="inline-flex items-center gap-2 rounded-full border border-white/30 px-5 py-2.5 text-sm hover:bg-white/10"><FadakIcon name="archive" size={15} />آرشیو مراسم‌ها</Link>
              </div>
            </div>
          </div>
        </article>

        {recent.map((item) => (
          <article key={item.id} dir="rtl" className="hero-recent-slide relative min-h-[340px] w-full shrink-0 sm:min-h-[380px]">
            {item.cover ? (
              <img src={item.cover} alt="" className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-[#0b3d2e] to-[#111]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/45 to-black/10" />
            <div className="hero-recent-content keep-contrast relative flex h-full min-h-[340px] flex-col justify-end p-6 text-white sm:min-h-[380px] sm:p-8">
              <span className="w-fit rounded-full border border-[#c9a227]/50 bg-black/30 px-3 py-1 text-xs font-bold text-[#c9a227]">مراسم اخیر</span>
              <h2 className="mt-3 text-xl font-extrabold leading-8 sm:text-2xl">{item.title}</h2>
              <p className="mt-2 text-sm text-white/75">{item.date}</p>
              <Link href={item.href} className="btn-green mt-4 w-fit rounded-full px-5 py-2.5 text-sm">مشاهده مراسم</Link>
            </div>
          </article>
        ))}
      </div>

      {count > 1 && (
        <>
          <button type="button" onClick={() => go(1)} aria-label="اسلاید بعدی" className="keep-contrast absolute right-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white ring-1 ring-white/20 backdrop-blur transition hover:bg-[#0e7c7b]">
            <FadakIcon name="arrowRight" size={17} />
          </button>
          <button type="button" onClick={() => go(-1)} aria-label="اسلاید قبلی" className="keep-contrast absolute left-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white ring-1 ring-white/20 backdrop-blur transition hover:bg-[#0e7c7b]">
            <FadakIcon name="arrowLeft" size={17} />
          </button>
          <div className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 gap-1.5">
            {Array.from({ length: count }, (_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`اسلاید ${i + 1}`}
                onClick={() => setIndex(i)}
                className={`keep-contrast h-1.5 rounded-full transition-all ${i === activeIndex ? "w-6 bg-[#c9a227]" : "w-1.5 bg-white/50"}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
