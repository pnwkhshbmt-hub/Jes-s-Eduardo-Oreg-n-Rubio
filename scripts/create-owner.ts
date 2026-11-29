/**
 * Inicialización segura del propietario de ORÉGON Intelligence.
 *
 *   npm run owner:create            → crea la cuenta (solo si no existe ninguna)
 *   npm run owner:create -- --reset → cambia la contraseña del propietario
 *
 * · Se ejecuta en TU computadora, con .env.local (necesita la service_role).
 * · La contraseña se escribe en la terminal sin mostrarse; nunca se pasa por
 *   argumentos, variables de entorno ni archivos.
 * · Solo se envía a Supabase el hash Argon2id.
 */
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { createClient } from "@supabase/supabase-js";
import { INITIAL_SUBJECTS } from "../src/config/subjects";
import { hashPassword } from "../src/lib/auth/password";
import { passwordPolicy, usernameSchema } from "../src/validation/password-policy";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`Falta la variable ${name} en .env.local`);
    process.exit(1);
  }
  return value;
}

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
  const db = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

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

  if (reset) {
    const { error } = await db.rpc("admin_set_owner_password", {
      p_username: username.data,
      p_password_hash: passwordHash,
    });
    if (error) throw new Error(error.message);
    console.log("\n✓ Contraseña actualizada. Los bloqueos de acceso se reiniciaron.");
    return;
  }

  const { data: ownerId, error } = await db.rpc("admin_create_owner", {
    p_username: username.data,
    p_display_name: displayName,
    p_password_hash: passwordHash,
  });
  if (error) throw new Error(error.message);

  const seeded = await db.rpc("admin_seed_subjects", {
    p_owner_id: ownerId,
    p_subjects: INITIAL_SUBJECTS,
  });
  if (seeded.error) throw new Error(`Propietario creado, pero falló la siembra de materias: ${seeded.error.message}`);

  console.log(`\n✓ Propietario creado (${username.data}). Materias registradas: ${seeded.data}.`);
}

main().catch((e: Error) => {
  console.error(`\n✗ ${e.message}`);
  process.exit(1);
});
