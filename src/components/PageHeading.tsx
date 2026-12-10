import type { ReactNode } from "react";
import FadakIcon, { type FadakIconName } from "@/components/FadakIcon";

type Props = {
  icon: FadakIconName;
  title: string;
  description?: string;
  kicker?: string;
  action?: ReactNode;
  align?: "center" | "start";
  className?: string;
};

export default function PageHeading({
  icon,
  title,
  description,
  kicker,
  action,
  align = "center",
  className = "",
}: Props) {
  return (
    <div className={`page-heading ${align === "center" ? "page-heading-centered" : ""} ${className}`.trim()} data-motion="fade">
      <span className="page-heading-icon">
        <FadakIcon name={icon} size={25} strokeWidth={1.7} />
      </span>
      <div className="page-heading-copy">
        {kicker && <p className="page-kicker">{kicker}</p>}
        <h1>{title}</h1>
        {description && <p className="page-heading-description">{description}</p>}
      </div>
      {action && <div className="page-heading-action">{action}</div>}
    </div>
  );
}
