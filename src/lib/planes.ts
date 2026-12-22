export type Plan = "prueba" | "independiente" | "firma";

/** Precios de lanzamiento propuestos: valídalos con el costo real que registra la tabla «uso». */
export const PLANES: Record<Plan, { nombre: string; precioCop: number | null; consultasMes: number; usuarios: number; casos: number; resumen: string }> = {
  prueba: { nombre: "Prueba", precioCop: null, consultasMes: 25, usuarios: 3, casos: 5, resumen: "14 días para probarlo con un caso real" },
  independiente: { nombre: "Independiente", precioCop: 189_000, consultasMes: 120, usuarios: 1, casos: 100, resumen: "Para el abogado que litiga por su cuenta" },
  firma: { nombre: "Firma", precioCop: 690_000, consultasMes: 500, usuarios: 10, casos: 2_000, resumen: "Para equipos que comparten expedientes" },
};
export const pesos = (n: number) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n);
