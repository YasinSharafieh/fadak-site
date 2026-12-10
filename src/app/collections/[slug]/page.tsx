import Link from "next/link";
import { collections } from "@/data/mock";
import FadakIcon from "@/components/FadakIcon";
import PageHeading from "@/components/PageHeading";

export const instant = false;

export default async function CollectionDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const collection = collections.find((c) => c.slug === slug);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 animate-fade-in">
      <Link href="/collections" className="page-back-link"><FadakIcon name="arrowRight" size={15} />بازگشت به مجموعه‌ها</Link>

      <PageHeading
        className="mt-5"
        icon="collection"
        kicker="مجموعهٔ موضوعی"
        title={collection?.name || "مجموعه"}
        description={`آرشیو آثار ${collection?.name || "این مناسبت"}`}
      />

      <div data-motion="lift" className="collection-empty-state gold-frame mt-10 rounded-3xl bg-[#1a1a1a] p-8 text-center">
        <span className="collection-empty-icon"><FadakIcon name="archive" size={25} /></span>
        <p className="mt-4 text-white/70">محتوای این مجموعه به‌زودی اضافه می‌شود.</p>
        <Link href="/archive" className="btn-green mt-5 inline-flex items-center gap-2 rounded-full px-6 py-3">
          <FadakIcon name="archive" size={17} />مشاهده آرشیو مراسم‌ها
        </Link>
      </div>
    </div>
  );
}
