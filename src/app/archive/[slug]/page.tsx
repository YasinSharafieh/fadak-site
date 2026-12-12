import Link from "next/link";
import { redirect } from "next/navigation";
import { supabase } from "@/lib/supabase";
import CeremonyTabs from "@/components/CeremonyTabs";
import ShareButton from "@/components/ShareButton";
import { getAparatVideoInfo } from "@/lib/aparat";
import { fadakMapUrl } from "@/data/mock";
import { coverByEvent } from "@/lib/ceremony";
import FadakIcon from "@/components/FadakIcon";

export const instant = false;

type ArchiveEvent = {
  id: string;
  slug?: string | null;
  title?: string | null;
  date_fa?: string | null;
  date_hijri?: string | null;
  maddah?: string | null;
  speaker?: string | null;
  location?: string | null;
  address?: string | null;
  map_url?: string | null;
  poster_url?: string | null;
  description?: string | null;
};
type ArchiveAudio = { id: string; title: string; file_url: string; created_at?: string | null };
type ArchivePhoto = { id: string; event_id: string; url: string; caption?: string | null; created_at?: string | null };
type ArchiveVideo = { id: string; title: string; aparat_id?: string | null; thumbnail?: string | null; duration?: string | null };
type CeremonyVideo = { id: string; title: string; aparat_id: string; thumbnail?: string; duration?: string; video_url?: string };

const LEGACY_SLUGS: Record<string, string> = {
  "majles-7-مهر": "majles-7-mehr",
  "majles-27-اردیبهشت": "majles-27-ordibehesht",
  "tg-75-1794574084194": "majles-12-aban",
};

async function getEvent(slug: string): Promise<ArchiveEvent | null> {
  if (!supabase) return null;
  const { data } = await supabase.from("events").select("*").eq("slug", slug).maybeSingle();
  return (data as ArchiveEvent | null) || null;
}

export default async function ArchiveDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (LEGACY_SLUGS[slug]) redirect(`/archive/${LEGACY_SLUGS[slug]}`);
  const event = await getEvent(slug);

  const title = event?.title || "مراسم فدک";
  const dateFa = event?.date_fa || "—";
  const dateHijri = event?.date_hijri || "—";
  const maddah = event?.maddah || "کربلایی حسین طاهری";
  const speaker = event?.speaker || "";
  const location = event?.location || "حسینیه سیدالشهدا (ع)، تهران";
  const address = event?.address || "";
  const mapUrl = event?.map_url || fadakMapUrl;

  let audios: ArchiveAudio[] = [];
  let photos: ArchivePhoto[] = [];
  let videos: ArchiveVideo[] = [];
  if (supabase && event?.id) {
    const [a, p, v] = await Promise.all([
      supabase.from("audios").select("*").eq("event_id", event.id).order("created_at", { ascending: true }),
      supabase.from("photos").select("*").eq("event_id", event.id).order("created_at", { ascending: true }),
      supabase.from("videos").select("*").eq("event_id", event.id).order("created_at", { ascending: true }),
    ]);
    audios = (a.data || []) as ArchiveAudio[];
    photos = (p.data || []) as ArchivePhoto[];
    videos = (v.data || []) as ArchiveVideo[];
  }

  const posterUrl = event?.poster_url || coverByEvent(photos)[event?.id || ""] || "";
  const tgVideos = photos.filter((p) => (p.caption || "").includes("ویدیو"));
  const onlyPhotos = photos.filter((p) => !(p.caption || "").includes("ویدیو"));
  const allVideos: CeremonyVideo[] = [
    ...videos.map((video) => ({
      id: video.id,
      title: video.title,
      aparat_id: video.aparat_id || "",
      thumbnail: video.thumbnail || undefined,
      duration: video.duration || undefined,
    })),
    ...tgVideos.map((photo) => ({
      id: photo.id,
      title: photo.caption || "ویدیو مراسم",
      aparat_id: "",
      thumbnail: photo.url,
      video_url: photo.url,
    })),
  ];

  const freshVideos = await Promise.all(
    allVideos.map(async (video) => {
      if (!video.aparat_id || video.aparat_id.startsWith("file-")) return video;
      const info = await getAparatVideoInfo(video.aparat_id);
      return {
        ...video,
        thumbnail: info.thumbnail || video.thumbnail,
        duration: info.duration || video.duration,
      };
    })
  );

  const calendarUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&details=${encodeURIComponent(`مراسم ${title} - ${maddah}`)}`;

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 animate-fade-in">
      <Link href="/archive" className="page-back-link"><FadakIcon name="arrowRight" size={15} />بازگشت به آرشیو</Link>

      {/* هدر مراسم */}
      <div data-motion="rise" className="ceremony-detail-card gold-frame mt-4 rounded-3xl bg-[#1a1a1a] p-4 sm:p-8">
        <div className="flex flex-col gap-6 md:flex-row">
          {posterUrl && (
            <a
              href={posterUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="باز کردن پوستر مراسم در اندازهٔ کامل، در زبانهٔ جدید"
              className="mx-auto block w-full shrink-0 rounded-2xl md:mx-0 md:w-64"
            >
              <img src={posterUrl} alt="پوستر مراسم؛ برای خواندن متن، تصویر را باز کنید" className="block h-auto max-h-[75vh] w-full rounded-2xl object-contain" />
              <span className="mt-2 block text-center text-xs text-white/60">برای دیدن متن پوستر با اندازهٔ کامل، روی تصویر بزنید</span>
            </a>
          )}
          <div className="min-w-0 flex-1 text-center md:text-right">
            <p className="page-kicker">آلبوم زندهٔ مراسم</p>
            <h1 className="ceremony-detail-title mt-2">{title}</h1>
            <div className="ceremony-detail-meta mt-4">
              <span><FadakIcon name="calendar" size={16} />{dateFa}{dateHijri && ` · ${dateHijri}`}</span>
              {speaker && <span><FadakIcon name="microphone" size={16} /><strong>سخنران:</strong> {speaker}</span>}
              <span><FadakIcon name="audio" size={16} /><strong>مداحان:</strong> {maddah}</span>
              <span><FadakIcon name="mapPin" size={16} /><strong>مکان:</strong> {location}</span>
              {address && <span><FadakIcon name="route" size={16} /><strong>آدرس:</strong> {address}</span>}
            </div>

            {/* دکمه‌های اقدام */}
            <div className="mt-6 flex flex-wrap justify-center gap-2 md:justify-start">
              {mapUrl && (
                <a href={mapUrl} target="_blank" rel="noopener noreferrer" className="btn-green event-action rounded-full px-5 py-2 text-sm">
                  <FadakIcon name="route" size={16} />مسیریابی
                </a>
              )}
              <a href={calendarUrl} target="_blank" rel="noopener noreferrer" className="event-action rounded-full border px-5 py-2 text-sm hover:bg-[#111111] transition">
                <FadakIcon name="calendar" size={16} />افزودن به تقویم
              </a>
              <a href="https://t.me/fadak_media_bot" target="_blank" rel="noopener noreferrer" className="event-action rounded-full border px-5 py-2 text-sm hover:bg-[#111111] transition">
                <FadakIcon name="bell" size={16} />یادآور تلگرام
              </a>
              <ShareButton title={title} path={`/archive/${event?.slug || slug}`} />
            </div>

            {event?.description && (
              <div className="mt-6 whitespace-pre-line rounded-2xl bg-[#111111] p-4 text-right text-sm leading-7">
                {event.description}
              </div>
            )}
          </div>
        </div>
      </div>

      <div data-motion="fade">
        <CeremonyTabs photos={onlyPhotos.map((photo) => ({ ...photo, caption: photo.caption || undefined }))} audios={audios} videos={freshVideos} ceremonyHref={`/archive/${event?.slug || slug}`} />
      </div>
    </div>
  );
}
