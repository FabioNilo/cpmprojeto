import "server-only";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Prisma, PrismaClient } from "@prisma/client";

import { prisma } from "@/db/prisma";
import type { RequestMetadata } from "@/lib/http/request-metadata";
import { createSessionToken, hashToken } from "@/lib/security/token";
import { registerAudit } from "@/modules/auditoria/services/audit-service";
import {
  caminhoLoginExpirado,
  MARCADOR_FIM_COOKIE,
  SESSAO_DURACAO_MS,
  sessaoVencida,
} from "@/modules/auth/services/sessao-regras";

export const SESSION_COOKIE_NAME =
  process.env.SESSION_COOKIE_NAME ?? "cpm_session";

// Cabecalho preenchido pelo middleware com o caminho pedido (para voltar a ele
// depois do login).
const CAMINHO_HEADER = "x-caminho";

const sessionInclude = {
  usuario: true,
  colegioAtivo: true,
} satisfies Prisma.SessaoInclude;

export type AuthSession = Prisma.SessaoGetPayload<{
  include: typeof sessionInclude;
}>;

type SessionDb = Prisma.TransactionClient | PrismaClient;

export type SessionCredentials = {
  token: string;
  tokenHash: string;
  expiresAt: Date;
};

// Sessao de 30 minutos ABSOLUTOS desde o login, sem renovacao (sessao-regras).
// "Lembrar-me" deixou de existir: nenhuma sessao dura mais que isso.
export function buildSessionCredentials(): SessionCredentials {
  const token = createSessionToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSAO_DURACAO_MS);

  return { token, tokenHash, expiresAt };
}

export async function persistSession(
  db: SessionDb,
  input: {
    usuarioId: string;
    colegioAtivoId: string;
    tokenHash: string;
    expiresAt: Date;
    metadata?: RequestMetadata;
  },
): Promise<void> {
  await db.sessao.create({
    data: {
      usuarioId: input.usuarioId,
      colegioAtivoId: input.colegioAtivoId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      ip: input.metadata?.ip,
      userAgent: input.metadata?.userAgent,
    },
  });
}

export async function setSessionCookie(
  token: string,
  expiresAt: Date,
): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
  cookieStore.set(MARCADOR_FIM_COOKIE, String(expiresAt.getTime()), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    // Sobrevive um pouco ao fim da sessao para a mensagem "sua sessao expirou".
    expires: new Date(expiresAt.getTime() + 12 * 60 * 60 * 1000),
  });
}

export async function createSession(input: {
  usuarioId: string;
  colegioAtivoId: string;
  metadata?: RequestMetadata;
}): Promise<string> {
  const credentials = buildSessionCredentials();

  await persistSession(prisma, {
    usuarioId: input.usuarioId,
    colegioAtivoId: input.colegioAtivoId,
    tokenHash: credentials.tokenHash,
    expiresAt: credentials.expiresAt,
    metadata: input.metadata,
  });

  await setSessionCookie(credentials.token, credentials.expiresAt);

  return credentials.token;
}

type LeituraSessao =
  | { estado: "ok"; session: AuthSession }
  | { estado: "sem-cookie" }
  | { estado: "invalida" }
  | { estado: "expirada" };

async function lerSessao(): Promise<LeituraSessao> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!token) {
    return { estado: "sem-cookie" };
  }

  const session = await prisma.sessao.findUnique({
    where: { tokenHash: hashToken(token) },
    include: sessionInclude,
  });

  // Token inexistente (inclusive adulterado) ou revogado.
  if (!session || session.revokedAt) {
    return { estado: "invalida" };
  }

  if (sessaoVencida(session, new Date())) {
    // Revoga uma unica vez e deixa rastro na auditoria.
    const { count } = await prisma.sessao.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (count === 1) {
      await registerAudit({
        usuarioId: session.usuarioId,
        colegioId: session.colegioAtivoId,
        acao: "SESSAO_EXPIRADA",
        entidade: "sessoes",
        entidadeId: session.id,
      });
    }
    return { estado: "expirada" };
  }

  if (!session.usuario.ativo || !session.colegioAtivo.ativo) {
    return { estado: "invalida" };
  }

  return { estado: "ok", session };
}

export async function getCurrentSession(): Promise<AuthSession | null> {
  const leitura = await lerSessao();
  return leitura.estado === "ok" ? leitura.session : null;
}

export async function destroyCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (token) {
    await prisma.sessao.updateMany({
      where: { tokenHash: hashToken(token), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  cookieStore.delete(SESSION_COOKIE_NAME);
  cookieStore.delete(MARCADOR_FIM_COOKIE);
}

async function caminhoPedido(): Promise<string | null> {
  try {
    return (await headers()).get(CAMINHO_HEADER);
  } catch {
    return null;
  }
}

export async function requireSession(): Promise<AuthSession> {
  const leitura = await lerSessao();

  if (leitura.estado === "ok") {
    return leitura.session;
  }

  if (leitura.estado === "sem-cookie") {
    redirect("/login");
  }

  // Havia sessao e ela deixou de valer: avisa e volta para onde estava.
  redirect(caminhoLoginExpirado(await caminhoPedido()));
}

// Encerra todas as sessoes ativas do usuario (opcionalmente exceto uma).
// Usado ao redefinir/alterar senha.
export async function revogarSessoesDoUsuario(
  db: SessionDb,
  usuarioId: string,
  excetoSessaoId?: string,
): Promise<void> {
  await db.sessao.updateMany({
    where: {
      usuarioId,
      revokedAt: null,
      ...(excetoSessaoId ? { id: { not: excetoSessaoId } } : {}),
    },
    data: { revokedAt: new Date() },
  });
}
