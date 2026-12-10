import { fadakMapUrl } from "@/data/mock";
import ThemeImage from "@/components/ThemeImage";
import FadakIcon from "@/components/FadakIcon";
import PageHeading from "@/components/PageHeading";

export default function AboutHeyatPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 animate-fade-in">
      <div data-motion="fade" className="heyat-brand-lockup text-center">
        <ThemeImage darkSrc="/brand/heyat-mark.png" lightSrc="/brand/heyat-mark-ink.png" alt="هیئت فدائیان حضرت زهرا (س)" className="mx-auto h-40 w-auto object-contain sm:h-52" />
        <ThemeImage darkSrc="/brand/fadak-wordmark.png" lightSrc="/brand/fadak-wordmark-ink.png" alt="فدک" className="mx-auto mt-4 h-14 w-auto object-contain sm:h-16" />
      </div>
      <PageHeading
        className="mt-6"
        icon="mosque"
        kicker="آشنایی با حسینیه"
        title="هیأت فدائیان حضرت زهرا (س)"
        description="فدک — پایگاه حفظ و نشر آثار"
      />

      <div data-motion="rise" className="gold-frame mt-10 rounded-3xl bg-[#1a1a1a] p-8 md:p-10">
        <h2 className="page-section-title"><FadakIcon name="users" size={19} />درباره هیئت</h2>
        <div className="poem-text mt-4 space-y-4 leading-loose text-white/70/90">
          <p>
            هیأت فدائیان حضرت زهرا (س) با هدف حفظ و نشر فرهنگ اهل بیت (ع) و برگزاری مراسم‌های مذهبی فعالیت می‌کند.
          </p>
          <p>
            مراسم‌های روضه هفتگی این هیئت هر سه‌شنبه در حسینیه سیدالشهدا (ع) تهران برگزار می‌شود.
          </p>
          <p>
            فدک به‌عنوان پایگاه دیجیتال هیئت، آرشیو کامل مراسم‌ها، صوت‌ها، ویدیوها و اشعار را در اختیار علاقه‌مندان قرار می‌دهد.
          </p>
        </div>
      </div>

      <div data-motion="rise" className="gold-frame mt-6 rounded-3xl bg-[#1a1a1a] p-8">
        <h2 className="page-section-title"><FadakIcon name="mapPin" size={19} />نشانی حسینیه</h2>
        <p className="mt-3 leading-7 text-white/70/80">
          تهران، میدان هفتم تیر، خیابان مفتح جنوبی، خیابان ورزنده (جنب ورزشگاه شهید شیرودی)، خیابان ملک الشعراء بهار، حسینیه سیدالشهدا (ع)
        </p>
        <a href={fadakMapUrl} target="_blank" rel="noopener noreferrer" className="btn-green mt-4 inline-flex items-center gap-2 rounded-full px-6 py-3">
          <FadakIcon name="route" size={17} />مسیریابی
        </a>
      </div>

      <div data-motion-stagger="lift" className="about-action-grid mt-8 grid gap-4 md:grid-cols-3">
        <a href="/khadam" className="about-action-card card-hover rounded-2xl p-6 text-center text-white">
          <span className="about-action-icon"><FadakIcon name="users" size={23} /></span>
          <div className="mt-3 font-extrabold">خادم شوید</div>
        </a>
        <a href="/donate" className="about-action-card card-hover rounded-2xl p-6 text-center text-white">
          <span className="about-action-icon"><FadakIcon name="handHeart" size={23} /></span>
          <div className="mt-3 font-extrabold">کمک کنید</div>
        </a>
        <a href="https://gharaar.net/" target="_blank" rel="noopener noreferrer" className="about-action-card card-hover rounded-2xl p-6 text-center text-white">
          <span className="about-action-icon"><FadakIcon name="plane" size={23} /></span>
          <div className="mt-3 font-extrabold">قرار بی‌قرارها</div>
        </a>
      </div>
    </div>
  );
}
