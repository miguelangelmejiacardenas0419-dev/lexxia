import { expect, test } from "@playwright/test";
import { Document, Packer, Paragraph } from "docx";
import mammoth from "mammoth";
import { readFile } from "node:fs/promises";
import { conFirma, foto } from "./base";

// Recorrido completo con el servidor de Claude simulado. Las fuentes oficiales son las reales.
test("del registro al escrito aprobado", async ({ browser }) => {
    const errores: string[] = [];
  const p = await conFirma(browser, "uno");
  p.on("console", (m) => m.type() === "error" && !m.text().startsWith("Failed to load resource") && errores.push(m.text()));
  p.on("pageerror", (e) => errores.push(String(e)));
  await foto(p, "01-inicio-vacio");

  await test.step("verificador", async () => {
    await p.goto("/app/verificador");
    await p.getByLabel("Texto con citas").fill("Según la Ley 1564 de 2012, la Ley 640 de 2001 y la Sentencia T-9999 de 2015.");
    await p.getByRole("button", { name: "Comprobar citas" }).click();
    await expect(p.getByText("2 citas por revisar de 3")).toBeVisible();
    await expect(p.locator('mark[data-tono="rosa"]')).toHaveCount(2);
    await foto(p, "02-verificador");
  });

  let caso = "";
  await test.step("caso y documentos", async () => {
    await p.goto("/app/casos/nuevo");
    await p.getByLabel("Título").fill("Rojas contra Transportes del Sur");
    await p.getByLabel("Área").selectOption("Laboral");
    await p.getByLabel("Cliente").fill("María Rojas");
    await p.getByLabel("Hechos").fill("La trabajadora fue despedida el 3 de noviembre de 2026, con siete meses de embarazo y contrato a término fijo.");
    await p.getByRole("button", { name: "Crear caso" }).click();
    await expect(p.getByRole("heading", { name: "Rojas contra Transportes del Sur" })).toBeVisible();
    caso = new URL(p.url()).pathname;
    await foto(p, "03-caso");
    await p.goto(`${caso}?vista=documentos`);
    const docx = await Packer.toBuffer(new Document({ sections: [{ children: [new Paragraph("Carta de terminación. La empresa da por terminado el contrato por vencimiento del plazo. El despido se notificó en embarazo.")] }] }));
    const carta = { name: "Carta de despido.docx", mimeType: "application/octet-stream", buffer: docx };
    await p.locator('input[type="file"]').setInputFiles([carta, { name: "malo.pdf", mimeType: "application/pdf", buffer: Buffer.from("no soy un pdf") }]);
    await expect(p.getByText("Formato no admitido", { exact: false })).toBeVisible();
    await expect(p.getByRole("link", { name: "Carta de despido.docx" })).toBeVisible();
    await p.locator('input[type="file"]').setInputFiles([carta]);
    await expect(p.getByText("Ese archivo ya está en el caso.")).toBeVisible();
    await foto(p, "04-documentos");
  });

  await test.step("análisis", async () => {
    await p.goto(`${caso}?vista=analisis`);
    await p.getByRole("button", { name: "Analizar el caso" }).click();
    await expect(p.getByRole("heading", { name: "A favor del cliente" })).toBeVisible({ timeout: 60_000 });
    await expect(p.getByText("Riesgo alto")).toBeVisible();
    await foto(p, "05-analisis", true);
  });

  await test.step("consulta con citas", async () => {
    await p.goto("/app/asistente");
    await p.getByLabel("Tu pregunta").fill("¿Qué protección tiene una trabajadora despedida en embarazo?");
    await p.getByRole("button", { name: "Preguntar" }).click();
    await expect(p.getByText("Buscando jurisprudencia", { exact: false })).toBeVisible();
    await expect(p.getByText(/citas? por revisar de/)).toBeVisible({ timeout: 60_000 });
    await expect(p).toHaveURL(/asistente\/[0-9a-f-]{36}/);
    await p.getByRole("button", { name: /Ver el pasaje/ }).first().click();
    await expect(p.getByRole("link", { name: "Abrir la fuente oficial" })).toBeVisible();
    await foto(p, "06-consulta");
    await p.reload();
    await expect(p.getByRole("button", { name: /Ver el pasaje/ }).first()).toBeVisible();
  });

  await test.step("redacción, revisión y aprobación", async () => {
    await p.goto(`/app/redaccion/nuevo?caso=${caso.split("/").pop()}`);
    await foto(p, "07-redaccion-nueva");
    await p.getByLabel("Qué debe decir").fill("Tutela por despido en embarazo, con reintegro.");
    await p.getByRole("button", { name: "Redactar" }).click();
    await expect(p.getByRole("heading", { name: "Antes de aprobar" })).toBeVisible({ timeout: 60_000 });
    await foto(p, "08-borrador", true);

    await p.getByRole("button", { name: "Aprobar documento" }).click();
    await expect(p.getByText("Todavía hay 1 cita por comprobar y 2 datos por completar.")).toBeVisible();

    await p.getByRole("button", { name: "Editar" }).click();
    const area = p.getByLabel("Contenido del documento");
    await area.fill((await area.inputValue()).replace(/\[COMPLETAR: ciudad\]/, "Bogotá").replace(/\[COMPLETAR: nombre completo\]/, "María Rojas"));
    await p.getByRole("button", { name: "Guardar" }).click();
    await expect(p.getByText("Las citas se volvieron a comprobar", { exact: false })).toBeVisible();
    await p.getByRole("button", { name: "La comprobé yo" }).click();
    await expect(p.getByText("la comprobó", { exact: false })).toBeVisible();

    const bajar = async () => {
      const [d] = await Promise.all([p.waitForEvent("download"), p.getByRole("link", { name: "Descargar Word" }).click()]);
      return { nombre: d.suggestedFilename(), texto: (await mammoth.extractRawText({ buffer: await readFile(await d.path()) })).value };
    };
    expect((await bajar()).nombre).toContain("(borrador)");
    await p.getByRole("button", { name: "Aprobar documento" }).click();
    await expect(p.getByRole("heading", { name: "Aprobado" })).toBeVisible();
    const final = await bajar();
    expect(final.nombre).toBe("Acción de tutela.docx");
    expect(final.texto).toContain("María Rojas");
    await foto(p, "09-aprobado");
  });

  await test.step("resto de pantallas y móvil", async () => {
    for (const [ruta, nombre] of [["/app", "10-inicio"], ["/app/biblioteca?q=640", "11-biblioteca"], ["/app/ajustes", "12-ajustes"]]) {
      await p.goto(ruta);
      await expect(p.getByRole("heading", { level: 1 })).toBeVisible();
      await foto(p, nombre);
    }
    await p.setViewportSize({ width: 375, height: 780 });
    for (const [ruta, nombre] of [["/", "20-m-portada"], ["/app", "21-m-inicio"], ["/app/asistente", "22-m-asistente"], [`${caso}?vista=analisis`, "23-m-analisis"], ["/app/redaccion", "24-m-redaccion"]]) {
      await p.goto(ruta);
      await foto(p, nombre);
      const sobra = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(sobra, `desborde horizontal en ${ruta}`).toBeLessThanOrEqual(0);
    }
  });
  expect(errores).toEqual([]);
});
