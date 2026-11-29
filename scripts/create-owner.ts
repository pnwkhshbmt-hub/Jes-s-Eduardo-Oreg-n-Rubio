/**
 * Inicialización segura del propietario de ORÉGON Intelligence.
 *
 *   npm run owner:create            → crea la cuenta (solo si no existe ninguna)
 *   npm run owner:create -- --reset → cambia la contraseña del propietario
 *
 * · Se ejecuta en TU computadora, con .env.local (usa DATABASE_URL).
 * · Todo ocurre en UNA transacción con rol service_role: o se crean
 *   propietario, preferencias y materias, o no se crea nada.
 * · La contraseña se escribe en la terminal sin mostrarse; nunca se pasa por
 *   argumentos, variables de entorno ni archivos.
 * · Solo se envía a Supabase el hash Argon2id.
 */
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { connect } from "./lib/db";
import { INITIAL_SUBJECTS } from "../src/config/subjects";
import { hashPassword } from "../src/lib/auth/password";
import { passwordPolicy, usernameSchema } from "../src/validation/password-policy";

/** Pregunta en la terminal; con `hidden` no se muestran los caracteres. */
async function ask(question: string, hidden = false): Promise<string> {
  let muted = false;
  const output = new Writable({
    write(chunk, _enc, cb) {
      if (!muted) process.stdout.write(chunk);
      cb();
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  const answer = new Promise<string>((resolve) => rl.question(question, resolve));
  muted = hidden;
  const value = await answer;
  rl.close();
  if (hidden) process.stdout.write("\n");
  return value;
}

async function main() {
  const reset = process.argv.includes("--reset");
  console.log(reset ? "\nCambio de contraseña del propietario\n" : "\nCreación del propietario — ORÉGON Intelligence\n");

  const username = usernameSchema.safeParse(await ask("Usuario: "));
  if (!username.success) throw new Error(username.error.issues[0]?.message);

  const displayName = reset ? "" : (await ask("Nombre para mostrar: ")).trim();
  if (!reset && (displayName.length < 1 || displayName.length > 120)) throw new Error("Nombre inválido.");

  const password = await ask("Contraseña: ", true);
  const check = passwordPolicy(username.data).safeParse(password);
  if (!check.success) throw new Error(check.error.issues.map((i) => i.message).join(" "));
  if ((await ask("Repite la contraseña: ", true)) !== password) throw new Error("Las contraseñas no coinciden.");

  const passwordHash = await hashPassword(password);

  const db = await connect();
  try {
    await db.query("BEGIN; SET LOCAL ROLE service_role");
    if (reset) {
      await db.query("select public.admin_set_owner_password($1, $2)", [username.data, passwordHash]);
      await db.query("COMMIT");
      console.log("\n✓ Contraseña actualizada. Los bloqueos de acceso se reiniciaron.");
      return;
    }
    const ownerId = (
      await db.query("select public.admin_create_owner($1, $2, $3) as id", [username.data, displayName, passwordHash])
    ).rows[0].id as string;
    const seeded = (
      await db.query("select public.admin_seed_subjects($1, $2) as n", [ownerId, JSON.stringify(INITIAL_SUBJECTS)])
    ).rows[0].n as number;
    await db.query("COMMIT");
    console.log(`\n✓ Propietario creado (${username.data}). Materias registradas: ${seeded}.`);
  } catch (e) {
    await db.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    await db.end();
  }
}

main().catch((e: Error) => {
  console.error(`\n✗ ${e.message}`);
  process.exit(1);
});
