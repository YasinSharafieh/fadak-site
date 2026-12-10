import ShareButton from "@/components/ShareButton";
import FadakIcon from "@/components/FadakIcon";
import PageHeading from "@/components/PageHeading";

export const metadata = { title: "پخش زنده | فدک" };
export const instant = false;

const LIVE_EMBED = "https://www.aparat.com/embed/live/fadakinfo/vt/frame";
const LIVE_PAGE = "https://www.aparat.com/fadakinfo/live";

export default function LivePage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 animate-fade-in">
      <PageHeading
        icon="live"
        kicker="همراه مراسم باشید"
        title="پخش زنده"
        description="پخش مراسم هیئت فدائیان حضرت زهرا (س) از کانال آپارات فدک."
      />

      <div className="gold-frame mt-6 overflow-hidden rounded-3xl bg-black shadow-2xl">
        <div className="relative aspect-video w-full bg-black">
          <iframe
            src={LIVE_EMBED}
            title="پخش زنده فدک"
            className="absolute inset-0 h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
        <a href={LIVE_PAGE} target="_blank" rel="noopener noreferrer" className="btn-green inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm">
          <FadakIcon name="external" size={15} />آپارات فدک
        </a>
        <ShareButton title="پخش زنده فدک" path="/live" />
      </div>
    </div>
  );
}
