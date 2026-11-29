import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "ghost";

const variants: Record<Variant, string> = {
  primary:
    "bg-gold text-ink hover:bg-[#d2b47f] active:bg-[#b8975f] disabled:bg-gold/40 disabled:text-ink/60",
  ghost:
    "border border-ivory/15 text-ivory hover:border-gold/60 hover:text-gold disabled:opacity-50",
};

export function Button({
  variant = "primary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      className={cn(
        "inline-flex h-12 items-center justify-center gap-2 rounded-xl px-6 text-sm font-medium tracking-wide",
        "transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
        "disabled:cursor-not-allowed",
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}
