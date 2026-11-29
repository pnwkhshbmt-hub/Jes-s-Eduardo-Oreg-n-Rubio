import "server-only";
import { getCoreEnv } from "@/config/env";
import { localDate } from "@/domain/dates";
import { withOwnerTx } from "@/lib/db/owner";
import * as plans from "@/data/plans";
import * as notices from "@/data/notifications";
import { getPreferences, updatePreferences, type Preferences } from "@/data/preferences";
import * as core from "./insights-core";

const tz = () => getCoreEnv().APP_TIMEZONE;

export const getRisks = (now: Date) => withOwnerTx((tx) => core.computeRisks(tx, now, tz()));

export const generatePlan = (scope: "daily" | "weekly", now: Date) =>
  withOwnerTx((tx, ownerId) => core.generatePlan(tx, ownerId, scope, now, tz()));

export async function getActivePlans(now: Date) {
  const today = localDate(now, tz());
  return withOwnerTx(async (tx) => ({
    daily: await plans.findActivePlan(tx, "daily", today),
    weekly: await plans.findActivePlan(tx, "weekly", today),
    prefs: await getPreferences(tx),
  }));
}

export const setPlanStatus = (id: string, status: "accepted" | "rejected") => withOwnerTx((tx) => plans.setPlanStatus(tx, id, status));
export const moveSession = (id: string, date: string) => withOwnerTx((tx) => plans.moveSession(tx, id, date));
export const removeSession = (id: string) => withOwnerTx((tx) => plans.removeSession(tx, id));
export const setSessionStatus = (id: string, status: plans.SessionStatus) => withOwnerTx((tx) => plans.setSessionStatus(tx, id, status));

/** Genera los avisos pendientes y devuelve los visibles (se usa al abrir el inicio). */
export async function getNotices(now: Date) {
  return withOwnerTx(async (tx, ownerId) => {
    await core.syncReminders(tx, ownerId, now, tz());
    return notices.listVisible(tx, now);
  });
}

export const markNoticeRead = (id: string | "all") => withOwnerTx((tx) => notices.markRead(tx, id));

export const getWeeklyReport = (now: Date) => withOwnerTx((tx) => core.buildWeeklyReport(tx, now, tz()));

export const getPreferencesForOwner = () => withOwnerTx((tx) => getPreferences(tx));
export const savePreferences = (p: Pick<Preferences, "leadHours" | "dailySummary" | "weeklySummary" | "studyMinutes">) =>
  withOwnerTx((tx) => updatePreferences(tx, p));
