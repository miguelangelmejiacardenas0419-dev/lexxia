"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ENLACES = [
  ["/app", "Inicio"], ["/app/asistente", "Asistente"], ["/app/casos", "Casos"], ["/app/redaccion", "Redacción"],
  ["/app/verificador", "Verificador"], ["/app/biblioteca", "Biblioteca"], ["/app/equipo", "Equipo"], ["/app/ajustes", "Ajustes"],
] as const;

/** Pestañas de carpeta: la activa es del mismo papel que la hoja y se une a ella. */
export function Navegacion() {
  const ruta = usePathname();
  return (
    <nav aria-label="Principal" className="flex gap-1 overflow-x-auto px-3 lg:flex-col lg:overflow-visible lg:pl-4 lg:pr-0">
      {ENLACES.map(([href, nombre]) => {
        const activa = href === "/app" ? ruta === href : ruta.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={activa ? "page" : undefined}
            className={`shrink-0 px-3.5 py-2 text-[.9375rem] max-lg:rounded-t-md lg:rounded-l-md ${activa ? "bg-papel font-bold" : "font-medium text-tinta-media hover:bg-mesa-honda hover:text-tinta"}`}>
            {nombre}
          </Link>
        );
      })}
    </nav>
  );
}
