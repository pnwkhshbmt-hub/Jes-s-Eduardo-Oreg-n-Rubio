/**
 * Verificación de seguridad de la base de datos (solo lectura).
 *   npm run db:verify
 * Usa DATABASE_URL de .env.local. Todas las pruebas se revierten.
 */
import { verifyDatabase } from "../src/lib/db/verify";
import { connect } from "./lib/db";

async function main() {
  const db = await connect();
  try {
    const checks = await verifyDatabase(db);
    for (const c of checks) console.log(`  ${c.ok ? "✓" : "✗"} ${c.label}`);
    const failed = checks.filter((c) => !c.ok).length;
    console.log(failed === 0 ? "\n✓ Verificación completa: la conexión respeta las políticas.\n" : `\n✗ ${failed} comprobación(es) fallida(s). No uses la aplicación hasta corregirlas.\n`);
    process.exitCode = failed === 0 ? 0 : 1;
  } finally {
    await db.end();
  }
}

main().catch((e: Error) => {
  console.error(`\n✗ ${e.message}`);
  process.exit(1);
});
