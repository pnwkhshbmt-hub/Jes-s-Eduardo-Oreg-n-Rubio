import Link from "next/link";
import { PRIMARY_ACTIONS } from "@/config/navigation";
import { ActionIcon } from "@/components/ui/action-icon";
import { IconArrow } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

/**
 * Las cuatro acciones del inicio: 2×2 en iPhone, 4 en línea en iPad.
 * RUBIO ASSISTANT se distingue por color, no por tamaño, para mantener la retícula.
 */
export function ActionGrid() {
  return (
    <ul className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
      {PRIMARY_ACTIONS.map((a, i) => {
        const featured = a.icon === "assistant";
        return (
          <li key={a.href} className="animate-rise" style={{ animationDelay: `${120 + i * 70}ms` }}>
            <Link
              href={a.href}
              className={cn(
                "group flex h-full min-h-40 flex-col justify-between gap-6 rounded-2xl border p-5 md:min-h-48 md:p-6",
                "transition-[border-color,transform] duration-300 active:scale-[0.98]",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
                featured
                  ? "border-gold/35 bg-gradient-to-br from-gold/14 to-ink-soft hover:border-gold/70"
                  : "border-ivory/8 bg-ink-soft hover:border-gold/40",
              )}
            >
              <span className="flex items-start justify-between">
                <ActionIcon name={a.icon} className="size-7 text-gold" />
                <IconArrow className="size-4 text-mist transition-transform duration-300 group-hover:translate-x-0.5 group-hover:text-gold" />
              </span>
              <span className="flex flex-col gap-1">
                <span
                  className={cn(
                    "text-[0.95rem] text-ivory",
                    featured && "text-[0.72rem] font-medium tracking-[0.2em]",
                  )}
                >
                  {a.label}
                </span>
                <span className="text-xs leading-relaxed text-mist">{a.description}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
