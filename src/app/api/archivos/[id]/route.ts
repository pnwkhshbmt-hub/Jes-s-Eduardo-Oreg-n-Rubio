import { NextResponse } from "next/server";
import { getOwnerSession } from "@/lib/auth/session";
import { downloadUrlFor } from "@/services/attachments";
import { uuidSchema } from "@/validation/academic";

/**
 * Abre un archivo adjunto: verifica la sesión, comprueba la pertenencia bajo
 * RLS y redirige a una URL firmada de 5 minutos. Nunca se cachea.
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/archivos/[id]">) {
  const { id } = await ctx.params;
  if (!(await getOwnerSession())) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  const url = await downloadUrlFor(id);
  if (!url) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "no-store" } });
}
