import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "./auth.config";

const { auth } = NextAuth(authConfig);

/**
 * Comprobación OPTIMISTA: sin cookie de sesión válida, redirige al acceso.
 * La autorización real ocurre en el servidor (requireOwner) en cada página
 * y acción. Sin AUTH_SECRET configurado no se puede validar nada: se
 * redirige siempre al acceso (falla cerrado).
 */
export default auth((req) => {
  if (!process.env.AUTH_SECRET || !req.auth) {
    return NextResponse.redirect(new URL("/acceso", req.nextUrl));
  }
  return NextResponse.next();
});

export const config = {
  // Todo excepto: acceso, endpoints de Auth.js, health, recursos estáticos.
  matcher: ["/((?!acceso|api/auth|api/health|_next/static|_next/image|icon.svg|robots.txt|favicon.ico).*)"],
};
