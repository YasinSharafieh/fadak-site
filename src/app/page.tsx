"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { collections, fadakAddress, fadakMapEmbed, fadakMapUrl } from "@/data/mock";
import { popularIds, popularViews } from "@/data/popular-videos";
import CarouselRow from "@/components/CarouselRow";
import SectionSkeleton from "@/components/SectionSkeleton";
import EngageBar from "@/components/EngageBar";
import CeremonyCard from "@/components/CeremonyCard";
import HeroSlides from "@/components/HeroSlides";
import ThemeImage from "@/components/ThemeImage";
import ReelRail from "@/components/ReelRail";
import ReelShelf from "@/components/ReelShelf";
import LeadershipFeature from "@/components/LeadershipFeature";
import FadakIcon, { type FadakIconName } from "@/components/FadakIcon";
import { ceremonyCardTitle, coverByEvent, shortPersianDate } from "@/lib/ceremony";
import { artistFromTitle, comparePersianDates, formatViews, nextWeeklyMajles, type NextMajles } from "@/lib/jalali";
import { useTehranNow } from "@/lib/useTehranNow";

type Event = {
  id: string;
  title: string;
  slug: string;
  date_fa: string;
  date_hijri?: string;
  speaker?: string | null;
  maddah?: string | null;
  location?: string | null;
  map_url?: string | null;
  poster_url?: string | null;
  status: string;
};

type Video = {
  id: string;
  title: string;
  aparat_id: string;
  thumbnail?: string;
  duration?: string;
  created_at?: string;
};

const collectionStyle: Record<string, { mark: string; from: string; to: string }> = {
  fatimieh: { mark: "فا", from: "#0b3d2e", to: "#0e7c7b" },
  moharam: { mark: "مح", from: "#1a1a1a", to: "#3a1d1d" },
  safar: { mark: "صف", from: "#1a1a1a", to: "#243044" },
  ramadan: { mark: "رم", from: "#0b3d2e", to: "#145c45" },
  weekly: { mark: "هف", from: "#0e7c7b", to: "#0b3d2e" },
  occasions: { mark: "من", from: "#1a1a1a", to: "#3a3214" },
};

const discoveryLinks: { href: string; label: string; description: string; icon: FadakIconName }[] = [
  { href: "/archive", label: "آرشیو مراسم", description: "مجلس‌ها و آلبوم‌های هر شب", icon: "archive" },
  { href: "/audio", label: "کتابخانه صوتی", description: "صوت‌های ثبت‌شده در آرشیو", icon: "headphones" },
  { href: "/videos", label: "نماهنگ‌ها", description: "ویدیوها و آثار تصویری", icon: "video" },
  { href: "/poems", label: "متن شعر", description: "شعرهای همراه هر مراسم", icon: "poem" },
  { href: "/gallery", label: "گالری تصاویر", description: "عکس‌های ثبت‌شده از مراسم‌ها", icon: "gallery" },
  { href: "/live", label: "پخش زنده", description: "ورود به صفحهٔ پخش زنده", icon: "live" },
];

function HomeSectionHeading({
  icon,
  eyebrow,
  title,
  description,
  href,
  linkLabel,
}: {
  icon: FadakIconName;
  eyebrow: string;
  title: string;
  description?: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="home-section-heading">
      <span className="home-section-icon"><FadakIcon name={icon} size={21} /></span>
      <div className="min-w-0 flex-1">
        <p className="home-section-eyebrow">{eyebrow}</p>
        <h2 className="home-section-title">{title}</h2>
        {description && <p className="home-section-description">{description}</p>}
      </div>
      {href && linkLabel && (
        <Link href={href} className="section-more-link">
          {linkLabel}<FadakIcon name="arrowLeft" size={15} />
        </Link>
      )}
    </div>
  );
}

function HomeVideoCard({
  video,
  badge,
  detail,
}: {
  video: Video;
  badge: string;
  detail?: string;
}) {
  return (
    <article className="home-video-card group">
      <Link href={`/videos/${video.id}`} className="block">
        <div className="home-video-cover">
          {video.thumbnail ? (
            <img src={video.thumbnail} alt={video.title} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" />
          ) : (
            <div className="home-video-placeholder"><FadakIcon name="video" size={40} /></div>
          )}
          <div className="home-video-shade" />
          <span className="home-video-play"><FadakIcon name="play" size={20} /></span>
          <span className="home-video-badge">{badge}</span>
          {video.duration && <span className="home-video-duration">{video.duration}</span>}
        </div>
        <div className="home-video-copy">
          <h3>{video.title}</h3>
          {detail && <p>{detail}</p>}
        </div>
      </Link>
      <div className="px-4 pb-4">
        <EngageBar type="video" id={video.id} title={video.title} href={`/videos/${video.id}`} thumb={video.thumbnail} compact />
      </div>
    </article>
  );
}

export default function Home() {
  const [events, setEvents] = useState<Event[]>([]);
  const [namahang, setNahang] = useState<Video[]>([]);
  const [popular, setPopular] = useState<Video[]>([]);
  const [covers, setCovers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const tehranNow = useTehranNow();
  const nextMajles: NextMajles | null = tehranNow ? nextWeeklyMajles(tehranNow) : null;

  useEffect(() => {
    async function load() {
      if (supabase) {
        const [ev, nm, pop, ph] = await Promise.all([
          supabase.from("events").select("*").limit(200),
          // ثابت: ۱۰ نماهنگ تازه، مرتب بر اساس تاریخ انتشار. تعداد و ترتیب را کم نکن.
          supabase.from("videos").select("*").ilike("title", "%نماهنگ%").order("created_at", { ascending: false }).limit(10),
          supabase.from("videos").select("*").in("aparat_id", popularIds),
          supabase.from("photos").select("event_id,url,caption,created_at").order("created_at", { ascending: true }),
        ]);
        const sortedEvents = [...(ev.data || [])].sort((a, b) => comparePersianDates(a.date_fa || "", b.date_fa || ""));
        const sortedPopular = [...(pop.data || [])].sort((a, b) => (popularViews[b.aparat_id] || 0) - (popularViews[a.aparat_id] || 0));
        setEvents(sortedEvents);
        setCovers(coverByEvent(ph.data || []));
        setNahang(nm.data || []);
        setPopular(sortedPopular);
      }
      setLoading(false);
    }
    load();
  }, []);

  const nextAnnouncement = events
    .filter((event) => event.status === "upcoming")
    .sort((a, b) => comparePersianDates(b.date_fa || "", a.date_fa || ""))[0] || null;
  const pastEvents = events.filter((event) => event.status === "past");
  const weeklyCount = events.filter((event) => (event.title || "").includes("روضه") || (event.title || "").includes("هفتگی")).length;

  return (
    <div className="home-page">
      <ReelRail />

      <section data-motion="fade" className="home-hero">
        <div className="islamic-pattern-dark home-hero-pattern" />
        <div className="home-hero-glow home-hero-glow-a" />
        <div className="home-hero-glow home-hero-glow-b" />
        <div className="home-hero-inner mx-auto grid max-w-7xl items-center gap-7 px-4 py-8 md:gap-10 md:py-12 lg:grid-cols-[0.88fr_1.12fr]">
          <div className="home-hero-copy keep-contrast text-center text-white md:text-right">
            <div className="home-brand-row mb-5 flex flex-wrap items-center justify-center gap-3 md:justify-start">
              <ThemeImage darkSrc="/brand/heyat-mark.png" lightSrc="/brand/heyat-mark-ink.png" alt="هیئت فدائیان حضرت زهرا" className="h-12 w-auto object-contain sm:h-14" />
              <ThemeImage darkSrc="/brand/taheri-mark.png" lightSrc="/brand/taheri-mark-ink.png" alt="حسین طاهری" className="h-12 w-auto object-contain sm:h-14" />
              <ThemeImage darkSrc="/brand/fadak-wordmark.png" lightSrc="/brand/fadak-wordmark-ink.png" alt="فدک" className="h-11 w-auto max-w-[7.5rem] object-contain sm:h-14 sm:max-w-[11rem]" />
            </div>
            <span className="home-hero-kicker"><FadakIcon name="sparkles" size={15} /> پایگاه حفظ و نشر آثار</span>
            <h1 className="home-hero-title">فدک؛ خانهٔ روایت‌های ماندگار</h1>
            <p className="home-hero-description">
              مراسم‌ها، صوت‌ها، نماهنگ‌ها و شعرها؛ آرشیوی زنده برای همراهی با آثار هیئت فدائیان حضرت زهرا (س).
            </p>
            <div className="home-hero-proof-row" aria-label="بخش‌های پایگاه فدک">
              <span><FadakIcon name="calendar" size={15} /> مراسم و آرشیو</span>
              <span><FadakIcon name="audio" size={15} /> صوت و تصویر</span>
              <span><FadakIcon name="poem" size={15} /> متن شعر</span>
            </div>
            <div className="home-hero-actions mt-6 flex flex-wrap justify-center gap-3 md:justify-start">
              <Link href="/events" className="btn-green home-primary-action inline-flex items-center justify-center gap-2 rounded-full px-6 py-3">
                <FadakIcon name="calendar" size={18} />مراسم آینده
              </Link>
              <Link href="/archive" className="home-secondary-action inline-flex items-center justify-center gap-2 rounded-full border border-white/25 px-6 py-3 text-white">
                <FadakIcon name="archive" size={18} />ورود به آرشیو
              </Link>
              <Link href="/reels" className="home-tertiary-action inline-flex items-center justify-center gap-2 rounded-full px-4 py-3 text-white/90">
                <FadakIcon name="reels" size={18} />دیدن ریلزها
              </Link>
            </div>
          </div>

          <HeroSlides
            nextMajles={nextMajles}
            announcement={nextAnnouncement}
            recent={pastEvents.slice(0, 2).map((event) => ({
              id: event.id,
              href: `/archive/${event.slug}`,
              title: ceremonyCardTitle(event.title, event.date_fa),
              date: shortPersianDate(event.date_fa),
              cover: event.poster_url || covers[event.id],
            }))}
          />
        </div>
      </section>

      <section data-motion="rise" className="home-leaders-wrap mx-auto max-w-7xl px-4 pt-4" aria-label="رهبران انقلاب اسلامی">
        <LeadershipFeature />
      </section>

      <section data-motion="rise" className="home-discovery-strip mx-auto max-w-7xl px-4 py-6 md:py-8" aria-label="دسترسی سریع">
        <div className="home-discovery-grid" data-motion-stagger="media">
          {discoveryLinks.map((item, index) => (
            <Link key={item.href} href={item.href} className={`home-discovery-card home-discovery-card-${index + 1}`}>
              <span className="home-discovery-icon"><FadakIcon name={item.icon} size={21} /></span>
              <span className="home-discovery-copy"><strong>{item.label}</strong><small>{item.description}</small></span>
              <FadakIcon name="arrowLeft" size={16} className="home-discovery-arrow" />
            </Link>
          ))}
        </div>
      </section>

      <ReelShelf />

      <section data-motion="rise" className="home-section mx-auto max-w-7xl px-4 py-8 md:py-10">
        <HomeSectionHeading
          icon="calendar"
          eyebrow="از آرشیو فدک"
          title="آخرین مراسم‌ها"
          description="مجلس‌های ثبت‌شده را ببینید و هر مراسم را در صفحهٔ اختصاصی‌اش دنبال کنید."
          href="/archive"
          linkLabel="آرشیو کامل"
        />
        <CarouselRow className="mt-5 gap-4">
          {loading ? (
            <SectionSkeleton kind="ceremony-row" />
          ) : pastEvents.map((event) => (
            <CeremonyCard
              key={event.id}
              href={`/archive/${event.slug}`}
              title={ceremonyCardTitle(event.title, event.date_fa)}
              dateLabel={shortPersianDate(event.date_fa)}
              coverUrl={event.poster_url || covers[event.id]}
              className="w-[210px] shrink-0 sm:w-[230px]"
            />
          ))}
        </CarouselRow>
        <p className="carousel-hint mt-2">برای مرور مراسم‌های دیگر بکشید <FadakIcon name="arrowLeft" size={14} /></p>
      </section>

      <section data-motion="media" className="home-media-band py-8 md:py-10">
        <div className="mx-auto max-w-7xl px-4">
          <HomeSectionHeading
            icon="video"
            eyebrow="تازه در آرشیو"
            title="جدیدترین نماهنگ‌ها"
            description="تازه‌ترین نماهنگ‌های ثبت‌شده در کتابخانهٔ تصویری فدک."
            href="/videos"
            linkLabel="همه نماهنگ‌ها"
          />
          <CarouselRow containerClassName="home-video-carousel-shell" className="home-video-carousel mt-4 gap-4">
            {loading ? <SectionSkeleton kind="video-row" /> : namahang.map((video) => (
              <HomeVideoCard key={video.id} video={video} badge="نماهنگ تازه" detail={artistFromTitle(video.title)} />
            ))}
          </CarouselRow>
        </div>
      </section>

      <section data-motion="media" className="home-section mx-auto max-w-7xl px-4 py-8 md:py-10">
        <HomeSectionHeading
          icon="sparkles"
          eyebrow="انتخاب‌شده برای شما"
          title="محبوب‌ترین ویدئوها"
          description="نماهنگ‌های برگزیدهٔ کانال فدک در آپارات، جدا از تازه‌ها."
          href="/videos"
          linkLabel="مرور کتابخانه"
        />
        <CarouselRow containerClassName="home-video-carousel-shell" className="home-video-carousel mt-4 gap-4">
          {loading ? <SectionSkeleton kind="video-row" /> : popular.map((video) => (
            <HomeVideoCard key={video.id} video={video} badge={formatViews(popularViews[video.aparat_id] || 0)} detail={artistFromTitle(video.title)} />
          ))}
        </CarouselRow>
      </section>

      <section data-motion="slide" className="home-library-band py-8 md:py-10">
        <div className="mx-auto grid max-w-7xl gap-5 px-4 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="home-panel home-collections-panel">
            <HomeSectionHeading
              icon="collection"
              eyebrow="مجموعه‌های موضوعی"
              title="آرشیو را بر اساس مناسبت ببینید"
              description="مجموعه‌ها برای پیدا کردن سریع‌تر مراسم‌های هر مناسبت کنار هم قرار گرفته‌اند."
              href="/collections"
              linkLabel="همه مجموعه‌ها"
            />
            <CarouselRow className="mt-5 gap-3">
              {collections.map((collection) => {
                const style = collectionStyle[collection.slug] || collectionStyle.occasions;
                const count = collection.slug === "weekly" ? weeklyCount : 0;
                return (
                  <Link key={collection.slug} href={`/collections/${collection.slug}`} className="home-collection-card group relative h-44 w-52 shrink-0 overflow-hidden rounded-3xl border border-white/10 sm:w-56">
                    <div className="absolute inset-0" style={{ background: `linear-gradient(145deg, ${style.from}, ${style.to})` }} />
                    <div className="islamic-pattern-dark absolute inset-0 opacity-60" />
                    <span className="home-collection-open"><FadakIcon name="arrowLeft" size={15} /></span>
                    <div className="keep-contrast relative flex h-full flex-col justify-between p-5 text-white">
                      <span className="home-collection-mark">{style.mark}</span>
                      <div>
                        <h3 className="text-xl font-extrabold">{collection.name}</h3>
                        <p className="mt-1 text-xs text-white/75">{count ? `${count.toLocaleString("fa-IR")} مراسم` : "مشاهدهٔ مجموعه"}</p>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </CarouselRow>
            <p className="carousel-hint mt-2">برای دیدن مجموعه‌های بیشتر بکشید <FadakIcon name="arrowLeft" size={14} /></p>
          </div>

          <div className="home-panel home-location-panel">
            <HomeSectionHeading
              icon="mosque"
              eyebrow="حضور در مراسم"
              title="حسینیه سیدالشهدا (ع)"
              description="نشانی و مسیر دسترسی به محل برگزاری مراسم‌ها."
              href="/about-heyat"
              linkLabel="درباره حسینیه"
            />
            <p className="home-location-address"><FadakIcon name="mapPin" size={18} />{fadakAddress}</p>
            <div className="home-map-frame">
              <iframe title="نقشه حسینیه سیدالشهدا" src={fadakMapEmbed} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
            </div>
            <a href={fadakMapUrl} target="_blank" rel="noopener noreferrer" className="btn-green home-map-button inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm">
              <FadakIcon name="route" size={17} />مسیریابی
            </a>
          </div>
        </div>
      </section>

      <section data-motion="lift" className="home-support-wrap mx-auto max-w-7xl px-4 py-8 md:py-10">
        <div className="home-support keep-contrast rounded-[2rem] p-6 text-center text-white md:p-10">
          <span className="home-support-icon"><FadakIcon name="handHeart" size={27} /></span>
          <p className="mt-4 text-sm text-[#e8c766]">یک قدم برای ساختن یک خانهٔ ماندگار</p>
          <h2 className="mt-2 text-2xl font-extrabold md:text-3xl">با هم، آیندهٔ حسینیه را بسازیم</h2>
          <p className="mx-auto mt-3 max-w-2xl leading-7 text-white/80">
            ساخت حسینیه با همراهی دل‌های مهربان شکل می‌گیرد. چه با کمک در مسیر ساخت‌وساز و چه با اهدای نذورات، سهم شما می‌تواند بخشی از این بنای ماندگار باشد.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/donate" className="btn-gold inline-flex flex-col items-center gap-1 rounded-full px-6 py-3">
              <span className="inline-flex items-center gap-2"><FadakIcon name="building" size={17} />مشارکت در ساخت</span>
              <span className="text-xs font-medium opacity-80">همراهی در تکمیل حسینیه</span>
            </Link>
            <Link href="/donate" className="home-support-secondary inline-flex flex-col items-center gap-1 rounded-full border border-white/30 px-6 py-3 text-white">
              <span className="inline-flex items-center gap-2 font-bold"><FadakIcon name="heart" size={17} />اهدای نذورات</span>
              <span className="text-xs text-white/70">نذر و کمک‌های مردمی</span>
            </Link>
          </div>
          <div className="home-support-points mt-8 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div><FadakIcon name="building" size={19} /><span>این بنا، با همراهی شما ساخته می‌شود</span></div>
            <div><FadakIcon name="heart" size={19} /><span>مشارکت به اندازهٔ توان شما</span></div>
            <div><FadakIcon name="sparkles" size={19} /><span>همراهی در یک کار ماندگار</span></div>
            <div><FadakIcon name="arrowLeft" size={19} /><span>هر همراهی، گامی به سوی تکمیل حسینیه</span></div>
          </div>
        </div>
      </section>

      <section data-motion="lift" className="home-community-section mx-auto max-w-7xl px-4 pb-10">
        <HomeSectionHeading
          icon="users"
          eyebrow="همراهی با فدک"
          title="راه‌های بیشتر برای همراهی"
          description="از خدمت در مراسم تا آشنایی با رسانه‌ها و فعالیت‌های هیئت."
        />
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <Link href="/khadam" className="home-action-card">
            <span className="home-action-icon"><FadakIcon name="users" size={21} /></span>
            <span><strong>خادم فدک شوید</strong><small>همکاری در صوت، تصویر، پذیرایی و کارهای هیئت.</small></span>
            <FadakIcon name="arrowLeft" size={16} className="home-discovery-arrow" />
          </Link>
          <Link href="/about-heyat" className="home-action-card">
            <span className="home-action-icon"><FadakIcon name="mosque" size={21} /></span>
            <span><strong>با هیئت آشنا شوید</strong><small>معرفی، نشانی و اطلاعات حسینیه.</small></span>
            <FadakIcon name="arrowLeft" size={16} className="home-discovery-arrow" />
          </Link>
          <Link href="/about-taheri" className="home-action-card">
            <span className="home-action-icon"><FadakIcon name="media" size={21} /></span>
            <span><strong>رسانه‌های حسین طاهری</strong><small>راه‌های رسمی دسترسی به آثار و رسانه‌ها.</small></span>
            <FadakIcon name="arrowLeft" size={16} className="home-discovery-arrow" />
          </Link>
        </div>
      </section>
    </div>
  );
}
