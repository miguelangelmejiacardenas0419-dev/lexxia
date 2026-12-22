export function Pasos({ pasos, activo }: { pasos: string[]; activo: boolean }) {
  if (!pasos.length && !activo) return null;
  return (
    <ol className="grid gap-1 text-[.9375rem] text-tinta-media" aria-live="polite">
      {pasos.map((p, i) => <li key={i} className={activo && i === pasos.length - 1 ? "trabajando font-semibold text-tinta" : ""}>{p}</li>)}
      {!pasos.length && <li className="trabajando font-semibold text-tinta">Pensando la respuesta</li>}
    </ol>
  );
}
