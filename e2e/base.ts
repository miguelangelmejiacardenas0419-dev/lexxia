import { expect, type Browser, type Page } from "@playwright/test";

export const correo = (n: string) => `e2e-${n}-${process.pid}-${Date.now()}@prueba.test`;
export const CLAVE = "solo-para-pruebas-locales";
const capturas = process.env.LEXIA_CAPTURAS;
export const foto = async (p: Page, nombre: string, completa = false) => void (capturas && (await p.screenshot({ path: `${capturas}/${nombre}.png`, fullPage: completa, caret: "initial" })));

export async function conFirma(b: Browser, nombre: string) {
  const p = await (await b.newContext()).newPage();
  await p.goto("/registro");
  await p.getByLabel("Nombre completo").fill(`Abogada ${nombre}`);
  await p.getByLabel("Correo").fill(correo(nombre));
  await p.getByLabel(/^Contraseña/).fill(CLAVE);
  await p.getByRole("button", { name: "Crear cuenta" }).click();
  await p.getByLabel("Nombre de la firma").fill(`Firma ${nombre}`);
  await p.getByRole("checkbox").check();
  await p.getByRole("button", { name: "Crear firma" }).click();
  await expect(p.getByRole("heading", { name: /Hola, Abogada/ })).toBeVisible();
  return p;
}
