import { getToken } from "next-auth/jwt";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Comprobación OPTIMISTA y de SOLO LECTURA: descifra y valida (firma y
 * caducidad) la cookie de sesión de Auth.js; sin sesión válida → /acceso.
 *
 * No usa el envoltorio `auth()` de Auth.js porque reescribe cookies en el
 * proxy, y Next 16 perdía la cookie de sesión en las peticiones de Server
 * Actions (la acción se ejecutaba "sin sesión"). La autorización real sigue
 * en el servidor (requireOwner) en cada página y acción.
 */
export default async function proxy(req: NextRequest) {
  const secret = process.env.AUTH_SECRET;
  if (secret) {
    const token = await getToken({
      // Solo la cookie: no se aceptan tokens por otros encabezados.
      req: { headers: new Headers({ cookie: req.headers.get("cookie") ?? "" }) },
      secret,
      secureCookie: req.nextUrl.protocol === "https:",
    });
    if (token?.sub) return NextResponse.next();
  }
  return NextResponse.redirect(new URL("/acceso", req.nextUrl));
}

export const config = {
  // Todo excepto: acceso, endpoints de Auth.js, health, procesos programados
  // (protegidos por su propio secreto), recursos estáticos y lo que el sistema
  // operativo pide antes de iniciar sesión (manifiesto, iconos, service worker,
  // página sin conexión). Nada de eso contiene datos académicos.
  matcher: [
    "/((?!acceso|configurar|sin-conexion|api/auth|api/health|api/cron|api/oregon-config|_next/static|_next/image|icons/|icon.svg|apple-icon|manifest.webmanifest|sw.js|robots.txt|favicon.ico).*)",
  ],
};
