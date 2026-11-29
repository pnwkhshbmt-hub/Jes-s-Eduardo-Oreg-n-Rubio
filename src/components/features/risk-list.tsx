import Link from "next/link";
import type { Risk } from "@/domain/risks";
import { IconAlert } from "@/components/ui/icons";

const TONE = {
  critical: { label: "Crítico", cls: "border-red-400/35 text-red-200" },
  serious: { label: "Importante", cls: "border-gold/40 text-gold" },
  warning: { label: "Atención", cls: "border-ivory/15 text-ivory" },
} as const;

/** Riesgos con icono y etiqueta (nunca solo color). */
export function RiskList({ risks, limit }: { risks: Risk[]; limit?: number }) {
  const shown = limit ? risks.slice(0, limit) : risks;
  return (
    <ul className="flex flex-col gap-2">
      {shown.map((r, i) => {
        const href = r.assignmentIds.length === 1 ? `/pendientes/${r.assignmentIds[0]}` : r.kind === "low_performance" ? "/rendimiento" : "/pendientes";
        return (
          <li key={`${r.kind}-${i}`}>
            <Link href={href} className={`flex items-start gap-3 rounded-xl border bg-ink-soft p-3 hover:bg-ivory/3 ${TONE[r.severity].cls}`}>
              <IconAlert className="mt-0.5 size-4 shrink-0" />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-sm text-ivory">{r.title}</span>
                <span className="text-xs text-mist">
                  <span className="font-medium">{TONE[r.severity].label}</span> · {r.detail}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
