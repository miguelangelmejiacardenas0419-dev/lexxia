import { Salir } from "@/components/acceso";
import { Marca } from "@/components/marca";
import { Navegacion } from "@/components/navegacion";
import { exigirSesion } from "@/lib/sesion";

export default async function Aplicacion({ children }: { children: React.ReactNode }) {
  const s = await exigirSesion();
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[13.5rem_minmax(0,1fr)]">
      <a href="#contenido" className="boton absolute left-3 top-3 z-20 -translate-y-20 focus:translate-y-0">Ir al contenido</a>
      <header className="no-imprimir flex flex-col gap-3 pt-4 lg:sticky lg:top-0 lg:h-dvh lg:gap-6 lg:py-6">
        <div className="flex items-baseline justify-between gap-3 px-5 lg:flex-col lg:gap-1 lg:pl-7.5">
          <Marca href="/app" />
          <p className="truncate text-sm text-tinta-media lg:max-w-40" title={s.firma.nombre}>{s.firma.nombre}</p>
        </div>
        <Navegacion />
        <div className="hidden px-7.5 text-sm text-tinta-media lg:mt-auto lg:grid lg:gap-1">
          <p className="truncate" title={s.usuario.correo}>{s.usuario.nombre}</p>
          <Salir className="enlace justify-self-start" />
        </div>
      </header>
      <main id="contenido" tabIndex={-1} className="min-w-0 bg-papel px-5 py-7 outline-none sm:px-8 lg:min-h-dvh lg:px-10 lg:py-9">{children}</main>
    </div>
  );
}
