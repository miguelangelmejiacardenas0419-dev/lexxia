import type { Metadata } from "next";
import { Archivo, Source_Serif_4 } from "next/font/google";
import "./globals.css";

const archivo = Archivo({ variable: "--fuente-interfaz", subsets: ["latin"], axes: ["wdth"] });
const serif = Source_Serif_4({ variable: "--fuente-documento", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "LexIA: asistente jurídico con fuentes comprobadas", template: "%s | LexIA" },
  description: "Investiga, analiza casos y redacta escritos en derecho colombiano. Cada ley y cada sentencia se comprueba contra los registros oficiales.",
};

// Cada página lleva un nonce de seguridad propio, así que ninguna se puede generar de antemano.
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CO" className={`${archivo.variable} ${serif.variable}`}>
      <body>{children}</body>
    </html>
  );
}
