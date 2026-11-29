"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PRIMARY_ACTIONS } from "@/config/navigation";
import { ActionIcon } from "@/components/ui/action-icon";
import { cn } from "@/lib/cn";

/**
 * iPhone: barra inferior con zona segura.
 * iPad / escritorio (≥ md): riel lateral izquierdo.
 */
export function PrimaryNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Acciones principales"
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 border-t border-ivory/8 bg-ink/90 backdrop-blur-xl",
        "pb-[env(safe-area-inset-bottom)]",
        "md:inset-x-auto md:top-0 md:left-0 md:w-24 md:border-t-0 md:border-r md:pt-28 md:pb-0",
      )}
    >
      <ul className="mx-auto grid max-w-lg grid-cols-4 md:flex md:max-w-none md:flex-col md:gap-2">
        {PRIMARY_ACTIONS.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1.5 text-[0.62rem] tracking-[0.08em]",
                  "transition-colors duration-200 md:h-20",
                  active ? "text-gold" : "text-mist hover:text-ivory",
                )}
              >
                <ActionIcon name={item.icon} className="size-6" />
                <span>{item.short}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
