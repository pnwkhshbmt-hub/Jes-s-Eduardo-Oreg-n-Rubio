import "server-only";
import type { Tx } from "@/lib/db/transaction";

export interface Preferences {
  leadHours: number[];
  dailySummary: boolean;
  weeklySummary: boolean;
  autoRegister: boolean;
  /** Minutos por día (0 = domingo … 6 = sábado) o null si no se indicó. */
  studyMinutes: number[] | null;
}

export async function getPreferences(tx: Tx): Promise<Preferences> {
  const r = await tx.one(
    "select reminder_lead_hours, daily_summary_enabled, weekly_summary_enabled, assistant_auto_register, study_minutes_by_weekday from user_preferences limit 1",
  );
  return {
    leadHours: (r?.reminder_lead_hours as number[] | undefined) ?? [24],
    dailySummary: Boolean(r?.daily_summary_enabled),
    weeklySummary: Boolean(r?.weekly_summary_enabled),
    autoRegister: Boolean(r?.assistant_auto_register),
    studyMinutes: (r?.study_minutes_by_weekday as number[] | null) ?? null,
  };
}

export async function updatePreferences(
  tx: Tx,
  p: Pick<Preferences, "leadHours" | "dailySummary" | "weeklySummary" | "studyMinutes">,
): Promise<void> {
  await tx.query(
    `update user_preferences set reminder_lead_hours = $1::smallint[], daily_summary_enabled = $2,
            weekly_summary_enabled = $3, study_minutes_by_weekday = $4::smallint[]`,
    [p.leadHours, p.dailySummary, p.weeklySummary, p.studyMinutes],
  );
}
