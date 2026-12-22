import Link from "next/link";
export const Marca = ({ href = "/", claro }: { href?: string; claro?: boolean }) => (
  <Link href={href} className={`text-xl font-bold tracking-tight [font-stretch:120%] ${claro ? "text-white" : "text-tinta"}`}>
    Lex<mark data-tono="amarillo" className="text-tinta">IA</mark>
  </Link>
);
