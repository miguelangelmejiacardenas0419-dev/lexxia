"use client";
import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";

export type Resultado = { error?: string; aviso?: string } | null;
type Accion = (previo: Resultado, datos: FormData) => Promise<Resultado>;

export function Enviar({ children, ocupado = "Guardando…", className = "boton boton-principal" }: { children: React.ReactNode; ocupado?: string; className?: string }) {
  const { pending } = useFormStatus();
  return <button className={className} disabled={pending}>{pending ? ocupado : children}</button>;
}

export function Formulario({ accion, children, className = "grid gap-4", limpiar, confirmar }: { accion: Accion; children: React.ReactNode; className?: string; limpiar?: boolean; confirmar?: string }) {
  const [r, enviar] = useActionState(accion, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (limpiar && r?.aviso) ref.current?.reset(); }, [r, limpiar]);
  return (
    <form ref={ref} action={enviar} className={className} onSubmit={(e) => { if (confirmar && !window.confirm(confirmar)) e.preventDefault(); }}>
      {children}
      <div role="status" className="contents">
        {r?.error && <p className="aviso aviso-error">{r.error}</p>}
        {r?.aviso && <p className="aviso">{r.aviso}</p>}
      </div>
    </form>
  );
}
