"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import * as service from "@/services/insights";
import { uuidSchema } from "@/validation/academic";
import type { FormState } from "@/validation/form-data";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const refresh = () => {
  revalidatePath("/pendientes/plan");
  revalidatePath("/");
};

export async function generatePlanAction(scope: "daily" | "weekly"): Promise<FormState> {
  if (scope !== "daily" && scope !== "weekly") return { status: "error", message: "Alcance inválido." };
  const r = await service.generatePlan(scope, new Date());
  refresh();
  return r.ok ? { status: "success", message: "Propuesta lista. Acéptala, ajústala o recházala." } : { status: "error", message: r.error };
}

export async function setPlanStatusAction(id: string, status: "accepted" | "rejected"): Promise<void> {
  if (!uuidSchema.safeParse(id).success || !["accepted", "rejected"].includes(status)) return;
  await service.setPlanStatus(id, status);
  refresh();
}

export async function moveSessionAction(id: string, form: FormData): Promise<void> {
  const date = isoDate.safeParse(form.get("date"));
  if (!uuidSchema.safeParse(id).success || !date.success) return;
  await service.moveSession(id, date.data);
  refresh();
}

export async function removeSessionAction(id: string): Promise<void> {
  if (!uuidSchema.safeParse(id).success) return;
  await service.removeSession(id);
  refresh();
}

export async function setSessionStatusAction(id: string, status: "planned" | "done" | "skipped"): Promise<void> {
  if (!uuidSchema.safeParse(id).success || !["planned", "done", "skipped"].includes(status)) return;
  await service.setSessionStatus(id, status);
  refresh();
}

export async function markNoticeReadAction(id: string): Promise<void> {
  if (id !== "all" && !uuidSchema.safeParse(id).success) return;
  await service.markNoticeRead(id);
  revalidatePath("/");
}

const LEADS = [1, 2, 6, 12, 24, 48, 72];

export async function savePreferencesAction(_prev: FormState, form: FormData): Promise<FormState> {
  const leadHours = form
    .getAll("lead")
    .map(Number)
    .filter((h) => LEADS.includes(h));
  const minutes = Array.from({ length: 7 }, (_, i) => String(form.get(`min${i}`) ?? "").trim());
  const parsed = minutes.map((m) => (m === "" ? null : Number(m)));
  if (parsed.some((m) => m !== null && (!Number.isInteger(m) || m < 0 || m > 720))) {
    return { status: "error", message: "Los minutos por día deben ser números enteros entre 0 y 720." };
  }
  if (leadHours.length > 5) return { status: "error", message: "Elige como máximo 5 recordatorios." };
  // Disponibilidad: o se indican los 7 días, o ninguno (no se inventa el resto).
  const filled = parsed.filter((m) => m !== null).length;
  if (filled !== 0 && filled !== 7) return { status: "error", message: "Indica los minutos de los 7 días (0 si no estudias ese día), o deja todos vacíos." };
  await service.savePreferences({
    leadHours: [...new Set(leadHours)].sort((a, b) => b - a),
    dailySummary: form.get("daily") === "on",
    weeklySummary: form.get("weekly") === "on",
    studyMinutes: filled === 7 ? (parsed as number[]) : null,
  });
  revalidatePath("/ajustes");
  revalidatePath("/pendientes/plan");
  return { status: "success", message: "Preferencias guardadas." };
}
