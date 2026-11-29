/**
 * Incrusta supabase/migrations/*.sql en src/generated/migrations.ts para que
 * la página de configuración pueda aplicarlas en producción (las funciones
 * sin servidor no incluyen archivos sueltos). Se ejecuta antes de compilar.
 *   npm run migrations:embed
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const dir = "supabase/migrations";
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
const entries = files.map((f) => {
  const sql = readFileSync(`${dir}/${f}`, "utf8");
  return { name: f.replace(/\.sql$/, ""), checksum: createHash("sha256").update(sql).digest("hex"), sql };
});
const out = `// Generado por scripts/embed-migrations.mts — NO EDITAR A MANO.
export interface EmbeddedMigration { name: string; checksum: string; sql: string }
export const MIGRATIONS: EmbeddedMigration[] = ${JSON.stringify(entries, null, 2)};
`;
writeFileSync("src/generated/migrations.ts", out);
console.log(`✓ ${entries.length} migraciones incrustadas`);
