"use client";
/* Entrar o salir recarga la página completa a propósito: descarta lo que el navegador guardaba de la sesión anterior. */
/* eslint-disable @next/next/no-location-assign-relative-destination */
import Link from "next/link";
import { useState } from "react";
import { authCliente, mensajeAuth } from "@/lib/auth-cliente";

type Modo = "ingresar" | "registro" | "recuperar" | "restablecer";
const BOTON: Record<Modo, string> = { ingresar: "Ingresar", registro: "Crear cuenta", recuperar: "Enviar enlace", restablecer: "Guardar contraseña" };

/** Los cuatro formularios de acceso pasan por la API de autenticación, que limita los intentos. */
export function FormularioAcceso({ modo, destino = "/app", token, correo }: { modo: Modo; destino?: string; token?: string; correo?: string }) {
  const [estado, poner] = useState<{ error?: string; aviso?: string; ocupado?: boolean }>({});

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    poner({ ocupado: true });
    const ir = () => window.location.assign(destino);
    const callbackURL = destino;
    if (modo === "ingresar") {
      const { error } = await authCliente.signIn.email({ email: d.correo, password: d.clave });
      return error ? poner({ error: mensajeAuth(error) }) : ir();
    }
    if (modo === "registro") {
      const { data, error } = await authCliente.signUp.email({ name: d.nombre, email: d.correo, password: d.clave, callbackURL });
      if (error) return poner({ error: mensajeAuth(error) });
      return data?.token ? ir() : poner({ aviso: `Te enviamos un enlace a ${d.correo}. Ábrelo para confirmar la cuenta y continuar.` });
    }
    if (modo === "recuperar") {
      const { error } = await authCliente.requestPasswordReset({ email: d.correo, redirectTo: "/restablecer" });
      return poner(error ? { error: mensajeAuth(error) } : { aviso: "Si ese correo tiene cuenta, recibirás un enlace que vence en una hora." });
    }
    const { error } = await authCliente.resetPassword({ newPassword: d.clave, token: token ?? "" });
    return poner(error ? { error: mensajeAuth(error) } : { aviso: "Contraseña guardada. Ya puedes ingresar con ella." });
  }

  const nueva = modo !== "ingresar";
  return (
    <form onSubmit={enviar} className="grid gap-4">
      {modo === "registro" && <label className="campo">Nombre completo<input className="entrada" name="nombre" autoComplete="name" required maxLength={120} /></label>}
      {modo !== "restablecer" && <label className="campo">Correo<input className="entrada" name="correo" type="email" autoComplete="email" required defaultValue={correo} readOnly={Boolean(correo)} /></label>}
      {modo !== "recuperar" && (
        <label className="campo">{modo === "restablecer" ? "Contraseña nueva" : "Contraseña"}
          <input className="entrada" name="clave" type="password" autoComplete={nueva ? "new-password" : "current-password"} required minLength={nueva ? 10 : undefined} maxLength={128} />
          {nueva && <small>Mínimo 10 caracteres.</small>}
        </label>
      )}
      <button className="boton boton-principal" disabled={estado.ocupado}>{estado.ocupado ? "Un momento…" : BOTON[modo]}</button>
      <div role="status" className="contents">
        {estado.error && <p className="aviso aviso-error">{estado.error}</p>}
        {estado.aviso && <p className="aviso">{estado.aviso} {modo === "restablecer" && <Link className="enlace" href="/ingresar">Ir a ingresar</Link>}</p>}
      </div>
    </form>
  );
}

export function AceptarInvitacion({ id }: { id: string }) {
  const [estado, poner] = useState<{ error?: string; ocupado?: boolean }>({});
  return (
    <div className="grid gap-4">
      <button className="boton boton-principal" disabled={estado.ocupado} onClick={async () => {
        poner({ ocupado: true });
        const { error } = await authCliente.organization.acceptInvitation({ invitationId: id });
        if (error) return poner({ error: mensajeAuth(error) });
        window.location.assign("/app");
      }}>{estado.ocupado ? "Un momento…" : "Aceptar invitación"}</button>
      {estado.error && <p role="alert" className="aviso aviso-error">{estado.error}</p>}
    </div>
  );
}

export function Salir({ className = "enlace", children = "Cerrar sesión" }: { className?: string; children?: React.ReactNode }) {
  return <button className={className} onClick={async () => { await authCliente.signOut(); window.location.assign("/ingresar"); }}>{children}</button>;
}
