"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/** Tracks document scrolling, plus the dedicated scroll stage used by /reels. */
export default function ScrollProgress() {
  const fillRef = useRef<HTMLSpanElement | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    const fill = fillRef.current;
    if (!fill) return;

    let frame = 0;
    let pendingScroller: HTMLElement | null = null;

    const readProgress = (eventScroller: HTMLElement | null = null) => {
      const reelScroller = pathname === "/reels"
        ? eventScroller ?? document.querySelector<HTMLElement>(".reels-stage")
        : null;
      const root = document.scrollingElement ?? document.documentElement;
      const scrollTop = reelScroller ? reelScroller.scrollTop : root.scrollTop;
      const scrollHeight = reelScroller ? reelScroller.scrollHeight : root.scrollHeight;
      const viewportHeight = reelScroller ? reelScroller.clientHeight : window.innerHeight;
      const scrollableDistance = Math.max(0, scrollHeight - viewportHeight);
      const progress = scrollableDistance > 0
        ? Math.min(1, Math.max(0, scrollTop / scrollableDistance))
        : 0;

      fill.style.setProperty("--scroll-progress", String(progress));
    };

    const scheduleUpdate = (event?: Event) => {
      if (event) {
        const target = event.target;
        pendingScroller = pathname === "/reels" && target instanceof Element
          ? target.closest<HTMLElement>(".reels-stage")
          : null;
      }
      if (frame) return;

      frame = window.requestAnimationFrame(() => {
        frame = 0;
        readProgress(pendingScroller);
        pendingScroller = null;
      });
    };

    const root = document.scrollingElement ?? document.documentElement;
    const resizeObserver = typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(() => scheduleUpdate())
      : null;
    resizeObserver?.observe(root);
    if (document.body && document.body !== root) resizeObserver?.observe(document.body);

    let observedReelScroller: HTMLElement | null = null;
    const refreshReelScroller = () => {
      if (pathname !== "/reels") return;
      const nextScroller = document.querySelector<HTMLElement>(".reels-stage");
      if (nextScroller === observedReelScroller) return;
      if (observedReelScroller) resizeObserver?.unobserve(observedReelScroller);
      observedReelScroller = nextScroller;
      if (observedReelScroller) resizeObserver?.observe(observedReelScroller);
      scheduleUpdate();
    };

    const main = document.querySelector("main");
    const mutationObserver = pathname === "/reels" && main
      ? new MutationObserver(() => refreshReelScroller())
      : null;
    if (main && mutationObserver) mutationObserver.observe(main, { childList: true, subtree: true });
    refreshReelScroller();

    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    document.addEventListener("scroll", scheduleUpdate, { capture: true, passive: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });
    readProgress();

    return () => {
      window.removeEventListener("scroll", scheduleUpdate);
      document.removeEventListener("scroll", scheduleUpdate, true);
      window.removeEventListener("resize", scheduleUpdate);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [pathname]);

  return (
    <div className="site-scroll-progress" aria-hidden="true">
      <span ref={fillRef} className="site-scroll-progress__fill" />
    </div>
  );
}
