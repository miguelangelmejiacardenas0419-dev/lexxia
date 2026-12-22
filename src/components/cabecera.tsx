import Link from "next/link";

export const Cabecera = ({ titulo, children, volver }: { titulo: string; children?: React.ReactNode; volver?: { href: string; texto: string } }) => (
  <div className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
    <div className="min-w-0">
      {volver && <Link href={volver.href} className="enlace text-sm text-tinta-media">{volver.texto}</Link>}
      <h1 className="text-[1.75rem] wrap-anywhere">{titulo}</h1>
    </div>
    {children && <div className="flex flex-wrap gap-2">{children}</div>}
  </div>
);
export const Vacio = ({ children, accion }: { children: React.ReactNode; accion?: React.ReactNode }) => (
  <div className="grid justify-items-start gap-4 border-l-4 border-mesa-honda py-2 pl-5"><p className="max-w-[60ch]">{children}</p>{accion}</div>
);
/** Fila de una lista: título que enlaza y una línea de contexto. */
export const Fila = ({ href, titulo, detalle, lado }: { href: string; titulo: string; detalle?: React.ReactNode; lado?: React.ReactNode }) => (
  <li className="relative flex items-center justify-between gap-4 border-b border-mesa-honda py-3 hover:bg-mesa/60">
    <div className="min-w-0">
      <Link href={href} className="block truncate font-semibold after:absolute after:inset-0">{titulo}</Link>
      {detalle && <p className="truncate text-sm text-tinta-media">{detalle}</p>}
    </div>
    {lado}
  </li>
);
