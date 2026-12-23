import { NextRequest, NextResponse } from "next/server";

import {
  caminhoLoginExpirado,
  lerMarcadorFim,
  MARCADOR_FIM_COOKIE,
} from "@/modules/auth/services/sessao-regras";

const PUBLIC_PATHS = [
  "/login",
  "/forgot-password",
  "/reset-password",
  "/api/saude",
  // O proprio endpoint responde 401 em JSON (o relogio do navegador le isso).
  "/api/sessao",
];
const SESSION_COOKIE_NAME = process.env.SESSION_COOKIE_NAME ?? "cpm_session";

function irParaLogin(request: NextRequest, expirada: boolean) {
  const { pathname, search } = request.nextUrl;
  const loginUrl = request.nextUrl.clone();
  loginUrl.search = "";

  if (expirada) {
    const alvo = new URL(caminhoLoginExpirado(pathname + search), request.url);
    loginUrl.pathname = alvo.pathname;
    loginUrl.search = alvo.search;
  } else {
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname);
  }

  const resposta = NextResponse.redirect(loginUrl);
  if (expirada) {
    resposta.cookies.delete(SESSION_COOKIE_NAME);
    resposta.cookies.delete(MARCADOR_FIM_COOKIE);
  }
  return resposta;
}

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isPublicPath = PUBLIC_PATHS.some((path) => pathname.startsWith(path));
  const hasSessionCookie = request.cookies.has(SESSION_COOKIE_NAME);
  const fim = lerMarcadorFim(request.cookies.get(MARCADOR_FIM_COOKIE)?.value);

  if (!isPublicPath) {
    // Sessao de 30 min absolutos: barra cedo, sem ir ao banco. O banco
    // continua sendo a decisao final (session-service).
    if (fim !== null && Date.now() >= fim) {
      return irParaLogin(request, true);
    }
    if (!hasSessionCookie) {
      return irParaLogin(request, fim !== null);
    }
  }

  // O caminho pedido segue para o servidor, para voltar a ele apos novo login.
  const cabecalhos = new Headers(request.headers);
  cabecalhos.set("x-caminho", pathname + search);
  return NextResponse.next({ request: { headers: cabecalhos } });
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|login-background.svg|manifest.webmanifest|sw.js|offline.html|icons/).*)",
  ],
};
