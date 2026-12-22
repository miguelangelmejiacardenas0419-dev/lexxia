import { expect, test } from "@playwright/test";
import { CLAVE, conFirma, correo, foto } from "./base";

test("sin sesión no se entra a la aplicación ni a la API", async ({ page, request }) => {
  await page.goto("/app/casos");
  await expect(page).toHaveURL(/ingresar/);
  expect((await request.post("/api/verificar", { headers: { origin: "http://localhost:3000" }, multipart: { texto: "x" } })).status()).toBe(401);
  expect((await request.post("/api/verificar", { headers: { origin: "https://otro.example" }, multipart: { texto: "x" } })).status()).toBe(403);
});

test("aislamiento entre firmas y equipo", async ({ browser }) => {
  const p = await conFirma(browser, "equipo");
  await p.goto("/app/casos/nuevo");
  await p.getByLabel("Título").fill("Caso reservado");
  await p.getByLabel("Área").selectOption("Civil");
  await p.getByRole("button", { name: "Crear caso" }).click();
  await expect(p.getByRole("heading", { name: "Caso reservado" })).toBeVisible();
  const caso = new URL(p.url()).pathname;

  await test.step("otra firma no ve nada de esto", async () => {
    const otra = await conFirma(browser, "dos");
    await otra.goto(caso);
    await expect(otra.getByText("Esta página no existe")).toBeVisible();
    const r = await otra.request.post(`/api/casos/${caso.split("/").pop()}/documentos`, { headers: { origin: "http://localhost:3000" }, multipart: { archivo: { name: "x.txt", mimeType: "text/plain", buffer: Buffer.from("x") } } });
    expect(r.status()).toBe(404);
  });

  await test.step("invitar a un colega", async () => {
    await p.goto("/app/equipo");
    await p.getByLabel("Correo").fill(correo("tres"));
    await p.getByRole("button", { name: "Invitar" }).click();
    await foto(p, "13-equipo");
    const enlace = await p.getByText(/\/invitacion\//).last().innerText();
    const c = await (await browser.newContext()).newPage();
    await c.goto(enlace.match(/https?:\S+/)![0]);
    await c.getByLabel("Nombre completo").fill("Colega Tres");
    await c.getByLabel(/^Contraseña/).fill(CLAVE);
    await c.getByRole("button", { name: "Crear cuenta" }).click();
    await c.getByRole("button", { name: "Aceptar invitación" }).click();
    await expect(c.getByRole("heading", { name: /Hola, Colega/ })).toBeVisible();
    await c.goto(caso);
    await expect(c.getByRole("heading", { name: "Caso reservado" })).toBeVisible();
    await expect(c.getByRole("button", { name: "Eliminar caso" })).toHaveCount(0);
    await p.goto("/app/equipo");
    p.once("dialog", (d) => void d.accept());
    await p.getByRole("button", { name: "Retirar" }).click();
    await expect(p.getByText("Colega Tres")).toHaveCount(0);
    await c.goto(caso);
    await expect(c).toHaveURL(/crear-firma/);
  });
});
