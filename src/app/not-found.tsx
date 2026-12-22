import Link from "next/link";
export default function NoExiste() {
  return <main className="mx-auto grid min-h-dvh max-w-md content-center justify-items-start gap-4 px-5"><h1 className="text-2xl">Esta página no existe</h1><p>El enlace puede estar mal escrito, o el contenido se eliminó o pertenece a otra firma.</p><Link className="boton" href="/app">Ir al inicio</Link></main>;
}
