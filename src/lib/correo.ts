import "server-only";
import nodemailer from "nodemailer";

/** Envía por SMTP. Sin SMTP_URL, en desarrollo el mensaje sale por consola; en producción es un error. */
export async function enviarCorreo(m: { para: string; asunto: string; texto: string }) {
  const url = process.env.SMTP_URL;
  if (!url) {
    if (process.env.NODE_ENV === "production") throw new Error("SMTP_URL no está configurado: no se puede enviar correo.");
    console.info(`\n[correo sin SMTP] Para: ${m.para}\nAsunto: ${m.asunto}\n${m.texto}\n`);
    return;
  }
  await nodemailer.createTransport(url).sendMail({
    from: process.env.CORREO_REMITENTE,
    to: m.para,
    subject: m.asunto,
    text: m.texto,
  });
}

export const correoConfigurado = () => Boolean(process.env.SMTP_URL);
