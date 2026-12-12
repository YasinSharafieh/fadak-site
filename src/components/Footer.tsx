import Link from "next/link";
import { fadakAddress, fadakMapUrl } from "@/data/mock";
import ThemeImage from "@/components/ThemeImage";
import FadakIcon, { type FadakIconName } from "@/components/FadakIcon";

const quickLinks: { href: string; label: string; icon: FadakIconName }[] = [
  { href: "/events", label: "مراسم آینده", icon: "calendar" },
  { href: "/archive", label: "آرشیو مراسم", icon: "archive" },
  { href: "/audio", label: "کتابخانه صوتی", icon: "headphones" },
  { href: "/videos", label: "نماهنگ‌ها", icon: "video" },
  { href: "/poems", label: "متن شعر", icon: "poem" },
  { href: "/reels", label: "ریلز فدک", icon: "reels" },
  { href: "/gallery", label: "گالری تصاویر", icon: "gallery" },
  { href: "/collections", label: "مجموعه‌ها", icon: "collection" },
  { href: "/about-heyat", label: "حسینیه", icon: "mosque" },
  { href: "/about-taheri", label: "رسانه", icon: "media" },
];

const partnerLinks = [
  { href: "https://noorieh.ir/", label: "پایگاه اطلاع‌رسانی نوریه" },
  { href: "https://gharaar.net/", label: "کاروان قرار بی‌قرارها" },
  { href: "https://leader.ir/", label: "پایگاه رهبر معظم انقلاب" },
  { href: "https://farsi.khamenei.ir/", label: "پایگاه رهبر شهید انقلاب" },
  { href: "https://fotros.ir/", label: "پایگاه اطلاع‌رسانی فطرس" },
];

export default function Footer() {
  return (
    <footer data-motion="fade" className="site-footer mt-16 border-t border-white/10 bg-black text-white">
      <div className="mx-auto max-w-7xl px-4 py-10 md:py-12">
        <div className="footer-layout grid items-center gap-9 lg:grid-cols-[minmax(0,0.9fr)_minmax(15rem,0.9fr)_minmax(0,1.5fr)] lg:gap-8">
          <section className="footer-info-card min-w-0">
            <h3 className="footer-heading"><span><FadakIcon name="mapPin" size={17} /></span>نشانی حسینیه</h3>
            <p className="footer-copy mt-3 text-sm leading-7">{fadakAddress}</p>
            <a href={fadakMapUrl} target="_blank" rel="noopener noreferrer" className="footer-map-link mt-4 inline-flex min-h-11 items-center gap-2 rounded-full px-4 py-2 text-sm font-bold">
              <FadakIcon name="route" size={17} />مسیریابی
            </a>
          </section>

          <div className="footer-brand-column flex min-w-0 flex-col items-center text-center">
            <div className="flex min-h-24 flex-wrap items-center justify-center gap-4">
              <ThemeImage darkSrc="/brand/fadak-wordmark.png" lightSrc="/brand/fadak-wordmark-ink.png" alt="فدک" className="h-12 w-auto max-w-[9rem] object-contain sm:h-14" />
              <ThemeImage darkSrc="/brand/heyat-mark.png" lightSrc="/brand/heyat-mark-ink.png" alt="هیئت فدائیان حضرت زهرا (س)" className="h-20 w-auto max-w-[8rem] object-contain" />
            </div>
            <p className="footer-copy mt-3 max-w-sm text-sm leading-7">
              پایگاه حفظ و نشر آثار کربلایی حسین طاهری و هیأت فدائیان حضرت زهرا (س) — آرشیو زنده و مرجع دیجیتال.
            </p>
          </div>

          <div className="footer-links-side grid min-w-0 gap-7 sm:grid-cols-2 sm:gap-5">
            <section className="min-w-0">
              <h3 className="footer-heading"><span><FadakIcon name="archive" size={17} /></span>دسترسی سریع</h3>
              <ul className="footer-link-grid mt-3">
                {quickLinks.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="footer-link min-h-10">
                      <FadakIcon name={item.icon} size={15} />{item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>

            <section className="min-w-0">
              <h3 className="footer-heading"><span><FadakIcon name="globe" size={17} /></span>پیوندهای مرتبط</h3>
              <ul className="mt-3 space-y-1.5 text-sm">
                {partnerLinks.map((item) => (
                  <li key={item.href}>
                    <a href={item.href} target="_blank" rel="noopener noreferrer" className="footer-partner-link min-h-10">
                      <span>{item.label}</span><FadakIcon name="external" size={13} />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>

        <div className="footer-bottom mt-9 flex flex-col items-center justify-between gap-2 border-t border-white/10 pt-5 text-center text-sm sm:flex-row sm:text-right">
          <p>هیأت فدائیان حضرت زهرا (س) — تمامی حقوق محفوظ است.</p>
        </div>
      </div>
    </footer>
  );
}
