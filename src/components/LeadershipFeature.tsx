import Image from "next/image";
import FadakIcon from "@/components/FadakIcon";

const leaders = [
  {
    name: "آیت‌الله سیدمجتبی خامنه‌ای",
    role: "رهبر انقلاب",
    image: "/brand/leadership/mojtaba-khamenei.webp",
    alt: "پرترهٔ آیت‌الله سیدمجتبی خامنه‌ای",
  },
  {
    name: "آیت‌الله سیدعلی خامنه‌ای",
    role: "رهبر شهید انقلاب",
    image: "/brand/leadership/ali-khamenei.webp",
    alt: "پرترهٔ آیت‌الله سیدعلی خامنه‌ای، رهبر شهید انقلاب",
  },
  {
    name: "امام خمینی (ره)",
    role: "بنیان‌گذار انقلاب",
    image: "/brand/leadership/khomeini.webp",
    alt: "پرترهٔ امام خمینی (ره)",
  },
];

export default function LeadershipFeature() {
  return (
    <section className="leaders-feature" aria-label="سه رهبر انقلاب اسلامی">
      <div className="leaders-feature-head">
        <span className="leaders-feature-mark" aria-hidden="true"><FadakIcon name="sparkles" size={17} /></span>
        <div className="leaders-feature-heading">
          <p>سه فصل از یک روایت</p>
          <h2>رهبران انقلاب اسلامی</h2>
        </div>
        <a href="https://leader.ir/" target="_blank" rel="noopener noreferrer" className="leaders-feature-link">
          پایگاه رهبر انقلاب<FadakIcon name="external" size={13} />
        </a>
      </div>

      <div className="leaders-feature-portraits">
        {leaders.map((leader, index) => (
          <figure className={`leaders-feature-portrait ${index === 0 ? "is-current" : ""}`} key={leader.image}>
            <Image src={leader.image} alt={leader.alt} fill sizes="(max-width: 767px) 30vw, 24vw" />
            <span className="leaders-feature-shade" aria-hidden="true" />
            <figcaption>
              <strong>{leader.name}</strong>
              <span>{leader.role}</span>
            </figcaption>
          </figure>
        ))}
      </div>

      <p className="leaders-feature-credit">
        منابع تصاویر: <a href="https://commons.wikimedia.org/wiki/File:Ruhollah_Khomeini_portrait_2.jpg" target="_blank" rel="noopener noreferrer">امام خمینی — Wikimedia Commons</a>
        <span aria-hidden="true"> · </span>
        <a href="https://commons.wikimedia.org/wiki/File:Portrait_of_Ali_Khamenei,_October_2016.jpg" target="_blank" rel="noopener noreferrer">سیدعلی خامنه‌ای — Khamenei.ir</a>
        <span aria-hidden="true"> · </span>
        <a href="https://commons.wikimedia.org/wiki/File:Portrait_of_Mojtaba_Khamenei.jpg" target="_blank" rel="noopener noreferrer">سیدمجتبی خامنه‌ای — Khamenei.ir</a>
        <span aria-hidden="true"> · </span>
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>
      </p>
    </section>
  );
}
