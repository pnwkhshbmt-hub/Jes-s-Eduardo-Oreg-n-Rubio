import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { INITIAL_SUBJECTS } from "@/config/subjects";
import { TEST_DATABASE_URL, createTestDatabase } from "./harness";

const HASH = "$argon2id$v=19$m=19456,t=2,p=1$c2FsdHNhbHRzYWx0$aGFzaGhhc2hoYXNoaGFzaGhhc2hoYXNoaGFzaA";

/** Repositorios académicos contra PostgreSQL real, bajo RLS (runAsOwner). */
describe.skipIf(!TEST_DATABASE_URL)("repositorios académicos bajo RLS", () => {
  let admin: Client;
  let drop: () => Promise<void>;
  let owner: string;
  let intruder: string;
  let tx: typeof import("@/lib/db/transaction");
  let subjects: typeof import("@/data/academic/subjects");
  let assignments: typeof import("@/data/academic/assignments");
  let grades: typeof import("@/data/academic/grades");
  let attachments: typeof import("@/data/academic/attachments");
  let activity: typeof import("@/data/academic/activity");
  let mate: string;

  const write = (over: Partial<import("@/data/academic/assignments").AssignmentWrite> = {}) => ({
    subjectId: mate,
    title: "Ecuaciones",
    description: null,
    kind: "task" as const,
    priority: "medium" as const,
    status: "pending" as const,
    assignedOn: "2026-11-30",
    dueAt: new Date("2026-12-05T05:59:59Z"),
    dueHasTime: false,
    points: 20,
    ...over,
  });

  beforeAll(async () => {
    const db = await createTestDatabase();
    admin = db.client;
    drop = db.drop;
    await admin.query("set role service_role");
    owner = (await admin.query("select public.admin_create_owner('jesus', 'Jesús', $1) as id", [HASH])).rows[0].id;
    await admin.query("select public.admin_seed_subjects($1, $2)", [owner, JSON.stringify(INITIAL_SUBJECTS)]);
    await admin.query("reset role");
    intruder = (await admin.query("insert into profiles (username, display_name) values ('otro', 'Otro') returning id")).rows[0].id;
    const u = new URL(db.url);
    u.username = "supabase_like_postgres";
    process.env.DATABASE_URL = u.toString();
    process.env.DATABASE_SSL = "disable";
    tx = await import("@/lib/db/transaction");
    subjects = await import("@/data/academic/subjects");
    assignments = await import("@/data/academic/assignments");
    grades = await import("@/data/academic/grades");
    attachments = await import("@/data/academic/attachments");
    activity = await import("@/data/academic/activity");
    mate = (await tx.runAsOwner(owner, (t) => subjects.getSubjectBySlug(t, "matematicas")))!.id;
  }, 30_000);

  afterAll(async () => {
    const { getPool } = await import("@/lib/db/pool");
    await (await getPool()).end();
    await drop?.();
  });

  describe("materias", () => {
    it("lista las 12 materias en orden", async () => {
      const list = await tx.runAsOwner(owner, (t) => subjects.listSubjects(t));
      expect(list.map((s) => s.name)).toEqual(INITIAL_SUBJECTS.map((s) => s.name));
    });

    it("crea con slug único y al final de la lista", async () => {
      const s = await tx.runAsOwner(owner, (t) => subjects.insertSubject(t, owner, "Química", "quimica"));
      expect(s).toMatchObject({ slug: "quimica", position: 13 });
      const s2 = await tx.runAsOwner(owner, (t) => subjects.insertSubject(t, owner, "Química II", "quimica"));
      expect(s2.slug).toBe("quimica-2");
    });

    it("renombrar a un nombre existente viola unicidad (sin duplicados)", async () => {
      await expect(tx.runAsOwner(owner, (t) => subjects.renameSubject(t, mate, "filosofía"))).rejects.toMatchObject({ code: "23505" });
    });

    it("archivar oculta de la lista sin borrar", async () => {
      const q = await tx.runAsOwner(owner, (t) => subjects.getSubjectBySlug(t, "quimica-2"));
      await tx.runAsOwner(owner, (t) => subjects.setSubjectArchived(t, q!.id, true));
      const visible = await tx.runAsOwner(owner, (t) => subjects.listSubjects(t));
      const all = await tx.runAsOwner(owner, (t) => subjects.listSubjects(t, { includeArchived: true }));
      expect(visible.some((s) => s.id === q!.id)).toBe(false);
      expect(all.some((s) => s.id === q!.id)).toBe(true);
    });
  });

  describe("actividades", () => {
    let id: string;

    it("inserta y lee con materia, fechas y puntos", async () => {
      id = await tx.runAsOwner(owner, (t) => assignments.insertAssignment(t, owner, write()));
      const a = await tx.runAsOwner(owner, (t) => assignments.getAssignment(t, id));
      expect(a).toMatchObject({
        title: "Ecuaciones",
        subjectName: "Matemáticas",
        subjectSlug: "matematicas",
        assignedOn: "2026-11-30",
        points: 20,
        status: "pending",
        completedAt: null,
        attachmentCount: 0,
      });
      expect(a!.dueAt!.toISOString()).toBe("2026-12-05T05:59:59.000Z");
    });

    it("completar fija completed_at; editar sin cambiar estado lo conserva; reabrir lo borra", async () => {
      await tx.runAsOwner(owner, (t) => assignments.setAssignmentStatus(t, id, "completed"));
      const done = await tx.runAsOwner(owner, (t) => assignments.getAssignment(t, id));
      expect(done!.completedAt).toBeInstanceOf(Date);
      await tx.runAsOwner(owner, (t) => assignments.updateAssignment(t, id, write({ status: "completed", title: "Ecuaciones v2" })));
      const edited = await tx.runAsOwner(owner, (t) => assignments.getAssignment(t, id));
      expect(edited!.completedAt!.getTime()).toBe(done!.completedAt!.getTime());
      await tx.runAsOwner(owner, (t) => assignments.setAssignmentStatus(t, id, "pending"));
      expect((await tx.runAsOwner(owner, (t) => assignments.getAssignment(t, id)))!.completedAt).toBeNull();
    });

    it("crear como completada fija completed_at", async () => {
      const x = await tx.runAsOwner(owner, (t) => assignments.insertAssignment(t, owner, write({ status: "completed" })));
      expect((await tx.runAsOwner(owner, (t) => assignments.getAssignment(t, x)))!.completedAt).toBeInstanceOf(Date);
    });

    it("otro propietario no ve ni modifica la actividad", async () => {
      expect(await tx.runAsOwner(intruder, (t) => assignments.getAssignment(t, id))).toBeNull();
      expect(await tx.runAsOwner(intruder, (t) => assignments.setAssignmentStatus(t, id, "completed"))).toBe(false);
      expect(await tx.runAsOwner(intruder, (t) => assignments.deleteAssignment(t, id))).toBeNull();
    });

    it("cuenta adjuntos, evita duplicados por contenido y borra en cascada", async () => {
      const base = { assignmentId: id, originalName: "foto.jpg", mimeType: "image/jpeg", sizeBytes: 100, sha256: "a".repeat(64) };
      await tx.runAsOwner(owner, (t) => attachments.insertAttachment(t, owner, { ...base, storagePath: `${owner}/${id}/1.jpg` }));
      expect(await tx.runAsOwner(owner, (t) => attachments.findBySha(t, id, "a".repeat(64)))).not.toBeNull();
      await expect(
        tx.runAsOwner(owner, (t) => attachments.insertAttachment(t, owner, { ...base, storagePath: `${owner}/${id}/2.jpg` })),
      ).rejects.toMatchObject({ code: "23505" });
      expect((await tx.runAsOwner(owner, (t) => assignments.getAssignment(t, id)))!.attachmentCount).toBe(1);

      const del = await tx.runAsOwner(owner, (t) => assignments.deleteAssignment(t, id));
      expect(del).toEqual({ title: "Ecuaciones v2" });
      expect((await admin.query("select count(*)::int as n from assignment_attachments where assignment_id = $1", [id])).rows[0].n).toBe(0);
    });
  });

  describe("calificaciones", () => {
    it("registra con decimales, ponderación y fuente; una sola por actividad", async () => {
      const a = await tx.runAsOwner(owner, (t) => assignments.insertAssignment(t, owner, write({ title: "Examen" })));
      const input = { subjectId: mate, assignmentId: a, title: "Examen", score: 8.5, maxScore: 10, weight: 30, source: "registered" as const, gradedOn: "2026-11-28" };
      await tx.runAsOwner(owner, (t) => grades.insertGrade(t, owner, input));
      const [g] = await tx.runAsOwner(owner, (t) => grades.listGrades(t, { subjectId: mate }));
      expect(g).toMatchObject({ score: 8.5, maxScore: 10, weight: 30, source: "registered", gradedOn: "2026-11-28", subjectName: "Matemáticas" });
      await expect(tx.runAsOwner(owner, (t) => grades.insertGrade(t, owner, input))).rejects.toMatchObject({ code: "23505" });
    });

    it("al borrar la actividad la calificación se conserva sin enlace", async () => {
      const g = await tx.runAsOwner(owner, (t) => grades.listGrades(t));
      await tx.runAsOwner(owner, (t) => assignments.deleteAssignment(t, g[0]!.assignmentId!));
      const after = await tx.runAsOwner(owner, (t) => grades.listGrades(t));
      expect(after[0]).toMatchObject({ title: "Examen", assignmentId: null });
    });
  });

  describe("bitácora", () => {
    it("registra y lista por entidad, solo del propietario", async () => {
      const e = "11111111-1111-4111-8111-111111111111";
      await tx.runAsOwner(owner, (t) => activity.logActivity(t, owner, { action: "assignment.created", entityType: "assignment", entityId: e, details: { title: "X" } }));
      const mine = await tx.runAsOwner(owner, (t) => activity.listActivityForEntity(t, "assignment", e));
      expect(mine[0]).toMatchObject({ action: "assignment.created", actor: "owner", details: { title: "X" } });
      expect(await tx.runAsOwner(intruder, (t) => activity.listActivityForEntity(t, "assignment", e))).toHaveLength(0);
    });

    it("no se puede registrar a nombre de otro propietario", async () => {
      await expect(
        tx.runAsOwner(owner, (t) => activity.logActivity(t, intruder, { action: "x.y", entityType: "z", entityId: null })),
      ).rejects.toThrow(/row-level security/);
    });
  });
});
