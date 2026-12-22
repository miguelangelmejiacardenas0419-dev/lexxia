import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/** Política de contenido por petición y salida temprana sin sesión. La autorización real está en lib/sesion.ts. */
export function proxy(req: NextRequest) {
  if (req.nextUrl.pathname.startsWith("/app") && !getSessionCookie(req)) return NextResponse.redirect(new URL("/ingresar", req.url));
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const dev = process.env.NODE_ENV === "development";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
  const entrada = new Headers(req.headers);
  entrada.set("x-nonce", nonce);
  entrada.set("Content-Security-Policy", csp);
  const res = NextResponse.next({ request: { headers: entrada } });
  res.headers.set("Content-Security-Policy", csp);
  return res;
}

export const config = { matcher: ["/((?!api|_next/static|_next/image|favicon.ico|icon.svg).*)"] };
