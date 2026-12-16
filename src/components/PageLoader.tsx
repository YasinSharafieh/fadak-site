"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Image from "next/image";
import { useTheme } from "@/context/ThemeContext";

const MIN_MS = 700;
const EXIT_MS = 280;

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

/** لودینگ صفحات: انیمیشن حلقه‌ایِ بی‌انتها با نشان فدک؛ بدون درصد و پیشرفت ساختگی. */
export default function PageLoader() {
  const pathname = usePathname();
  const { theme } = useTheme();
  const [visible, setVisible] = useState(true);
  const [leaving, setLeaving] = useState(false);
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
    setLeaving(false);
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
      setLeaving(true);
      hideTimer.current = window.setTimeout(() => {
        setVisible(false);
        setLeaving(false);
        hideTimer.current = null;
      }, EXIT_MS);
    }, wait);
  };

  useEffect(() => {
    scheduleHide();
    return clearHide;
  }, [pathname]);

  // این عدد فقط «شبکهٔ اطمینان» است: اگر ناوبری به هر دلیلی هرگز کامل نشود،
  // لودر نباید صفحه را برای همیشه بپوشاند. باید بزرگ‌تر از کندترین رندر معمول
  // (رندر سروری صفحه + پاسخ آرام) باشد تا کاربر وسط ناوبریِ در حال انجام،
  // پوشش را از دست ندهد و صفحه «بی‌واکنش» به نظر نرسد.
  const SAFETY_MS = 15_000;

  useEffect(() => {
    if (!visible) return;
    const safety = window.setTimeout(() => {
      clearHide();
      setLeaving(true);
      hideTimer.current = window.setTimeout(() => {
        setVisible(false);
        setLeaving(false);
        hideTimer.current = null;
      }, EXIT_MS);
    }, SAFETY_MS);
    return () => {
      window.clearTimeout(safety);
      clearHide();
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

  return (
    <div
      className={`page-loader fixed inset-0 z-[70] grid place-items-center overflow-hidden px-4 ${leaving ? "page-loader-leaving" : ""}`}
      style={{ position: "fixed", inset: 0, display: "grid", placeItems: "center", boxSizing: "border-box", paddingInline: "1rem" }}
      role="status"
      aria-live="polite"
      aria-label="در حال بارگذاری"
    >
      <div className="page-loader-grid pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="page-loader-ambient page-loader-ambient-a pointer-events-none absolute" aria-hidden="true" />
      <div className="page-loader-ambient page-loader-ambient-b pointer-events-none absolute" aria-hidden="true" />

      <div
        className="page-loader-stage relative z-10 flex flex-col items-center justify-center text-center"
        style={{ position: "relative", zIndex: 10, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", width: "max-content", maxWidth: "100%", marginInline: "auto", textAlign: "center" }}
      >
        <div
          className="page-loader-emblem relative flex h-44 w-44 items-center justify-center"
          style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center", width: "176px", height: "176px", flex: "0 0 176px", marginInline: "auto", marginBottom: "28px" }}
        >
          <div className="page-loader-halo absolute inset-8 rounded-full" />
          <div className="page-loader-orbit absolute inset-1 rounded-full" />
          <div className="page-loader-orbit-inner absolute inset-4 rounded-full" />
          <div
            className="page-loader-logo-shell relative z-10 flex h-24 w-24 items-center justify-center rounded-[2rem]"
            style={{ position: "relative", zIndex: 10, display: "flex", alignItems: "center", justifyContent: "center", width: "96px", height: "96px", borderRadius: "2rem" }}
          >
            <Image src="/brand/fadak-mark.png" alt="" width={64} height={64} className="h-16 w-16 rounded-full object-contain" priority />
          </div>
        </div>
        <Image
          src={theme === "light" ? "/brand/fadak-wordmark-ink.png" : "/brand/fadak-wordmark.png"}
          alt="فدک"
          width={224}
          height={81}
          className="page-loader-wordmark mt-7 h-auto w-40 object-contain"
          style={{ display: "block", width: "160px", height: "58px", maxWidth: "100%", marginInline: "auto", marginTop: "28px" }}
          priority
        />
      </div>
    </div>
  );
}
