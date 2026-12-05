"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Image from "next/image";
import { useTheme } from "@/context/ThemeContext";

const MIN_MS = 700;
const RING_R = 46;
const RING_C = 2 * Math.PI * RING_R;

function isInternalNavigation(anchor: HTMLAnchorElement, pathname: string) {
  if (anchor.target === "_blank" || anchor.hasAttribute("download")) return false;
  const href = anchor.getAttribute("href");
  if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return false;
  let url: URL;
  try {
    url = new URL(href, window.location.href);
  } catch {
    return false;
  }
  if (url.origin !== window.location.origin) return false;
  if (url.pathname === pathname && url.search === window.location.search) return false;
  return true;
}

/** لودینگ صفحات: نشان فدک، نام فدک، حلقه و نوار سبز. بعد از آماده شدن صفحه بسته می‌شود. */
export default function PageLoader() {
  const pathname = usePathname();
  const { theme } = useTheme();
  const [visible, setVisible] = useState(true);
  const [progress, setProgress] = useState(14);
  const started = useRef(0);
  const hideTimer = useRef<number | null>(null);

  const clearHide = () => {
    if (hideTimer.current) {
      window.clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  };

  const show = () => {
    clearHide();
    started.current = Date.now();
    setProgress(14);
    setVisible(true);
  };

  useEffect(() => {
    if (!started.current) started.current = Date.now();
  }, []);

  const scheduleHide = () => {
    clearHide();
    if (!started.current) started.current = Date.now();
    const wait = Math.max(0, MIN_MS - (Date.now() - started.current));
    hideTimer.current = window.setTimeout(() => {
      setProgress(100);
      hideTimer.current = window.setTimeout(() => setVisible(false), 260);
    }, wait);
  };

  useEffect(() => {
    scheduleHide();
    return clearHide;
  }, [pathname]);

  useEffect(() => {
    if (!visible) return;
    const tick = window.setInterval(() => {
      setProgress((value) => (value >= 90 ? value : Math.min(90, value + 5 + Math.random() * 6)));
    }, 160);
    const safety = window.setTimeout(() => setVisible(false), 8000);
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(safety);
    };
  }, [visible]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as HTMLElement | null)?.closest("a");
      if (!anchor || !isInternalNavigation(anchor, pathname)) return;
      show();
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [pathname]);

  if (!visible) return null;

  const offset = RING_C - (Math.min(progress, 100) / 100) * RING_C;

  return (
    <div
      className="page-loader fixed inset-0 z-[70] flex items-center justify-center overflow-hidden px-4"
      role="status"
      aria-live="polite"
      aria-label="در حال آماده‌سازی صفحه"
    >
      <div className="page-loader-grid pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="page-loader-ambient page-loader-ambient-a pointer-events-none absolute" aria-hidden="true" />
      <div className="page-loader-ambient page-loader-ambient-b pointer-events-none absolute" aria-hidden="true" />

      <section className="page-loader-card relative z-10 flex w-full max-w-[26rem] flex-col items-center rounded-[2rem] border px-7 py-8 sm:px-10 sm:py-9">
        <div className="relative mb-6 flex h-44 w-44 items-center justify-center">
          <div className="page-loader-halo absolute inset-6 rounded-full" />
          <div className="page-loader-orbit absolute inset-1 rounded-full" />
          <div className="page-loader-orbit-inner absolute inset-4 rounded-full" />
          <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
            <defs>
              <linearGradient id="fadak-loader-gradient" x1="1" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#14a3a2" />
                <stop offset="62%" stopColor="#0e7c7b" />
                <stop offset="100%" stopColor="#c9a227" />
              </linearGradient>
            </defs>
            <circle className="page-loader-ring-track" cx="60" cy="60" r={RING_R} fill="none" strokeWidth="2.5" />
            <circle
              className="page-loader-ring-progress"
              cx="60"
              cy="60"
              r={RING_R}
              fill="none"
              stroke="url(#fadak-loader-gradient)"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={RING_C}
              strokeDashoffset={offset}
            />
          </svg>
          <div className="page-loader-logo-shell relative z-10 flex h-24 w-24 items-center justify-center rounded-[2rem]">
            <Image src="/brand/fadak-mark.png" alt="" width={64} height={64} className="h-16 w-16 rounded-full object-contain" priority />
          </div>
        </div>

        <Image
          src={theme === "light" ? "/brand/fadak-wordmark-ink.png" : "/brand/fadak-wordmark.png"}
          alt="فدک"
          width={224}
          height={81}
          className="page-loader-wordmark h-auto w-40 object-contain"
          priority
        />

        <div className="mt-6 w-full">
          <div className="flex items-center justify-between gap-3">
            <p className="page-loader-title text-sm font-extrabold">در حال آماده‌سازی صفحه</p>
            <span className="page-loader-percent shrink-0 text-xs font-bold tabular-nums">{Math.round(Math.min(progress, 100))}%</span>
          </div>
          <div
            className="page-loader-track mt-3 h-2 w-full overflow-hidden rounded-full"
            role="progressbar"
            aria-label="پیشرفت آماده‌سازی صفحه"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(Math.min(progress, 100))}
          >
            <div className="page-loader-progress relative h-full rounded-full transition-[width] duration-200" style={{ width: `${Math.min(progress, 100)}%` }}>
              <span className="page-loader-shimmer absolute inset-y-0 w-12" aria-hidden="true" />
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <span className="page-loader-status-dot h-1.5 w-1.5 rounded-full" aria-hidden="true" />
            <p className="page-loader-sub text-xs">لحظه‌ای با ما بمانید</p>
          </div>
        </div>
      </section>
    </div>
  );
}
