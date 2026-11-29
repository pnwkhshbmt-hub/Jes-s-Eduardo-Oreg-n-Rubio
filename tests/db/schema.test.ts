import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { INITIAL_SUBJECTS } from "@/config/subjects";
import { TEST_DATABASE_URL, as, createTestDatabase } from "./harness";

const HASH = "$argon2id$v=19$m=19456,t=2,p=1$c2FsdHNhbHRzYWx0$aGFzaGhhc2hoYXNoaGFzaGhhc2hoYXNoaGFzaA";

describe.skipIf(!TEST_DATABASE_URL)("base de datos: esquema, RLS y funciones", () => {
  let db: Client;
  let drop: () => Promise<void>;
  let ownerA: string;
  let ownerB: string;
  let subjectA: string;
  let subjectB: string;

  beforeAll(async () => {
    ({ client: db, drop } = await createTestDatabase());

    // Propietario real vía la función de inicialización (como service_role).
    await db.query("set role service_role");
    ownerA = (
      await db.query("select public.admin_create_owner($1, $2, $3) as id", ["jesus", "Jesús", HASH])
    ).rows[0].id;
    const seeded = await db.query("select public.admin_seed_subjects($1, $2) as n", [
      ownerA,
      JSON.stringify(INITIAL_SUBJECTS),
    ]);
    expect(seeded.rows[0].n).toBe(12);
    await db.query("reset role");

    // Un segundo perfil "intruso" creado directamente, solo para probar aislamiento.
    ownerB = (
      await db.query("insert into profiles (username, display_name) values ('intruso', 'Intruso') returning id")
    ).rows[0].id;
    subjectB = (
      await db.query("insert into subjects (owner_id, slug, name) values ($1, 'x', 'X') returning id", [ownerB])
    ).rows[0].id;
    subjectA = (
      await db.query("select id from subjects where owner_id = $1 and slug = 'matematicas'", [ownerA])
    ).rows[0].id;
  }, 30_000);

  afterAll(async () => {
    await drop?.();
  });

  describe("inicialización del propietario", () => {
    it("crea preferencias y registra la acción en la bitácora", async () => {
      const prefs = await db.query("select * from user_preferences where owner_id = $1", [ownerA]);
      expect(prefs.rowCount).toBe(1);
      expect(prefs.rows[0].assistant_auto_register).toBe(false);
      const log = await db.query("select action from activity_logs where owner_id = $1", [ownerA]);
      expect(log.rows.map((r) => r.action)).toContain("owner.created");
    });

    it("no permite un segundo propietario", async () => {
      await expect(
        as(db, "service_role", null, () =>
          db.query("select public.admin_create_owner('otro', 'Otro', $1)", [HASH]),
        ),
      ).rejects.toThrow(/Ya existe un propietario/);
    });

    it("la siembra de materias es idempotente", async () => {
      const n = await as(db, "service_role", null, () =>
        db.query("select public.admin_seed_subjects($1, $2) as n", [ownerA, JSON.stringify(INITIAL_SUBJECTS)]),
      );
      expect(n.rows[0].n).toBe(0);
    });

    it("solo acepta hashes Argon2id", async () => {
      await expect(
        db.query("update private.credentials set password_hash = 'texto-plano' where profile_id = $1", [ownerA]),
      ).rejects.toThrow(/credentials_argon2id/);
    });
  });

  describe("acceso anónimo", () => {
    it.each(["profiles", "subjects", "assignments", "grades", "activity_logs"])(
      "anon no puede leer %s",
      async (table) => {
        await expect(as(db, "anon", null, () => db.query(`select * from ${table}`))).rejects.toThrow(
          /permission denied/,
        );
      },
    );
  });

  describe("RLS para el rol authenticated", () => {
    it("solo ve sus propias materias", async () => {
      const r = await as(db, "authenticated", ownerA, () => db.query("select owner_id from subjects"));
      expect(r.rowCount).toBe(12);
      expect(r.rows.every((x) => x.owner_id === ownerA)).toBe(true);
    });

    it("sin claim sub no ve nada", async () => {
      const r = await as(db, "authenticated", null, () => db.query("select * from subjects"));
      expect(r.rowCount).toBe(0);
    });

    it("no puede insertar filas a nombre de otro propietario", async () => {
      await expect(
        as(db, "authenticated", ownerA, () =>
          db.query("insert into subjects (owner_id, slug, name) values ($1, 'y', 'Y')", [ownerB]),
        ),
      ).rejects.toThrow(/row-level security/);
    });

    it("no puede enlazar una actividad propia a una materia ajena (FK compuesta)", async () => {
      await expect(
        as(db, "authenticated", ownerA, () =>
          db.query("insert into assignments (owner_id, subject_id, title) values ($1, $2, 'T')", [ownerA, subjectB]),
        ),
      ).rejects.toThrow(/assignments_subject_fk/);
    });

    it("no puede modificar ni borrar datos ajenos (0 filas afectadas)", async () => {
      const u = await as(db, "authenticated", ownerA, () =>
        db.query("update subjects set name = 'hack' where id = $1", [subjectB]),
      );
      expect(u.rowCount).toBe(0);
      const d = await as(db, "authenticated", ownerA, () => db.query("delete from subjects where id = $1", [subjectB]));
      expect(d.rowCount).toBe(0);
    });

    it("no puede cambiar su nombre de usuario (solo display_name)", async () => {
      await expect(
        as(db, "authenticated", ownerA, () => db.query("update profiles set username = 'otro'")),
      ).rejects.toThrow(/permission denied/);
      const ok = await as(db, "authenticated", ownerA, () =>
        db.query("update profiles set display_name = 'Jesús E.' returning id"),
      );
      expect(ok.rowCount).toBe(1);
    });

    it("la bitácora es inmutable", async () => {
      await expect(
        as(db, "authenticated", ownerA, () => db.query("update activity_logs set action = 'x.y'")),
      ).rejects.toThrow(/permission denied/);
      await expect(as(db, "authenticated", ownerA, () => db.query("delete from activity_logs"))).rejects.toThrow(
        /permission denied/,
      );
    });
  });

  describe("esquema privado y funciones de autenticación", () => {
    it("authenticated no puede leer credenciales", async () => {
      await expect(
        as(db, "authenticated", ownerA, () => db.query("select * from private.credentials")),
      ).rejects.toThrow(/permission denied/);
    });

    it.each([
      ["auth_get_owner_credentials", "select * from public.auth_get_owner_credentials('jesus')"],
      ["admin_create_owner", `select public.admin_create_owner('a', 'b', '${HASH}')`],
      ["auth_record_login_attempt", "select public.auth_record_login_attempt(array['user:x'], false)"],
    ])("authenticated y anon no pueden ejecutar %s", async (_name, sql) => {
      for (const role of ["authenticated", "anon"] as const) {
        await expect(as(db, role, ownerA, () => db.query(sql))).rejects.toThrow(/permission denied/);
      }
    });

    it("service_role obtiene el hash para verificar (usuario sin distinguir mayúsculas)", async () => {
      const r = await as(db, "service_role", null, () =>
        db.query("select * from public.auth_get_owner_credentials('JESUS')"),
      );
      expect(r.rows[0]).toMatchObject({ profile_id: ownerA, password_hash: HASH });
    });

    it("cuenta fallos consecutivos y se reinicia con un acceso exitoso", async () => {
      await as(db, "service_role", null, async () => {
        const keys = ["user:jesus", "ip:203.0.113.7"];
        for (let i = 0; i < 3; i++) await db.query("select public.auth_record_login_attempt($1, false)", [keys]);
        let r = await db.query("select * from public.auth_recent_failures($1, 15) order by key", [keys]);
        expect(r.rows.map((x) => x.failures)).toEqual([3, 3]);

        await db.query("select public.auth_record_login_attempt($1, true)", [["user:jesus"]]);
        r = await db.query("select * from public.auth_recent_failures($1, 15) order by key", [keys]);
        const byKey = Object.fromEntries(r.rows.map((x) => [x.key, x.failures]));
        expect(byKey["user:jesus"]).toBe(0);
        expect(byKey["ip:203.0.113.7"]).toBe(3);
      });
    });

    it("cambiar la contraseña reinicia los bloqueos del usuario", async () => {
      await as(db, "service_role", null, async () => {
        await db.query("select public.auth_record_login_attempt(array['user:jesus'], false)");
        await db.query("select public.admin_set_owner_password('jesus', $1)", [HASH]);
        const r = await db.query("select failures from public.auth_recent_failures(array['user:jesus'], 15)");
        expect(r.rows[0].failures).toBe(0);
      });
    });
  });

  describe("restricciones de integridad", () => {
    it("completada ⇔ completed_at; vencida nunca se almacena como estado", async () => {
      await expect(
        db.query("insert into assignments (owner_id, subject_id, title, status) values ($1, $2, 'T', 'completed')", [
          ownerA,
          subjectA,
        ]),
      ).rejects.toThrow(/assignments_completed_consistency/);
      await expect(
        db.query("insert into assignments (owner_id, subject_id, title, status) values ($1, $2, 'T', 'overdue')", [
          ownerA,
          subjectA,
        ]),
      ).rejects.toThrow(/invalid input value for enum/);
    });

    it("la calificación no puede superar el máximo", async () => {
      await expect(
        db.query("insert into grades (owner_id, subject_id, title, score, max_score) values ($1, $2, 'G', 11, 10)", [
          ownerA,
          subjectA,
        ]),
      ).rejects.toThrow(/grades_score_range/);
    });

    it("no permite materias duplicadas por nombre (sin distinguir mayúsculas)", async () => {
      await expect(
        db.query("insert into subjects (owner_id, slug, name) values ($1, 'mate-2', 'MATEMÁTICAS')", [ownerA]),
      ).rejects.toThrow(/subjects_owner_name/);
    });

    it("el adjunto debe vivir en la carpeta de su propietario", async () => {
      const a = (
        await db.query("insert into assignments (owner_id, subject_id, title) values ($1, $2, 'T') returning id", [
          ownerA,
          subjectA,
        ])
      ).rows[0].id;
      await expect(
        db.query(
          `insert into assignment_attachments (owner_id, assignment_id, storage_path, original_name, mime_type, size_bytes, sha256)
           values ($1, $2, $3, 'f.jpg', 'image/jpeg', 10, $4)`,
          [ownerA, a, `${ownerB}/${a}/f.jpg`, "a".repeat(64)],
        ),
      ).rejects.toThrow(/attachments_path_owner/);
    });

    it("actualiza updated_at automáticamente", async () => {
      const before = (await db.query("select updated_at from subjects where id = $1", [subjectA])).rows[0].updated_at;
      await db.query("select pg_sleep(0.01)");
      const after = (
        await db.query("update subjects set notes = 'n' where id = $1 returning updated_at", [subjectA])
      ).rows[0].updated_at;
      expect(after.getTime()).toBeGreaterThan(before.getTime());
    });

    it("una materia con actividades no se puede borrar (on delete restrict)", async () => {
      await expect(db.query("delete from subjects where id = $1", [subjectA])).rejects.toThrow(/assignments_subject_fk/);
    });
  });

  describe("Storage (emulado)", () => {
    it("el propietario solo escribe bajo su propia carpeta", async () => {
      const ok = await as(db, "authenticated", ownerA, () =>
        db.query("insert into storage.objects (bucket_id, name) values ('academic-files', $1) returning id", [
          `${ownerA}/x/y.jpg`,
        ]),
      );
      expect(ok.rowCount).toBe(1);
      await expect(
        as(db, "authenticated", ownerA, () =>
          db.query("insert into storage.objects (bucket_id, name) values ('academic-files', $1)", [`${ownerB}/x/y.jpg`]),
        ),
      ).rejects.toThrow(/row-level security/);
    });

    it("el bucket es privado", async () => {
      const r = await db.query("select public from storage.buckets where id = 'academic-files'");
      expect(r.rows[0].public).toBe(false);
    });
  });
});
