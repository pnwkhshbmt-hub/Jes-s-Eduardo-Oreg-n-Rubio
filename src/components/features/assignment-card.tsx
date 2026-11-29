import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { IconCheck } from "@/components/ui/icons";
import { setStatusAction } from "@/actions/assignments";
import { PRIORITY_LABEL, STATUS_LABEL, classify, timeRemaining } from "@/domain/assignments";
import { formatDue } from "@/domain/dates";
import type { Assignment } from "@/data/academic/assignments";
import { cn } from "@/lib/cn";

/** Tarjeta de actividad: nombre, materia, fecha límite, prioridad, estado y acción rápida. */
export function AssignmentCard({ a, now, tz, showSubject = true }: { a: Assignment; now: Date; tz: string; showSubject?: boolean }) {
  const bucket = classify(a, now);
  const done = a.status === "completed";
  return (
    <li className="flex items-stretch gap-1 rounded-2xl border border-ivory/8 bg-ink-soft transition-colors hover:border-gold/30">
      <Link href={`/pendientes/${a.id}`} className="flex min-w-0 flex-1 flex-col gap-2 p-4 focus-visible:outline-2 focus-visible:outline-gold">
        <span className={cn("truncate text-[0.95rem]", done ? "text-mist line-through decoration-mist/50" : "text-ivory")}>{a.title}</span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-mist">
          {showSubject && <span>{a.subjectName}</span>}
          {a.dueAt ? (
            <span className={cn(bucket === "overdue" && "text-red-200", bucket === "urgent" && "text-gold")}>
              {formatDue(a.dueAt, a.dueHasTime, tz)} · {done ? "Entregada" : timeRemaining(a.dueAt, a.dueHasTime, now, tz)}
            </span>
          ) : (
            <span>Sin fecha de entrega</span>
          )}
        </span>
        <span className="flex flex-wrap gap-1.5">
          {bucket === "overdue" && <Badge tone="danger">Vencida</Badge>}
          <Badge tone={a.priority === "high" ? "gold" : "muted"}>Prioridad {PRIORITY_LABEL[a.priority].toLowerCase()}</Badge>
          <Badge tone="muted">{STATUS_LABEL[a.status]}</Badge>
          {a.attachmentCount > 0 && <Badge tone="muted">{a.attachmentCount === 1 ? "1 archivo" : `${a.attachmentCount} archivos`}</Badge>}
        </span>
      </Link>
      {!done && (
        <form action={setStatusAction.bind(null, a.id, "completed", undefined)} className="flex">
          <button
            type="submit"
            aria-label={`Marcar "${a.title}" como completada`}
            title="Marcar como completada"
            className="flex w-14 items-center justify-center rounded-r-2xl border-l border-ivory/8 text-mist transition-colors hover:bg-gold/10 hover:text-gold focus-visible:outline-2 focus-visible:outline-gold"
          >
            <IconCheck className="size-6" />
          </button>
        </form>
      )}
    </li>
  );
}
