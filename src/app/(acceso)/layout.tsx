import { Marca } from "@/components/marca";

export default function Acceso({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto grid min-h-dvh max-w-md content-center gap-8 px-5 py-12">
      <Marca />
      <main className="papel grid gap-6 p-6 sm:p-8">{children}</main>
    </div>
  );
}
