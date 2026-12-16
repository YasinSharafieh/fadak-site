import Link from "next/link";
import { supabase } from "@/lib/supabase";
import VideoPlayer from "@/components/VideoPlayer";
import ShareButton from "@/components/ShareButton";
import EngageBar from "@/components/EngageBar";
import FadakIcon from "@/components/FadakIcon";
import { storedVideoUrl } from "@/lib/media-url";

export const instant = false;

// هیچ کوئری دیتابیسی نباید رندر این صفحه را بیش از این حد معلق نگه دارد؛
// در غیر این صورت کلیک کاربر به یک انتظار بی‌پاسخ تبدیل می‌شود.
const QUERY_TIMEOUT_MS = 8_000;

type Bounded<T> = { ok: true; value: T } | { ok: false };

async function boundedQuery<T>(work: Promise<T>): Promise<Bounded<T>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  // settled هرگز reject نمی‌شود تا در صورت دیررسیدن، rejection بدون هندلر نماند.
  const settled = work.then(
    (value): Bounded<T> => ({ ok: true, value }),
    (): Bounded<T> => ({ ok: false }),
  );
  const timeout = new Promise<Bounded<T>>((resolve) => {
    timer = setTimeout(() => resolve({ ok: false }), QUERY_TIMEOUT_MS);
  });
  try {
    return await Promise.race([settled, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

type VideoRecord = {
  id: string;
  event_id?: string | null;
  title: string;
  aparat_id?: string | null;
  thumbnail?: string | null;
  duration?: string | null;
};

async function getVideo(id: string): Promise<VideoRecord | null> {
  if (supabase) {
    const { data } = await supabase.from("videos").select("*").eq("id", id).single();
    if (data) return data as VideoRecord;
  }
  return null;
}

async function getRelatedVideos(eventId: string | null | undefined, currentId: string): Promise<VideoRecord[]> {
  if (supabase && eventId) {
    const { data } = await supabase.from("videos").select("*").eq("event_id", eventId).neq("id", currentId).limit(4);
    return (data || []) as VideoRecord[];
  }
  return [];
}

export default async function VideoDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const videoResult = await boundedQuery(getVideo(id));

  if (!videoResult.ok) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-20 text-center">
        <span className="event-fallback-icon"><FadakIcon name="video" size={24} /></span>
        <p className="mt-3 text-white/60">بارگذاری این ویدیو بیشتر از حد معمول طول کشید.</p>
        <p className="mt-1 text-sm text-white/40">اتصال شبکه یا دیتابیس کند بود؛ یک بار دیگر تلاش کنید.</p>
        <Link href={`/videos/${encodeURIComponent(id)}`} className="btn-green mt-4 inline-flex items-center gap-2 rounded-full px-6 py-3"><FadakIcon name="arrowLeft" size={16} />تلاش مجدد</Link>
        <Link href="/videos" className="mt-4 block text-sm text-white/60 hover:text-white">بازگشت به نماهنگ‌ها</Link>
      </div>
    );
  }

  const video = videoResult.value;

  if (!video) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-20 text-center">
        <span className="event-fallback-icon"><FadakIcon name="video" size={24} /></span>
        <p className="mt-3 text-white/60">ویدیویی یافت نشد.</p>
        <Link href="/videos" className="btn-green mt-4 inline-flex items-center gap-2 rounded-full px-6 py-3"><FadakIcon name="arrowRight" size={16} />بازگشت به نماهنگ‌ها</Link>
      </div>
    );
  }

  const relatedResult = await boundedQuery(getRelatedVideos(video.event_id, video.id));
  const related = relatedResult.ok ? relatedResult.value : [];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 animate-fade-in">
      <Link href="/videos" className="page-back-link"><FadakIcon name="arrowRight" size={15} />بازگشت به نماهنگ‌ها</Link>

      {/* پلیر آپارات */}
      <div className="mt-6 overflow-hidden rounded-3xl bg-black shadow-2xl">
        {String(video.aparat_id || "").startsWith("file-") ? (
          <video
            src={storedVideoUrl(String(video.aparat_id || ""))}
            poster={video.thumbnail || undefined}
            controls
            playsInline
            preload="metadata"
            className="aspect-video w-full bg-black"
          />
        ) : video.aparat_id ? (
          <VideoPlayer aparatId={video.aparat_id} title={video.title} thumbnail={video.thumbnail || undefined} videoId={video.id} />
        ) : (
          <div className="flex aspect-video items-center justify-center text-white/50">
            ویدیویی در دسترس نیست
          </div>
        )}
      </div>

      {/* اطلاعات ویدیو */}
      <div className="video-detail-info mt-6 rounded-3xl bg-[#1a1a1a] p-6 border border-white/10">
        <p className="page-kicker">کتابخانهٔ تصویری فدک</p>
        <h1 className="video-detail-title mt-2">{video.title}</h1>
        <div className="video-detail-meta mt-4">
          <span><FadakIcon name="media" size={16} />کربلایی حسین طاهری</span>
          {video.duration && <span><FadakIcon name="clock" size={16} />{video.duration}</span>}
          {!String(video.aparat_id || "").startsWith("file-") && <span><FadakIcon name="video" size={16} />آپارات</span>}
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <EngageBar type="video" id={video.id} title={video.title} href={`/videos/${video.id}`} thumb={video.thumbnail || undefined} share={false} />
          {video.aparat_id && !String(video.aparat_id).startsWith("file-") && (
          <a
            href={`https://www.aparat.com/v/${video.aparat_id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-green event-action rounded-full px-5 py-2 text-sm"
          >
            <FadakIcon name="external" size={15} />مشاهده در آپارات
          </a>
          )}
          <ShareButton title={video.title} path={`/videos/${video.id}`} />
        </div>
      </div>

      {/* ویدیوهای مرتبط */}
      {related.length > 0 && (
        <div className="mt-10">
          <h2 className="page-section-title"><FadakIcon name="collection" size={20} />ویدیوهای مرتبط</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((v) => (
              <div key={v.id} className="card-hover group overflow-hidden rounded-2xl bg-[#1a1a1a] border border-white/5">
              <Link href={`/videos/${v.id}`} className="block">
                <div className="relative aspect-video bg-black">
                  {v.thumbnail ? (
                    <img src={v.thumbnail || undefined} alt={v.title} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0b3d2e] to-[#0e7c7b] text-white/40"><FadakIcon name="video" size={40} /></div>
                  )}
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white transition group-hover:bg-[#0e7c7b]"><FadakIcon name="play" size={15} /></span>
                  </span>
                  {v.duration && (
                    <span className="absolute bottom-2 left-2 rounded bg-black/80 px-2 py-1 text-xs text-white">{v.duration}</span>
                  )}
                </div>
                <div className="p-3">
                  <h3 className="text-sm font-bold leading-5">{v.title}</h3>
                </div>
              </Link>
              <div className="px-3 pb-3">
                <EngageBar type="video" id={v.id} title={v.title} href={`/videos/${v.id}`} thumb={v.thumbnail || undefined} compact />
              </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
