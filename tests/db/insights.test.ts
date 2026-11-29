import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { INITIAL_SUBJECTS } from "@/config/subjects";
import { zonedToUtc } from "@/domain/dates";
import { TEST_DATABASE_URL, createTestDatabase } from "./harness";

const HASH = "$argon2id$v=19$m=19456,t=2,p=1$c2FsdHNhbHRzYWx0$aGFzaGhhc2hoYXNoaGFzaGhhc2hoYXNoaGFzaA";
const TZ = "America/Mexico_City";
const NOW = zonedToUtc("2026-12-01", "10:00", TZ); // martes

describe.skipIf(!TEST_DATABASE_URL)("Fase 6: riesgos, planes, recordatorios y reporte (BD real)", () => {
  let admin: Client;
  let drop: () => Promise<void>;
  let owner: string;
  let intruder: string;
  let tx: typeof import("@/lib/db/transaction");
  let core: typeof import("@/services/insights-core");
  let plans: typeof import("@/data/plans");
  let notices: typeof import("@/data/notifications");
  const asOwner = <T,>(fn: (t: import("@/lib/db/transaction").Tx) => Promise<T>) => tx.runAsOwner(owner, fn);

  beforeAll(async () => {
    const db = await createTestDatabase();
    admin = db.client;
    drop = db.drop;
    await admin.query("set role service_role");
    owner = (await admin.query("select public.admin_create_owner('jesus', 'Jesús', $1) as id", [HASH])).rows[0].id;
    await admin.query("select public.admin_seed_subjects($1, $2)", [owner, JSON.stringify(INITIAL_SUBJECTS)]);
    await admin.query("reset role");
    const sid = async (slug: string) => (await admin.query("select id from subjects where owner_id = $1 and slug = $2", [owner, slug])).rows[0].id;
    const mate = await sid("matematicas");
    const filo = await sid("filosofia");
    const ins = async (subject: string, title: string, due: Date | null, kind = "task", status = "pending") =>
      (await admin.query(
        "insert into assignments (owner_id, subject_id, title, due_at, kind, status, completed_at) values ($1, $2, $3, $4, $5, $6::assignment_status, case when $6::text = 'completed' then now() end) returning id",
        [owner, subject, title, due, kind, status],
      )).rows[0].id;
    await ins(mate, "Vencida", zonedToUtc("2026-11-29", null, TZ));
    await ins(mate, "Mañana", zonedToUtc("2026-12-02", null, TZ));
    await ins(filo, "Ensayo", zonedToUtc("2026-12-04", null, TZ), "project");
    await ins(filo, "Lectura", zonedToUtc("2026-12-20", null, TZ));
    await ins(mate, "Hecha", zonedToUtc("2026-11-30", null, TZ), "task", "completed");
    await admin.query("insert into grades (owner_id, subject_id, title, score, max_score) values ($1, $2, 'Examen', 5, 10)", [owner, filo]);

    intruder = (await admin.query("insert into profiles (username, display_name) values ('otro', 'Otro') returning id")).rows[0].id;
    await admin.query("insert into user_preferences (owner_id) values ($1)", [intruder]);

    const u = new URL(db.url);
    u.username = "supabase_like_postgres";
    process.env.DATABASE_URL = u.toString();
    process.env.DATABASE_SSL = "disable";
    tx = await import("@/lib/db/transaction");
    core = await import("@/services/insights-core");
    plans = await import("@/data/plans");
    notices = await import("@/data/notifications");
  }, 30_000);

  afterAll(async () => {
    const { getPool } = await import("@/lib/db/pool");
    await (await getPool()).end();
    await drop?.();
  });

  it("riesgos con datos reales: vencida, entrega cercana y bajo rendimiento", async () => {
    const risks = await asOwner((t) => core.computeRisks(t, NOW, TZ));
    expect(risks.map((r) => [r.kind, r.title])).toEqual([
      ["overdue", "Vencida: Vencida"],
      ["low_performance", "Rendimiento bajo en Filosofía"],
      ["due_soon", "Entrega cercana sin empezar: Mañana"],
    ]);
    expect(await tx.runAsOwner(intruder, (t) => core.computeRisks(t, NOW, TZ))).toEqual([]);
  });

  describe("planes", () => {
    let weeklyId: string;

    it("genera y guarda una propuesta semanal sin horarios (sin disponibilidad)", async () => {
      const r = await asOwner((t) => core.generatePlan(t, owner, "weekly", NOW, TZ));
      expect(r.ok).toBe(true);
      weeklyId = (r as { planId: string }).planId;
      const plan = await asOwner((t) => plans.findActivePlan(t, "weekly", "2026-12-01"));
      expect(plan).toMatchObject({ status: "proposed", startsOn: "2026-12-01", endsOn: "2026-12-07" });
      expect(plan!.sessions.map((s) => [s.title, s.scheduledOn, s.durationMinutes])).toEqual([
        ["Vencida", "2026-12-01", null],
        ["Mañana", "2026-12-01", null],
        ["Ensayo", "2026-12-03", null],
      ]);
      expect(plan!.summary).toContain("sin horarios");
    });

    it("regenerar sustituye la propuesta anterior (sin duplicar)", async () => {
      const r = await asOwner((t) => core.generatePlan(t, owner, "weekly", NOW, TZ));
      expect((r as { planId: string }).planId).not.toBe(weeklyId);
      weeklyId = (r as { planId: string }).planId;
      expect((await admin.query("select count(*)::int as n from study_plans where scope = 'weekly' and status <> 'rejected'")).rows[0].n).toBe(1);
    });

    it("mover en una propuesta la deja como propuesta; en un plan aceptado lo marca como modificado; fuera del rango no se permite", async () => {
      const plan = (await asOwner((t) => plans.findActivePlan(t, "weekly", "2026-12-01")))!;
      const ensayo = plan.sessions.find((s) => s.title === "Ensayo")!;
      expect(await asOwner((t) => plans.moveSession(t, ensayo.id, "2026-12-03"))).toBe(true);
      expect((await asOwner((t) => plans.findActivePlan(t, "weekly", "2026-12-01")))!.status).toBe("proposed");
      await asOwner((t) => plans.setPlanStatus(t, weeklyId, "accepted"));
      expect(await asOwner((t) => plans.moveSession(t, ensayo.id, "2026-12-02"))).toBe(true);
      expect(await asOwner((t) => plans.moveSession(t, ensayo.id, "2026-12-20"))).toBe(false);
      const after = (await asOwner((t) => plans.findActivePlan(t, "weekly", "2026-12-01")))!;
      expect(after.status).toBe("modified");
      expect(after.sessions.find((s) => s.title === "Ensayo")!.scheduledOn).toBe("2026-12-02");
    });

    it("con un plan aceptado no se genera otro hasta rechazarlo", async () => {
      const r = await asOwner((t) => core.generatePlan(t, owner, "weekly", NOW, TZ));
      expect(r).toMatchObject({ ok: false, error: expect.stringContaining("Ya tienes un plan aceptado") });
      await asOwner((t) => plans.setPlanStatus(t, weeklyId, "rejected"));
      expect((await asOwner((t) => core.generatePlan(t, owner, "weekly", NOW, TZ))).ok).toBe(true);
    });

    it("con disponibilidad usa duraciones estimadas", async () => {
      await admin.query("update user_preferences set study_minutes_by_weekday = '{60,60,60,60,60,60,60}' where owner_id = $1", [owner]);
      const r = await asOwner((t) => core.generatePlan(t, owner, "daily", NOW, TZ));
      expect(r.ok && r.proposal.days[0]!.items.map((i) => i.estimatedMinutes)).toEqual([45]);
      expect(r.ok && r.proposal.conflicts.map((c) => c.title)).toEqual(["Mañana"]);
      await admin.query("update user_preferences set study_minutes_by_weekday = null where owner_id = $1", [owner]);
    });

    it("la disponibilidad debe tener 7 valores entre 0 y 720", async () => {
      await expect(admin.query("update user_preferences set study_minutes_by_weekday = '{60,60}' where owner_id = $1", [owner])).rejects.toThrow(/prefs_study_minutes/);
      await expect(admin.query("update user_preferences set study_minutes_by_weekday = '{60,60,60,60,60,60,900}' where owner_id = $1", [owner])).rejects.toThrow(/prefs_study_minutes/);
    });

    it("otro propietario no ve ni modifica estos planes", async () => {
      expect(await tx.runAsOwner(intruder, (t) => plans.findActivePlan(t, "weekly", "2026-12-01"))).toBeNull();
      const any = (await admin.query("select id from study_sessions limit 1")).rows[0].id;
      expect(await tx.runAsOwner(intruder, (t) => plans.removeSession(t, any))).toBe(false);
    });
  });

  describe("recordatorios", () => {
    it("se generan sin duplicar aunque el proceso corra varias veces", async () => {
      await admin.query("update user_preferences set reminder_lead_hours = '{48}', daily_summary_enabled = true where owner_id = $1", [owner]);
      const first = await asOwner((t) => core.syncReminders(t, owner, NOW, TZ));
      const second = await asOwner((t) => core.syncReminders(t, owner, NOW, TZ));
      expect(first).toBeGreaterThan(0);
      expect(second).toBe(0);
      const keys = (await admin.query("select dedupe_key from notifications order by dedupe_key")).rows.map((r) => r.dedupe_key.replace(/[0-9a-f-]{36}/, "ID"));
      expect(keys).toEqual(["daily:2026-12-01", "due:ID:48", "overdue:ID"]);
    });

    it("los avisos de actividades completadas dejan de mostrarse y se pueden marcar como leídos", async () => {
      const visible = await asOwner((t) => notices.listVisible(t, NOW));
      expect(visible.map((n) => n.kind).sort()).toEqual(["daily_summary", "due_reminder", "overdue"]);
      await admin.query("update assignments set status = 'completed', completed_at = now() where title = 'Mañana'");
      expect((await asOwner((t) => notices.listVisible(t, NOW))).some((n) => n.kind === "due_reminder")).toBe(false);
      // Marcar todo incluye el aviso ya oculto de la actividad completada.
      expect(await asOwner((t) => notices.markRead(t, "all"))).toBe(3);
      expect(await asOwner((t) => notices.listVisible(t, NOW))).toEqual([]);
      await admin.query("update assignments set status = 'pending', completed_at = null where title = 'Mañana'");
    });

    it("el proceso programado recorre a cada propietario bajo RLS", async () => {
      const { runRemindersJob } = await import("@/services/reminders-job");
      const r = await runRemindersJob(NOW);
      expect(r.owners).toBe(2);
      expect(r.created).toBe(0); // ya existían: no duplica
      expect((await admin.query("select count(*)::int as n from notifications where owner_id = $1", [intruder])).rows[0].n).toBe(0);
    });
  });

  it("reporte semanal con datos reales", async () => {
    const r = await asOwner((t) => core.buildWeeklyReport(t, NOW, TZ));
    expect(r.from).toBe("2026-11-25");
    expect(r.upcoming.map((a) => a.title)).toEqual(["Mañana", "Ensayo"]);
    expect(r.overdue.map((a) => a.title)).toEqual(["Vencida"]);
    expect(r.overall).toEqual({ value: 5, subjects: 1 });
    expect(r.subjects.find((s) => s.name === "Filosofía")).toEqual({ name: "Filosofía", average: 5, open: 2, overdue: 0 });
  });
});
