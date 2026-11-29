import type { NextAuthConfig } from "next-auth";

/**
 * Configuración compartida por el proxy y el servidor. No importa módulos
 * pesados (Argon2, Supabase): el proxy solo valida la cookie de sesión.
 */
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

export const authConfig = {
  pages: { signIn: "/acceso" },
  session: {
    strategy: "jwt",
    maxAge: SESSION_MAX_AGE_SECONDS,
    // Renueva la cookie como máximo una vez al día con actividad.
    updateAge: 24 * 60 * 60,
  },
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      if (user?.id) token.sub = user.id;
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      return session;
    },
  },
} satisfies NextAuthConfig;
