import Link from "next/link";
import { notFound } from "next/navigation";
import CopyPoem from "@/components/CopyPoem";
import EngageBar from "@/components/EngageBar";
import { supabase } from "@/lib/supabase";
import FadakIcon from "@/components/FadakIcon";

export const instant = false;

export default async function PoemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!supabase) notFound();

  const { data: poem } = await supabase.from("poems").select("*").eq("id", id).maybeSingle();
  if (!poem) notFound();

  let event: { title?: string; date_fa?: string; slug?: string } | null = null;
  if (poem.event_id) {
    const { data } = await supabase.from("events").select("title,date_fa,slug").eq("id", poem.event_id).maybeSingle();
    event = data;
  }

  const body = String(poem.body || poem.text || "").trim();
  const copyText = [poem.title, event?.date_fa, body].filter(Boolean).join("\n\n");

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 animate-fade-in">
      <Link href={poem.event_id ? `/poems?night=${poem.event_id}` : "/poems"} className="page-back-link">
        <FadakIcon name="arrowRight" size={15} />بازگشت به اشعار
      </Link>

      <article className="poem-detail-card gold-frame mt-6 rounded-3xl bg-[#1a1a1a] p-6 md:p-10">
        {event?.slug && (
          <Link href={`/archive/${event.slug}`} className="poem-event-link">
            <FadakIcon name="calendar" size={15} />{event.date_fa} · {event.title}<FadakIcon name="arrowLeft" size={14} />
          </Link>
        )}
        <h1 className="poem-detail-title mt-3 text-center">{poem.title}</h1>
        {poem.poet && <p className="poem-detail-poet mt-2 text-center"><FadakIcon name="users" size={15} />شاعر: {poem.poet}</p>}

        <div className="poem-text mt-8 whitespace-pre-line text-center text-lg leading-loose text-white/90">{body}</div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <CopyPoem text={copyText} />
          <EngageBar type="poem" id={String(poem.id)} title={String(poem.title || "شعر")} href={`/poems/${poem.id}`} />
        </div>
      </article>
    </div>
  );
}
