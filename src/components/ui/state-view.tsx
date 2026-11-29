import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { IconAlert, IconCheck, IconOffline } from "./icons";
import { RubioMark } from "@/components/brand/marks";

type Kind = "empty" | "error" | "success" | "offline";

const icons: Record<Kind, ReactNode> = {
  empty: <RubioMark className="size-10 text-ivory" aria-hidden title="" />,
  error: <IconAlert className="size-9 text-red-300" />,
  success: <IconCheck className="size-9 text-gold" />,
  offline: <IconOffline className="size-9 text-mist" />,
};

/**
 * Estados de pantalla: sin información, error, operación exitosa y sin
 * conexión. El estado "cargando" vive en <Skeleton/> (loading.tsx).
 */
export function StateView({
  kind,
  title,
  description,
  action,
  className,
}: {
  kind: Kind;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={cn(
        "flex flex-col items-center gap-3 rounded-2xl border border-ivory/8 bg-ink-soft px-6 py-10 text-center",
        className,
      )}
    >
      {icons[kind]}
      <p className="text-base text-ivory">{title}</p>
      {description && <p className="max-w-sm text-sm leading-relaxed text-mist">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-2xl bg-ink-soft", className)} />;
}
