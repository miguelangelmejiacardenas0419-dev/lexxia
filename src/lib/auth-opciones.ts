import type { BetterAuthOptions } from "better-auth";
import { organization } from "better-auth/plugins";

/** Opciones que determinan el esquema. Las comparten la app y el generador de migraciones. */
export const opcionesAuth = {
  appName: "LexIA",
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 3600,
  },
  session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 3600, max: 10 },
      "/request-password-reset": { window: 3600, max: 5 },
    },
  },
  plugins: [organization({ invitationExpiresIn: 60 * 60 * 24 * 7, organizationLimit: 5 })],
} satisfies BetterAuthOptions;
