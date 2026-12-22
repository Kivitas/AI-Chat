import { ChevronDown } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

export function Collapsible({
  title,
  icon,
  children,
  open: defaultOpen = true,
  badge,
}: {
  title: string;
  icon?: ReactNode;
  children: ReactNode;
  open?: boolean;
  badge?: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="collapsible">
      <button
        className="collapse-trigger"
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="with-icon">
          {icon}
          {title}
          {badge}
        </span>
        <ChevronDown size={14} className={open ? "chevron open" : "chevron"} />
      </button>
      {open && <div className="collapse-body">{children}</div>}
    </section>
  );
}
