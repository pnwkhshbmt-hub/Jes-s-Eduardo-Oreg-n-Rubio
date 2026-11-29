"use server";

import * as setup from "@/services/setup";

const DENIED = { ok: false as const, error: "Código de configuración incorrecto." };

export async function setupStatusAction(token: string) {
  if (!setup.checkToken(token)) return DENIED;
  return { ok: true as const, status: await setup.getSetupStatus() };
}

export async function setupMigrateAction(token: string) {
  if (!setup.checkToken(token)) return DENIED;
  const r = await setup.runMigrations();
  return "error" in r ? { ok: false as const, error: r.error } : { ok: true as const, ...r };
}

export async function setupOwnerAction(token: string, input: { username: string; displayName: string; password: string; confirm: string }) {
  if (!setup.checkToken(token)) return DENIED;
  return setup.createInitialOwner({
    username: String(input?.username ?? ""),
    displayName: String(input?.displayName ?? ""),
    password: String(input?.password ?? ""),
    confirm: String(input?.confirm ?? ""),
  });
}

export async function setupDatabaseUrlAction(token: string, url: string) {
  if (!setup.checkToken(token)) return DENIED;
  if (typeof url !== "string" || url.length > 1000) return { ok: false as const, error: "Dato inválido." };
  return setup.saveDatabaseUrl(url);
}
