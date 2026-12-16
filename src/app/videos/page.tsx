"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import EngageBar from "@/components/EngageBar";
import SectionSkeleton from "@/components/SectionSkeleton";
import { supabase } from "@/lib/supabase";
import FadakIcon from "@/components/FadakIcon";
import PageHeading from "@/components/PageHeading";

type Video = {
  id: string;
  title: string;
  aparat_id: string;
  thumbnail?: string;
  duration?: string;
  event_id: string;
};

export default function VideosPage() {
  const [videos, setVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      if (supabase) {
        const { data } = await supabase.from("videos").select("*").order("created_at", { ascending: false });
        if (data) setVideos(data);
      }
      setLoading(false);
    }
    load();
  }, []);

  const namahang = videos.filter((v) => v.title.includes("نماهنگ"));

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 animate-fade-in">
      <PageHeading
        icon="video"
        kicker="کتابخانهٔ تصویری"
        title="نماهنگ‌ها و ویدیوها"
        description="آثار تصویری ثبت‌شده در کانال فدک را یک‌جا تماشا کنید."
        action={<a href="https://www.aparat.com/fadakinfo" target="_blank" rel="noopener noreferrer" className="page-heading-external"><FadakIcon name="video" size={16} />کانال آپارات فدک<FadakIcon name="external" size={14} /></a>}
      />

      {loading && (
        <section className="mt-12">
          <h2 className="page-section-title"><FadakIcon name="reels" size={20} />نماهنگ‌ها</h2>
          <div className="mt-6">
            <SectionSkeleton kind="video-grid" />
          </div>
        </section>
      )}

      {/* نماهنگ‌ها */}
      {!loading && namahang.length > 0 && (
        <section className="mt-12">
          <h2 className="page-section-title"><FadakIcon name="reels" size={20} />نماهنگ‌ها</h2>
          <div data-motion-stagger="media" className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {namahang.map((v) => (
                <div
                  key={v.id}
                  className="card-hover group overflow-hidden rounded-2xl bg-[#1a1a1a] border border-white/5"
                >
                <Link
                  href={`/videos/${v.id}`}
                  prefetch={false}
                  className="block"
                >
                  <div className="relative aspect-video bg-black">
                    {v.thumbnail ? (
                      <img src={v.thumbnail} alt={v.title} className="h-full w-full object-cover transition group-hover:scale-105" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0b3d2e] to-[#0e7c7b] text-white/45"><FadakIcon name="video" size={42} /></div>
                    )}
                    <span className="absolute inset-0 flex items-center justify-center">
                      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-black/60 text-white transition group-hover:bg-[#0e7c7b] group-hover:scale-110"><FadakIcon name="play" size={20} /></span>
                    </span>
                    {v.duration && (
                      <span className="absolute bottom-2 left-2 rounded bg-black/80 px-2 py-1 text-xs text-white">{v.duration}</span>
                    )}
                    <span className="absolute top-2 right-2 rounded bg-[#0e7c7b] px-2 py-1 text-[10px] font-bold text-white">نماهنگ</span>
                  </div>
                  <div className="p-4">
                    <h3 className="font-bold leading-6 group-hover:text-[#14a3a2] transition">{v.title}</h3>
                    <p className="mt-1 text-xs text-white/50">کربلایی حسین طاهری • آپارات</p>
                  </div>
                </Link>
                <div className="px-4 pb-4">
                  <EngageBar type="video" id={v.id} title={v.title} href={`/videos/${v.id}`} thumb={v.thumbnail} compact />
                </div>
                </div>
              ))}
          </div>
        </section>
      )}

      <p className="mt-8 text-center text-sm text-white/50">
        {namahang.length} نماهنگ
      </p>
    </div>
  );
}
