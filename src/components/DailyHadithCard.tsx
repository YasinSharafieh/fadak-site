"use client";

import { useEffect, useState } from "react";
type Hadith = { text: string; imam: string };

export default function DailyHadithCard() {
  const [hadith, setHadith] = useState<Hadith | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let gone = false;
    fetch("/api/hadith", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("hadith-unavailable");
        return response.json() as Promise<Hadith>;
      })
      .then((data) => {
        if (!gone && typeof data.text === "string" && typeof data.imam === "string") setHadith(data);
        else if (!gone) setFailed(true);
      })
      .catch(() => {
        if (!gone) setFailed(true);
      });
    return () => {
      gone = true;
    };
  }, []);

  if (failed) return null;

  return (
    <section id="daily-hadith" data-motion="lift" className="home-panel home-hadith-panel" aria-label="حدیث روز">
      <div className="home-section-heading">
        <h2 className="home-section-title">حدیث روز</h2>
      </div>
      <div className="daily-hadith-card mt-4" aria-busy={!hadith}>
        {hadith ? (
          <>
            <blockquote className="daily-hadith-text">{hadith.text}</blockquote>
            <p className="daily-hadith-imam">{hadith.imam}</p>
          </>
        ) : (
          <div className="daily-hadith-skeleton" role="status" aria-label="در حال بارگذاری حدیث روز">
            <span className="daily-hadith-skeleton-line fadak-shimmer" />
            <span className="daily-hadith-skeleton-line daily-hadith-skeleton-short fadak-shimmer" />
            <span className="daily-hadith-skeleton-name fadak-shimmer" />
          </div>
        )}
      </div>
    </section>
  );
}
