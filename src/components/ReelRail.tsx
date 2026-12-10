"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import FadakIcon from "@/components/FadakIcon";
import { supabase } from "@/lib/supabase";

type Reel = {
  id: string;
  title: string;
  cover_url?: string | null;
};

const REEL_LIMIT = 12;
const SKELETON_COUNT = 4;

export default function ReelRail() {
  const [reels, setReels] = useState<Reel[] | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const shown = reels === null ? null : reels.slice(0, REEL_LIMIT);
  const isLong = shown !== null && shown.length > 6;

  useEffect(() => {
    let gone = false;
    async function load() {
      if (!supabase) {
        if (!gone) setReels([]);
        return;
      }
      const { data } = await supabase
        .from("reels")
        .select("id,title,cover_url,created_at")
        .order("created_at", { ascending: false })
        .limit(REEL_LIMIT);
      if (!gone) setReels((data || []) as Reel[]);
    }
    load();
    return () => {
      gone = true;
    };
  }, []);

  useLayoutEffect(() => {
    if (rowRef.current) rowRef.current.scrollLeft = 0;
  }, [shown?.length]);

  if (reels && reels.length === 0) return null;

  return (
    <section data-motion="fade" className="reel-ribbon-section mx-auto max-w-7xl px-4 pt-4 sm:pt-5" aria-label="ریلز فدک">
      <div className="reel-ribbon-panel">
        <div className="reel-ribbon-head">
          <div className="reel-ribbon-heading">
            <span className="reel-ribbon-mark" aria-hidden="true"><FadakIcon name="reels" size={18} /></span>
            <div>
              <p className="reel-ribbon-eyebrow">لحظه‌هایی از نزدیک</p>
              <h2 className="reel-ribbon-title">ریلزهای تازهٔ فدک</h2>
            </div>
          </div>
          <Link href="/reels" className="reel-ribbon-all">
            <span>همهٔ ریلزها</span><FadakIcon name="arrowLeft" size={15} />
          </Link>
        </div>

        <div className="reel-ribbon-scroller">
          <div
            ref={rowRef}
            className={`reel-ribbon-row ${isLong ? "is-long" : ""}`}
            role={reels === null ? "status" : undefined}
            aria-busy={reels === null}
            aria-label={reels === null ? "در حال بارگذاری ریلزها" : "تازه‌ترین ریلزها"}
          >
            {shown === null
              ? Array.from({ length: SKELETON_COUNT }, (_, index) => (
                  <span key={index} className="reel-ribbon-item" aria-hidden="true">
                    <span className="reel-ribbon-cover fadak-shimmer">
                      <span className="reel-ribbon-play"><FadakIcon name="play" size={14} /></span>
                    </span>
                    <span className="reel-ribbon-skeleton-line fadak-shimmer" />
                  </span>
                ))
              : shown.map((reel, index) => (
                  <Link
                    key={reel.id}
                    href={`/reels#${reel.id}`}
                    className={`reel-ribbon-item ${index === 0 ? "is-latest" : ""}`}
                    aria-label={`${reel.title} — تماشای ریلز`}
                    title={reel.title}
                  >
                    <span className="reel-ribbon-cover">
                      {reel.cover_url ? <img src={reel.cover_url} alt="" loading={index > 3 ? "lazy" : "eager"} /> : <span className="reel-ribbon-placeholder" />}
                      <span className="reel-ribbon-shade" aria-hidden="true" />
                      {index === 0 && <span className="reel-ribbon-new">تازه</span>}
                      <span className="reel-ribbon-play" aria-hidden="true"><FadakIcon name="play" size={14} /></span>
                      <span className="reel-ribbon-name">{reel.title}</span>
                    </span>
                  </Link>
                ))}
          </div>
        </div>
      </div>
    </section>
  );
}
