"use client";
import { createAuthClient } from "better-auth/react";
import { organizationClient } from "better-auth/client/plugins";

export const authCliente = createAuthClient({ plugins: [organizationClient()] });

const MENSAJES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "El correo o la contraseña no coinciden.",
  USER_ALREADY_EXISTS: "Ya existe una cuenta con ese correo. Ingresa o recupera la contraseña.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Ya existe una cuenta con ese correo. Ingresa o recupera la contraseña.",
  EMAIL_NOT_VERIFIED: "Confirma primero tu correo: te enviamos un enlace.",
  PASSWORD_TOO_SHORT: "La contraseña debe tener al menos 10 caracteres.",
  INVALID_EMAIL: "Revisa el correo: no parece una dirección válida.",
  INVALID_TOKEN: "El enlace venció o ya se usó. Pide uno nuevo.",
  ORGANIZATION_MEMBERSHIP_LIMIT_REACHED: "La firma ya tiene todos los usuarios de su plan. Pide a su administrador que lo amplíe.",
  YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION: "Esta invitación es para otro correo. Ingresa con la cuenta invitada.",
  INVITATION_NOT_FOUND: "La invitación venció o ya se usó. Pide una nueva.",
};
export const mensajeAuth = (e: { code?: string; status?: number } | null) =>
  !e ? "" : e.status === 429 ? "Demasiados intentos. Espera un minuto y vuelve a probar." : MENSAJES[e.code ?? ""] ?? "No se pudo completar. Inténtalo de nuevo.";
