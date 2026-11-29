import type { ClientBase } from "pg";
import { INITIAL_SUBJECTS } from "@/config/subjects";
import { hashPassword } from "@/lib/auth/password";

/** ¿Existe ya el propietario? (consulta como service_role, sin ver credenciales). */
export async function ownerExists(db: ClientBase): Promise<boolean> {
  await db.query("BEGIN; SET LOCAL ROLE service_role");
  try {
    return (await db.query("select exists (select 1 from public.profiles) as e")).rows[0].e === true;
  } finally {
    await db.query("ROLLBACK");
  }
}

/**
 * Crea al único propietario, sus preferencias y las 12 materias en UNA
 * transacción (o nada). La contraseña solo se guarda como hash Argon2id.
 */
export async function createOwner(db: ClientBase, input: { username: string; displayName: string; password: string }): Promise<{ ownerId: string; subjects: number }> {
  const passwordHash = await hashPassword(input.password);
  await db.query("BEGIN; SET LOCAL ROLE service_role");
  try {
    const ownerId = (await db.query("select public.admin_create_owner($1, $2, $3) as id", [input.username, input.displayName, passwordHash])).rows[0].id as string;
    const subjects = (await db.query("select public.admin_seed_subjects($1, $2) as n", [ownerId, JSON.stringify(INITIAL_SUBJECTS)])).rows[0].n as number;
    await db.query("COMMIT");
    return { ownerId, subjects };
  } catch (e) {
    await db.query("ROLLBACK").catch(() => {});
    throw e;
  }
}
