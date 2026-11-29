import "server-only";
import { requireOwner } from "@/lib/auth/session";
import { runAsOwner, type Tx } from "./transaction";

/**
 * Punto de entrada para TODA operación de datos académicos: verifica la
 * sesión en el servidor y ejecuta `fn` en una transacción bajo RLS con el
 * propietario como auth.uid(). Varias modificaciones dentro de `fn` son
 * atómicas: o se aplican todas o ninguna.
 */
export async function withOwnerTx<T>(fn: (tx: Tx, ownerId: string) => Promise<T>): Promise<T> {
  const { ownerId } = await requireOwner();
  return runAsOwner(ownerId, (tx) => fn(tx, ownerId));
}
