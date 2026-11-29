import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "./auth.config";
import { authorizeCredentials } from "@/lib/auth/authorize";
import { getDummyHash, verifyPassword } from "@/lib/auth/password";
import * as repo from "@/data/auth-repository";

/** Credenciales correctas pero cuenta bloqueada temporalmente. */
class AccountLockedError extends CredentialsSignin {
  override code = "locked";
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { username: {}, password: {} },
      async authorize(credentials, request) {
        const result = await authorizeCredentials(credentials, request.headers, {
          ...repo,
          verifyPassword,
          getDummyHash,
          now: () => new Date(),
        });
        if (result.ok) return result.user;
        if (result.reason === "locked") throw new AccountLockedError();
        return null;
      },
    }),
  ],
});
