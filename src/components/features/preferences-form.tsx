"use client";

import { useActionState } from "react";
import { savePreferencesAction } from "@/actions/insights";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import type { FormState } from "@/validation/form-data";

const LEADS = [
  [72, "3 días antes"],
  [48, "2 días antes"],
  [24, "1 día antes"],
  [12, "12 h antes"],
  [6, "6 h antes"],
  [2, "2 h antes"],
  [1, "1 h antes"],
] as const;
const DAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

export function PreferencesForm({ initial }: { initial: { leadHours: number[]; dailySummary: boolean; weeklySummary: boolean; studyMinutes: number[] | null } }) {
  const [state, action, pending] = useActionState(savePreferencesAction, { status: "idle" } as FormState);
  return (
    <form action={action} className="flex flex-col gap-8">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-xs tracking-[0.18em] text-mist uppercase">Recordatorios de entrega</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {LEADS.map(([h, label]) => (
            <label key={h} className="flex min-h-11 items-center gap-2 rounded-xl border border-ivory/10 px-3 text-sm text-ivory has-checked:border-gold/50">
              <input type="checkbox" name="lead" value={h} defaultChecked={initial.leadHours.includes(h)} className="accent-[#c5a46d]" />
              {label}
            </label>
          ))}
        </div>
        <p className="text-xs text-mist">Máximo 5. Solo se avisa de actividades no completadas.</p>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-3 text-xs tracking-[0.18em] text-mist uppercase">Resúmenes</legend>
        <label className="flex min-h-11 items-center gap-3 text-sm text-ivory">
          <input type="checkbox" name="daily" defaultChecked={initial.dailySummary} className="accent-[#c5a46d]" />
          Resumen diario (7:00, solo si hay entregas hoy o vencidas)
        </label>
        <label className="flex min-h-11 items-center gap-3 text-sm text-ivory">
          <input type="checkbox" name="weekly" defaultChecked={initial.weeklySummary} className="accent-[#c5a46d]" />
          Resumen semanal (lunes, 7:00)
        </label>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-xs tracking-[0.18em] text-mist uppercase">Tiempo disponible para estudiar</legend>
        <p className="text-xs text-mist">Minutos por día. Con esto los planes pueden repartir el trabajo según tu tiempo. Déjalo vacío si prefieres no indicarlo: el plan será solo un orden de trabajo.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {DAYS.map((d, i) => (
            <label key={d} className="flex flex-col gap-1">
              <span className="text-xs text-mist">{d}</span>
              <input
                name={`min${i}`}
                type="number"
                inputMode="numeric"
                min={0}
                max={720}
                step={15}
                defaultValue={initial.studyMinutes?.[i] ?? ""}
                placeholder="—"
                className="h-12 rounded-xl border border-ivory/12 bg-ink px-3 text-base text-ivory outline-none focus:border-gold/70"
              />
            </label>
          ))}
        </div>
      </fieldset>

      <FormMessage status={state.status} message={state.message} />
      <Button type="submit" disabled={pending} className="self-end sm:min-w-48">{pending ? "Guardando…" : "Guardar"}</Button>
    </form>
  );
}
