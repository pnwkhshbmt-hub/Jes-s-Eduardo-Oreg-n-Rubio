import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/auth";
import { getIntegrationStatus } from "@/config/env";
import { databaseConfigured } from "@/lib/config/database";
import { ownerExists } from "@/data/auth-repository";

export interface OwnerSession {
  ownerId: string;
  name: string;
}

/**
 * Capa de acceso a datos (DAL): verificación autoritativa de la sesión.
 * Se ejecuta en el servidor en cada página y acción protegida; el proxy
 * solo hace una comprobación optimista. Falla cerrado: sin configuración,
 * sin sesión o con un propietario inexistente → sin acceso.
 */
export const getOwnerSession = cache(async (): Promise<OwnerSession | null> => {
  // Nunca prerenderizar en la compilación algo que dependa de la sesión.
  await connection();
  const status = getIntegrationStatus();
  if (!status.auth || !(await databaseConfigured())) return null;
  const session = await auth();
  const ownerId = session?.user?.id;
  if (!ownerId) return null;
  if (!(await ownerExists(ownerId))) return null;
  return { ownerId, name: session.user?.name ?? "" };
});

export async function requireOwner(): Promise<OwnerSession> {
  const owner = await getOwnerSession();
  if (!owner) redirect("/acceso");
  return owner;
}
