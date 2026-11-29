import type { ReactNode } from "react";

export function PageHeader({
  eyebrow,
  title,
  description,
  icon,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  icon?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3 animate-rise">
      {eyebrow && (
        <span className="flex items-center gap-2 text-[0.65rem] tracking-[0.32em] text-gold uppercase">
          {icon}
          {eyebrow}
        </span>
      )}
      <h1 className="font-display text-4xl font-light text-ivory sm:text-5xl">{title}</h1>
      {description && <p className="max-w-xl text-sm leading-relaxed text-mist">{description}</p>}
    </header>
  );
}
