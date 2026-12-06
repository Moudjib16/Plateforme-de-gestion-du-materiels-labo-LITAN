import type { ReactNode } from "react";

export const inputClass =
  "h-11 w-full rounded-md border border-grey bg-white px-3 text-base text-navy placeholder:text-grey focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2 focus-visible:ring-offset-white aria-[invalid=true]:border-orange";

export const labelClass = "block text-sm font-medium text-navy";
export const hintClass = "mt-1 text-xs text-grey";
export const errorClass = "mt-1 text-sm font-medium text-navy";

export function buttonClass(variant: "primary" | "secondary" | "danger" = "primary", extra = "") {
  const base =
    "inline-flex h-10 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition-opacity disabled:cursor-progress disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2 focus-visible:ring-offset-white";
  const variants = {
    primary: "bg-orange text-navy hover:opacity-90",
    secondary: "border border-line bg-white text-navy hover:border-orange",
    danger: "border border-orange bg-white text-orange hover:bg-orange/10",
  };
  return `${base} ${variants[variant]} ${extra}`;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-line bg-white ${className}`}>{children}</section>;
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold text-navy">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-grey">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-white p-8 text-center">
      <p className="font-medium text-navy">{title}</p>
      {hint ? <p className="mt-1 text-sm text-grey">{hint}</p> : null}
    </div>
  );
}

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "attention" | "positive";
}) {
  const tones = {
    neutral: "bg-surface text-grey",
    attention: "bg-orange text-navy",
    positive: "bg-navy text-white",
  };
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}

export const thClass = "px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-grey";
export const tdClass = "px-3 py-2 text-sm text-navy";
export const tableClass = "w-full border-collapse text-left";
export const rowClass = "border-t border-line";
