/** Precio en USD por millón de tokens: entrada, salida, lectura de caché, escritura de caché. */
const TARIFAS: Record<string, [number, number, number, number]> = {
  "claude-opus-5-6": [4, 20, 0.2, 5],
  "claude-opus-5-5": [4, 20, 0.2, 5],
  "claude-sonnet-5-6": [2, 10, 0.1, 2.5],
};
const BUSQUEDA_WEB = 0.01;

export type Uso = { entrada: number; salida: number; cacheLectura: number; cacheEscritura: number; busquedas: number };
export const usoVacio = (): Uso => ({ entrada: 0, salida: 0, cacheLectura: 0, cacheEscritura: 0, busquedas: 0 });

export function costoUsd(modelo: string, u: Uso): number {
  // Un modelo sin tarifa conocida se contabiliza con la más alta para no subestimar el gasto.
  const [e, s, l, w] = TARIFAS[modelo] ?? TARIFAS["claude-opus-5-6"];
  return (u.entrada * e + u.salida * s + u.cacheLectura * l + u.cacheEscritura * w) / 1e6 + u.busquedas * BUSQUEDA_WEB;
}
