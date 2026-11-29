/**
 * Función programada de Netlify: cada hora genera recordatorios y envía
 * notificaciones push llamando al endpoint protegido de la aplicación.
 * Cron en UTC: "0 * * * *" = al inicio de cada hora.
 */
interface ScheduledContext {
  site?: { url?: string };
}

async function recordatorios(_req: Request, context: ScheduledContext): Promise<Response> {
  const base = context.site?.url ?? process.env.URL;
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) {
    console.error("[recordatorios] Falta la URL del sitio o CRON_SECRET.");
    return new Response("No configurado", { status: 503 });
  }
  const res = await fetch(`${base}/api/cron/recordatorios`, { headers: { authorization: `Bearer ${secret}` } });
  const body = await res.text();
  console.log(`[recordatorios] ${res.status} ${body.slice(0, 200)}`);
  return new Response(body, { status: res.status });
}

export default recordatorios;

export const config = { schedule: "0 * * * *" };
