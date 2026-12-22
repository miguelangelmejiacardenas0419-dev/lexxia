import "server-only";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { organization } from "better-auth/plugins";
import { opcionesAuth } from "./auth-opciones";
import { correoConfigurado, enviarCorreo } from "./correo";
import { conFirma, pool } from "./db";
import { PLANES, type Plan } from "./planes";

const base = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";

export const auth = betterAuth({
  ...opcionesAuth,
  baseURL: base,
  database: pool,
  emailAndPassword: {
    ...opcionesAuth.emailAndPassword,
    // Con correo configurado, nadie entra sin confirmar que la dirección es suya.
    requireEmailVerification: correoConfigurado(),
    sendResetPassword: async ({ user, url }) =>
      enviarCorreo({
        para: user.email,
        asunto: "Restablece tu contraseña de LexIA",
        texto: `Hola, ${user.name}:\n\nAbre este enlace para elegir una contraseña nueva. Vence en una hora.\n\n${url}\n\nSi no lo pediste, ignora este mensaje: tu contraseña no cambia.`,
      }),
  },
  emailVerification: {
    sendOnSignUp: correoConfigurado(),
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) =>
      enviarCorreo({ para: user.email, asunto: "Confirma tu correo en LexIA", texto: `Hola, ${user.name}:\n\nConfirma tu correo para empezar a usar LexIA:\n\n${url}\n\nSi no creaste esta cuenta, ignora este mensaje.` }),
  },
  databaseHooks: {
    session: {
      create: {
        before: async (s) => {
          const { rows } = await pool.query(`select "organizationId" id from member where "userId"=$1 order by "createdAt" limit 1`, [s.userId]);
          return { data: { ...s, activeOrganizationId: rows[0]?.id ?? null } };
        },
      },
    },
  },
  plugins: [
    organization({
      invitationExpiresIn: 60 * 60 * 24 * 7,
      // La firma solo se crea desde el servidor, junto con su configuración y su plan.
      allowUserToCreateOrganization: false,
      disableOrganizationDeletion: true,
      cancelPendingInvitationsOnReInvite: true,
      membershipLimit: (user, org) =>
        conFirma({ firmaId: org.id, usuarioId: user.id }, async (sql) => PLANES[(await sql<{ plan: Plan }>("select plan from firma_config"))[0]?.plan ?? "prueba"].usuarios),
      sendInvitationEmail: async (i) =>
        enviarCorreo({ para: i.email, asunto: `${i.inviter.user.name} te invitó a ${i.organization.name} en LexIA`, texto: `Acepta la invitación aquí. Vence en 7 días.\n\n${base}/invitacion/${i.id}` }),
    }),
    nextCookies(),
  ],
});
