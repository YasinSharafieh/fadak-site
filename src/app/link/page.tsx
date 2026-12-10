import { socialLinks } from "@/data/mock";
import FadakIcon, { type FadakIconName } from "@/components/FadakIcon";

function networkIcon(name: string): FadakIconName {
  if (name.includes("اینستاگرام")) return "instagram";
  if (name.includes("تلگرام")) return "plane";
  if (name.includes("آپارات")) return "video";
  if (name.includes("یوتیوب")) return "youtube";
  if (name.includes("نوریه")) return "mosque";
  if (name.includes("قرار")) return "route";
  return "globe";
}

export default function LinkPage() {
  return (
    <div className="link-page mx-auto max-w-2xl px-4 py-12 animate-fade-in">
      <div className="link-page-header text-center">
        <div className="link-page-mark mx-auto flex h-24 w-24 items-center justify-center rounded-full text-4xl font-extrabold">ف</div>
        <p className="page-kicker mt-5">رسانه‌های رسمی</p>
        <h1 className="link-page-title mt-1">کربلایی حسین طاهری</h1>
        <p className="mt-2 text-sm text-white/70">هیأت فدائیان حضرت زهرا (س) | فدک</p>
        <p className="mt-1 text-xs text-white/60">همهٔ شبکه‌های اجتماعی در یک صفحه</p>
      </div>

      <div className="mt-8 space-y-3">
        {socialLinks.map((link) => (
          <a
            key={link.name}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className="link-social-card card-hover flex items-center gap-4 rounded-2xl p-4 shadow"
          >
            <span className="link-social-icon"><FadakIcon name={networkIcon(link.name)} size={21} /></span>
            <span className="flex-1 font-bold">{link.name}</span>
            <FadakIcon name="arrowLeft" size={17} className="link-social-arrow" />
          </a>
        ))}
      </div>

      <div className="link-zil-card mt-8 rounded-2xl p-6 text-center">
        <p className="font-bold">زیلینک رسمی طاهری‌نت</p>
        <a href="https://zil.ink/taheri_net" target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-2 rounded-full px-6 py-2 font-bold">
          <FadakIcon name="external" size={15} />zil.ink/taheri_net
        </a>
      </div>

      <a href="https://gharaar.net/" target="_blank" rel="noopener noreferrer" className="link-gharaar-card card-hover mt-6 block rounded-2xl p-6 text-center text-white">
        <span className="link-social-icon mx-auto"><FadakIcon name="route" size={22} /></span>
        <div className="mt-3 text-lg font-extrabold">قرار بی‌قرارها</div>
        <p className="mt-1 text-sm text-white/80">ثبت‌نام رایگان سفر به عتبات و عالیات</p>
      </a>
    </div>
  );
}
