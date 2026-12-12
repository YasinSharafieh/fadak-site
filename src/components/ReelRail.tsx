"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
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
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const rowRef = useRef<HTMLDivElement>(null);
  const shown = reels === null ? null : reels.slice(0, REEL_LIMIT);
  const hasOverflow = canScrollLeft || canScrollRight;

  const updateScrollState = useCallback(() => {
    const row = rowRef.current;
    if (!row) return;
    const maxScroll = row.scrollWidth - row.clientWidth;
    const position = Math.abs(row.scrollLeft);
    setCanScrollRight(position > 3);
    setCanScrollLeft(position < maxScroll - 3);
  }, []);

  useEffect(() => {
    let gone = false;
    async function load() {
      if (!supabase) {
        if (!gone) setReels([]);
        return;
      }
      try {
        const { data } = await supabase
          .from("reels")
          .select("id,title,cover_url,created_at")
          .order("created_at", { ascending: false })
          .limit(REEL_LIMIT);
        if (!gone) setReels((data || []) as Reel[]);
      } catch {
        if (!gone) setReels([]);
      }
    }
    load();
    return () => {
      gone = true;
    };
  }, []);

  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    row.scrollLeft = 0;
    updateScrollState();
  }, [shown?.length, updateScrollState]);

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    updateScrollState();
    row.addEventListener("scroll", updateScrollState, { passive: true });
    window.addEventListener("resize", updateScrollState);
    const resizeObserver = new ResizeObserver(updateScrollState);
    resizeObserver.observe(row);
    const mutationObserver = new MutationObserver(updateScrollState);
    mutationObserver.observe(row, { childList: true, subtree: true });
    return () => {
      row.removeEventListener("scroll", updateScrollState);
      window.removeEventListener("resize", updateScrollState);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, [updateScrollState, shown?.length]);

  const move = (direction: "left" | "right") => {
    const row = rowRef.current;
    if (!row) return;
    row.scrollBy({
      left: (direction === "left" ? -1 : 1) * row.clientWidth * 0.72,
      behavior: "smooth",
    });
  };

  if (reels && reels.length === 0) return null;

  return (
    <section className="reel-orbit-section mx-auto max-w-7xl px-4" aria-label="ریلزهای فدک">
      <div className="reel-orbit-heading">
        <h2>ریلز</h2>
        <Link href="/reels" aria-label="همهٔ ریلزها">همهٔ ریلزها<FadakIcon name="arrowLeft" size={14} /></Link>
      </div>
      <div className={`reel-orbit ${hasOverflow ? "has-overflow" : ""}`}>
        <button
          type="button"
          className={`reel-orbit-arrow is-older ${!canScrollLeft ? "is-hidden" : ""}`}
          onClick={() => move("left")}
          disabled={!canScrollLeft}
          aria-label="ریلزهای قدیمی‌تر"
          tabIndex={canScrollLeft ? 0 : -1}
        >
          <FadakIcon name="arrowLeft" size={16} />
        </button>
        <div
          ref={rowRef}
          className={`reel-orbit-row ${hasOverflow ? "is-long" : ""}`}
          role={reels === null ? "status" : undefined}
          aria-busy={reels === null}
          aria-label={reels === null ? "در حال بارگذاری ریلزها" : "تازه‌ترین ریلزها"}
        >
          {shown === null
            ? Array.from({ length: SKELETON_COUNT }, (_, index) => (
                <span key={index} className="reel-orbit-item" aria-hidden="true">
                  <span className="reel-orbit-slot">
                    <span className="reel-orbit-disc">
                      <span className="reel-orbit-ring" />
                      <span className="reel-orbit-face fadak-shimmer" />
                    </span>
                  </span>
                  <span className="reel-orbit-name is-bone fadak-shimmer" />
                </span>
              ))
            : shown.map((reel, index) => (
                <Link
                  key={reel.id}
                  href={`/reels#${reel.id}`}
                  className={`reel-orbit-item ${index === 0 ? "is-latest" : ""}`}
                  aria-label={`${reel.title} — تماشای ریلز`}
                  title={reel.title}
                >
                  <span className="reel-orbit-slot">
                    <span className="reel-orbit-disc">
                      <span className="reel-orbit-ring" aria-hidden="true" />
                      <span className="reel-orbit-face">
                        {reel.cover_url ? <img src={reel.cover_url} alt="" loading={index === 0 ? "eager" : "lazy"} /> : <span className="reel-orbit-empty" />}
                        <span className="reel-orbit-play" aria-hidden="true"><FadakIcon name="play" size={12} /></span>
                      </span>
                    </span>
                  </span>
                  <span className="reel-orbit-name">{reel.title}</span>
                </Link>
              ))}
        </div>
        <button
          type="button"
          className={`reel-orbit-arrow is-newer ${!canScrollRight ? "is-hidden" : ""}`}
          onClick={() => move("right")}
          disabled={!canScrollRight}
          aria-label="ریلزهای جدیدتر"
          tabIndex={canScrollRight ? 0 : -1}
        >
          <FadakIcon name="arrowRight" size={16} />
        </button>
      </div>
    </section>
  );
}
