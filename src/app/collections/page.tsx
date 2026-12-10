import Link from "next/link";
import { collections } from "@/data/mock";
import FadakIcon from "@/components/FadakIcon";
import PageHeading from "@/components/PageHeading";

export default function CollectionsPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 animate-fade-in">
      <PageHeading
        icon="collection"
        kicker="مناسبت‌ها و موضوع‌ها"
        title="مجموعه‌ها"
        description="آرشیو مراسم‌ها را بر اساس مناسبت پیدا کنید؛ هر مجموعه صفحهٔ اختصاصی خودش را دارد."
      />

      <div data-motion-stagger="slide" className="collection-grid mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {collections.map((col, index) => (
          <Link
            key={col.slug}
            href={`/collections/${col.slug}`}
            className={`collection-card card-hover group relative overflow-hidden rounded-3xl p-6 text-white collection-card-${index + 1}`}
          >
            <div className="islamic-pattern-dark absolute inset-0" />
            <div className="collection-card-glow" />
            <div className="relative flex h-full min-h-48 flex-col justify-between">
              <span className="collection-card-icon"><FadakIcon name="collection" size={26} /></span>
              <div>
                <div className="text-2xl font-extrabold">{col.name}</div>
                <p className="mt-2 inline-flex items-center gap-2 text-sm text-white/75">مشاهدهٔ آثار<FadakIcon name="arrowLeft" size={15} /></p>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
