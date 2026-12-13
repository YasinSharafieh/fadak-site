"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { usePathname } from "next/navigation";
import { useTheme } from "@/context/ThemeContext";
import ThemeImage from "@/components/ThemeImage";
import TodayDates from "@/components/TodayDates";
import FadakIcon, { type FadakIconName } from "@/components/FadakIcon";

const mainNav: { href: string; label: string; icon: FadakIconName; reels?: boolean }[] = [
  { href: "/", label: "خانه", icon: "home" },
  { href: "/events", label: "مراسم آینده", icon: "calendar" },
  { href: "/live", label: "پخش زنده", icon: "live" },
  { href: "/reels", label: "ریلز", icon: "reels", reels: true },
  { href: "/about-heyat", label: "حسینیه", icon: "mosque" },
  { href: "/about-taheri", label: "رسانه", icon: "media" },
];

const archiveLinks: { href: string; label: string; note: string; icon: FadakIconName }[] = [
  { href: "/archive", label: "آرشیو مراسم", note: "مجلس‌ها و آلبوم‌های هر شب", icon: "archive" },
  { href: "/audio", label: "کتابخانه صوتی", note: "صوت‌های ثبت‌شده در آرشیو", icon: "headphones" },
  { href: "/videos", label: "نماهنگ‌ها", note: "ویدیوها و آثار تصویری", icon: "video" },
  { href: "/poems", label: "متن شعر", note: "شعرهای همراه هر مراسم", icon: "poem" },
  { href: "/gallery", label: "گالری تصاویر", note: "عکس‌های ثبت‌شده از مراسم‌ها", icon: "gallery" },
];

function SunIcon() {
  return <FadakIcon name="sun" size={18} strokeWidth={1.8} />;
}

function MoonIcon() {
  return <FadakIcon name="moon" size={18} strokeWidth={1.8} />;
}

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export default function Header() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [mobileArchiveOpen, setMobileArchiveOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [accountName, setAccountName] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const { theme, toggle } = useTheme();
  const headerRef = useRef<HTMLElement | null>(null);
  const desktopArchiveRef = useRef<HTMLDivElement | null>(null);
  const mobileArchiveRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let ignore = false;
    let loading = false;

    async function load() {
      if (loading) return;
      loading = true;
      try {
        const res = await fetch("/api/auth/me", {
          cache: "no-store",
          credentials: "same-origin",
          headers: { Accept: "application/json" },
        });
        if (!res.ok) return;
        const data = (await res.json().catch(() => null)) as
          | { user?: { username?: string; role?: string } | null }
          | null;
        if (ignore || !data) return;
        if (data.user === null) {
          setAccountName(null);
          setIsAdmin(false);
          return;
        }
        if (data.user && typeof data.user.username === "string") {
          setAccountName(data.user.username);
          setIsAdmin(data.user.role === "admin");
        }
      } catch {
        // A temporary API/network failure is not a logout; keep the last confirmed account.
      } finally {
        loading = false;
      }
    }

    const refreshAccount = () => { void load(); };
    void load();
    window.addEventListener("focus", refreshAccount);
    window.addEventListener("pageshow", refreshAccount);
    return () => {
      ignore = true;
      window.removeEventListener("focus", refreshAccount);
      window.removeEventListener("pageshow", refreshAccount);
    };
  }, [pathname]);

  useEffect(() => {
    const node = headerRef.current;
    if (!node) return;
    const apply = () => {
      document.documentElement.style.setProperty("--site-header-h", `${node.offsetHeight}px`);
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(node);
    return () => observer.disconnect();
  }, [mobileOpen, searchOpen, archiveOpen, mobileArchiveOpen]);

  useEffect(() => {
    if (!archiveOpen && !mobileArchiveOpen) return;
    const closeIfOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (desktopArchiveRef.current?.contains(target) || mobileArchiveRef.current?.contains(target)) return;
      setArchiveOpen(false);
      setMobileArchiveOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setArchiveOpen(false);
        setMobileArchiveOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeIfOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeIfOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [archiveOpen, mobileArchiveOpen]);

  const closeMenus = () => {
    setMobileOpen(false);
    setSearchOpen(false);
    setArchiveOpen(false);
    setMobileArchiveOpen(false);
  };

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (searchQuery.trim()) {
      closeMenus();
      window.location.href = `/search?q=${encodeURIComponent(searchQuery)}`;
    }
  };

  const openReelsFromStart = (event: MouseEvent<HTMLAnchorElement>) => {
    closeMenus();
    try {
      sessionStorage.setItem("fadak-reels-from-nav", "1");
    } catch {
      /* نشست در دسترس نیست */
    }
    window.dispatchEvent(new Event("fadak-reels-from-start"));
    if (window.location.pathname === "/reels") event.preventDefault();
  };

  const handleNavClick = (item: (typeof mainNav)[number]) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (item.reels) {
      openReelsFromStart(event);
      return;
    }
    closeMenus();
  };

  const renderArchiveLinks = (mobile = false) => (
    <div className={mobile ? "mobile-archive-links" : "site-dropdown-panel"} id={mobile ? "mobile-archive-links" : "desktop-archive-links"}>
      {archiveLinks.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={isActive(pathname, item.href) ? "page" : undefined}
          onClick={closeMenus}
          className={mobile ? "mobile-archive-link" : "site-dropdown-link"}
        >
          <span className="site-dropdown-icon"><FadakIcon name={item.icon} size={18} /></span>
          <span className="site-dropdown-copy">
            <span className="site-dropdown-title">{item.label}</span>
            <span className="site-dropdown-note">{item.note}</span>
          </span>
          <FadakIcon name="arrowLeft" size={15} className="site-dropdown-arrow" />
        </Link>
      ))}
    </div>
  );

  return (
    <header
      ref={headerRef}
      data-menu-open={mobileOpen || searchOpen || archiveOpen || mobileArchiveOpen ? "true" : "false"}
      className="site-header sticky top-0 z-40 border-b border-white/10 bg-black text-white"
    >
      <TodayDates />
      <div className="mx-auto max-w-7xl px-3 sm:px-4">
        <div className="site-header-main flex items-center justify-between gap-2 py-2 sm:gap-3 sm:py-2.5">
          <div className="site-header-brand-group flex min-w-0 items-center gap-1.5 sm:gap-2">
            <Link href="/" onClick={closeMenus} className="site-header-brand-link flex min-w-0 shrink items-center" aria-label="فدک — خانه">
              <ThemeImage
                darkSrc="/brand/fadak-wordmark.png"
                lightSrc="/brand/fadak-wordmark-ink.png"
                alt="فدک"
                className="h-8 w-auto max-w-[4.4rem] object-contain min-[400px]:h-9 min-[400px]:max-w-[6.4rem] sm:h-11 sm:max-w-none lg:h-14"
              />
            </Link>
            <a
              href="https://leader.ir/"
              onClick={closeMenus}
              className="daily-hadith-header-link"
              title="وب‌سایت leader.ir"
              aria-label="رفتن به وب‌سایت leader.ir"
            >
              <Image
                src="/brand/hadith-header-avatar.webp"
                alt=""
                width={512}
                height={512}
                sizes="(max-width: 399px) 44px, 56px"
                className="daily-hadith-header-image"
              />
            </a>
            <Link href="/" onClick={closeMenus} className="site-home-chip hidden h-11 shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 text-xs font-bold md:inline-flex lg:hidden" aria-label="خانه">
              <FadakIcon name="home" size={14} />خانه
            </Link>
          </div>

          <div className="site-header-actions flex shrink-0 items-center gap-1 sm:gap-1.5">
            <form onSubmit={handleSearch} className="hidden md:block">
              <label htmlFor="header-search" className="sr-only">جستجو</label>
              <div className="header-search-wrap relative">
                <input
                  id="header-search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="جستجو در فدک..."
                  className="header-search w-36 rounded-full border border-white/15 bg-white/10 py-2 pe-9 ps-3 text-xs text-white outline-none placeholder:text-white/50 lg:w-48"
                />
                <button type="submit" aria-label="جستجو" title="جستجو" className="header-search-button absolute end-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[#14a3a2] transition hover:bg-[#0e7c7b] hover:text-white">
                  <FadakIcon name="search" size={15} strokeWidth={2.2} />
                </button>
              </div>
            </form>
            <button
              type="button"
              onClick={() => {
                setSearchOpen((open) => !open);
                setMobileOpen(false);
                setArchiveOpen(false);
              }}
              className={`icon-control flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 md:hidden ${searchOpen ? "is-active" : ""}`}
              aria-label={searchOpen ? "بستن جستجو" : "جستجو"}
              aria-expanded={searchOpen}
            >
              <FadakIcon name={searchOpen ? "close" : "search"} size={16} />
            </button>
            {isAdmin && (
              <Link href="/admin" onClick={closeMenus} className="header-admin-link hidden h-9 items-center gap-1.5 rounded-full border border-[#c9a227]/50 px-3 text-xs font-bold text-[#c9a227] sm:flex">
                <FadakIcon name="shield" size={15} />مدیریت
              </Link>
            )}
            <Link
              href={accountName ? "/account" : "/login"}
              onClick={closeMenus}
              title={accountName || "ورود"}
              aria-label={accountName || "ورود"}
              className="header-account-link flex h-11 w-11 shrink-0 items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2 text-xs font-bold sm:w-auto sm:px-3"
            >
              <FadakIcon name="account" size={15} />
              <span className="hidden max-w-[7.5rem] truncate sm:inline">{accountName || "ورود"}</span>
            </Link>
            <button
              type="button"
              onClick={toggle}
              aria-label={theme === "dark" ? "حالت روز" : "حالت شب"}
              title={theme === "dark" ? "حالت روز" : "حالت شب"}
              className="icon-control flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10"
            >
              {theme === "dark" ? <SunIcon /> : <MoonIcon />}
            </button>
            <div className="hidden shrink-0 items-center gap-1 lg:flex">
              <a href="https://noorieh.ir/" target="_blank" rel="noopener noreferrer" title="پایگاه اطلاع‌رسانی نوریه" aria-label="پایگاه اطلاع‌رسانی نوریه" className="partner-mark">
                <ThemeImage darkSrc="/brand/noorieh-logo.png" lightSrc="/brand/noorieh-logo-ink.png" alt="" className="h-5 w-auto max-w-[3.6rem] object-contain sm:h-[1.35rem] sm:max-w-[4.1rem]" />
                <span className="partner-tip">نوریه</span>
              </a>
              <a href="https://gharaar.net/" target="_blank" rel="noopener noreferrer" title="قرار بی‌قرارها" aria-label="قرار بی‌قرارها" className="partner-mark partner-mark-square">
                <img src="/brand/gharar-mark.png" alt="" className="h-7 w-7 object-contain" />
                <span className="partner-tip">قرار بی‌قرارها</span>
              </a>
            </div>
            <Link href="/donate" onClick={closeMenus} className="btn-green header-donate hidden items-center gap-2 rounded-full px-4 py-2 text-sm sm:flex">
              <FadakIcon name="handHeart" size={17} />حمایت از هیئت
            </Link>
            <button
              type="button"
              onClick={() => {
                setMobileOpen((open) => !open);
                setSearchOpen(false);
                setMobileArchiveOpen(false);
              }}
              className="icon-control flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 xl:hidden"
              aria-label={mobileOpen ? "بستن منو" : "باز کردن منو"}
              aria-expanded={mobileOpen}
              aria-controls="mobile-site-menu"
            >
              <FadakIcon name={mobileOpen ? "close" : "menu"} size={18} />
            </button>
          </div>
        </div>

        {searchOpen && (
          <form onSubmit={handleSearch} className="header-mobile-search pb-3 md:hidden">
            <label htmlFor="header-mobile-search" className="sr-only">جستجو در فدک</label>
            <div className="relative max-w-xl">
              <input
                id="header-mobile-search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="جستجو در مراسم، صوت و شعر..."
                className="w-full rounded-2xl border border-white/15 bg-white/10 py-3 pe-11 ps-4 text-sm text-white placeholder:text-white/50"
                autoFocus
              />
              <button type="submit" aria-label="جستجو" className="header-search-button absolute end-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-xl text-[#14a3a2] transition hover:bg-[#0e7c7b] hover:text-white">
                <FadakIcon name="search" size={17} />
              </button>
            </div>
          </form>
        )}

        <nav className="site-primary-nav hidden items-center gap-1 border-t border-white/10 py-2 xl:flex" aria-label="ناوبری اصلی">
          {mainNav.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={handleNavClick(item)}
                aria-current={active ? "page" : undefined}
                className={`site-nav-link ${active ? "is-active" : ""} ${item.reels ? "site-nav-reels" : ""}`}
              >
                <FadakIcon name={item.icon} size={17} />
                <span>{item.label}</span>
              </Link>
            );
          })}
          <div className="site-nav-dropdown" ref={desktopArchiveRef}>
            <button
              type="button"
              onClick={() => setArchiveOpen((open) => !open)}
              className={`site-nav-link ${archiveLinks.some((item) => isActive(pathname, item.href)) || archiveOpen ? "is-active" : ""}`}
              aria-expanded={archiveOpen}
              aria-controls="desktop-archive-links"
            >
              <FadakIcon name="archive" size={17} />
              <span>آرشیو</span>
              <FadakIcon name="chevronDown" size={14} className={`site-nav-chevron ${archiveOpen ? "is-open" : ""}`} />
            </button>
            {archiveOpen && renderArchiveLinks()}
          </div>
        </nav>

        {mobileOpen && (
          <nav id="mobile-site-menu" className="mobile-site-menu border-t border-white/10 py-4 xl:hidden" aria-label="ناوبری موبایل">
            {isAdmin && (
              <Link href="/admin" onClick={closeMenus} className="mobile-admin-link mb-3 flex items-center gap-2 rounded-2xl border border-[#c9a227]/40 px-4 py-3 text-sm font-bold text-[#c9a227]">
                <FadakIcon name="shield" size={17} />ورود به مدیریت
              </Link>
            )}
            <div className="mobile-nav-grid">
              {mainNav.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={handleNavClick(item)}
                    aria-current={active ? "page" : undefined}
                    className={`mobile-nav-card ${active ? "is-active" : ""} ${item.reels ? "mobile-nav-reels" : ""}`}
                  >
                    <span className="mobile-nav-icon"><FadakIcon name={item.icon} size={19} /></span>
                    <span>{item.label}</span>
                    <FadakIcon name="arrowLeft" size={14} className="mobile-nav-arrow" />
                  </Link>
                );
              })}
            </div>
            <div className="mobile-archive-group" ref={mobileArchiveRef}>
              <button
                type="button"
                onClick={() => setMobileArchiveOpen((open) => !open)}
                className={`mobile-archive-toggle ${archiveLinks.some((item) => isActive(pathname, item.href)) ? "is-active" : ""}`}
                aria-expanded={mobileArchiveOpen}
                aria-controls="mobile-archive-links"
              >
                <span className="mobile-nav-icon"><FadakIcon name="archive" size={19} /></span>
                <span>آرشیو رسانه و مراسم</span>
                <FadakIcon name="chevronDown" size={17} className={`site-nav-chevron ${mobileArchiveOpen ? "is-open" : ""}`} />
              </button>
              {mobileArchiveOpen && renderArchiveLinks(true)}
            </div>
            <div className="mobile-menu-actions mt-3 grid grid-cols-2 gap-2">
              <Link href="/donate" onClick={closeMenus} className="btn-green flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-bold"><FadakIcon name="handHeart" size={18} />حمایت از هیئت</Link>
              <Link href={accountName ? "/account" : "/login"} onClick={closeMenus} className="mobile-secondary-action flex items-center justify-center gap-2 rounded-2xl border border-white/15 px-4 py-3 text-sm font-bold"><FadakIcon name="account" size={18} />{accountName ? "حساب من" : "ورود"}</Link>
            </div>
            <div className="mt-4 flex items-center justify-center gap-2 border-t border-white/10 pt-4 lg:hidden">
              <a href="https://noorieh.ir/" target="_blank" rel="noopener noreferrer" className="mobile-partner-link inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-2 text-xs font-bold">
                <ThemeImage darkSrc="/brand/noorieh-logo.png" lightSrc="/brand/noorieh-logo-ink.png" alt="" className="h-4 w-auto max-w-[3.2rem] object-contain" />نوریه
              </a>
              <a href="https://gharaar.net/" target="_blank" rel="noopener noreferrer" className="mobile-partner-link inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-2 text-xs font-bold">
                <img src="/brand/gharar-mark.png" alt="" className="h-5 w-5 object-contain" />قرار بی‌قرارها
              </a>
            </div>
          </nav>
        )}
      </div>
      <style>{`
        .partner-mark {
          position: relative; display: flex; height: 2rem; align-items: center; justify-content: center;
          border-radius: .7rem; border: 1px solid rgba(255,255,255,.16); background: rgba(255,255,255,.1);
          padding: 0 .35rem; backdrop-filter: blur(8px); transition: border-color .2s ease, background .2s ease, transform .2s ease;
        }
        .partner-mark-square { width: 2.25rem; height: 2.25rem; padding: 0; }
        .partner-mark:hover, .partner-mark:focus-visible { border-color: rgba(201,162,39,.75); background: rgba(255,255,255,.16); transform: translateY(-1px); outline: none; }
        .partner-tip { position: absolute; top: calc(100% + .35rem); left: 50%; z-index: 50; transform: translateX(-50%); white-space: nowrap;
          border-radius: 999px; border: 1px solid rgba(201,162,39,.55); background: #141210; color: #fff; padding: .18rem .5rem; font-size: 10px; font-weight: 800; opacity: 0; pointer-events: none; box-shadow: 0 8px 18px rgba(0,0,0,.28); }
        .partner-mark:hover .partner-tip, .partner-mark:focus-visible .partner-tip { opacity: 1; }
        html[data-theme="light"] .partner-mark { border-color: rgba(28,25,21,.14); background: rgba(255,255,255,.72); }
        html[data-theme="light"] .partner-mark:hover, html[data-theme="light"] .partner-mark:focus-visible { border-color: rgba(201,162,39,.8); background: #fff; }
      `}</style>
    </header>
  );
}
