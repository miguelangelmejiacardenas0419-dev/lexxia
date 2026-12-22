"use client";
export default function ErrorApp({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return <div className="grid justify-items-start gap-4"><h1 className="text-2xl">No se pudo cargar esta página</h1><p>Tus datos están guardados. Vuelve a intentarlo; si se repite, avisa a soporte con el código {error.digest ?? "sin código"}.</p><button className="boton boton-principal" onClick={() => retry()}>Reintentar</button></div>;
}
