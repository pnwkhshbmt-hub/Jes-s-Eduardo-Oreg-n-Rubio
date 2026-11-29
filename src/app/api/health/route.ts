/**
 * Comprobación de vida para despliegue/monitoreo.
 * No revela configuración ni datos: solo confirma que el servidor responde.
 */
export function GET() {
  return Response.json(
    { status: "ok" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
