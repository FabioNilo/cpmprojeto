import { prisma } from "@/db/prisma";
import type { RequestMetadata } from "@/lib/http/request-metadata";
import { cookies } from "next/headers";
import type { Prisma, PrismaClient } from "@prisma/client";

import { hashToken } from "@/lib/security/token";

type AuditDb = Prisma.TransactionClient | PrismaClient;

type AuditInput = {
  usuarioId?: string;
  colegioId?: string;
  acao: string;
  entidade?: string;
  entidadeId?: string;
  dadosAnteriores?: Prisma.InputJsonValue;
  dadosNovos?: Prisma.InputJsonValue;
  metadata?: RequestMetadata;
  // Modo (SERVICO/RESPONSAVEL) da acao. Se omitido, vem da sessao da requisicao.
  modo?: string;
};

// Modo da sessao atual do proprio autor da acao (PM-pai). Fora de uma
// requisicao (seed, testes de unidade) ou sem sessao, nao ha modo.
async function modoDaSessaoAtual(usuarioId?: string): Promise<string | null> {
  if (!usuarioId) return null;
  try {
    const nome = process.env.SESSION_COOKIE_NAME ?? "cpm_session";
    const token = (await cookies()).get(nome)?.value;
    if (!token) return null;
    const sessao = await prisma.sessao.findUnique({
      where: { tokenHash: hashToken(token) },
      select: { usuarioId: true, modo: true },
    });
    return sessao && sessao.usuarioId === usuarioId ? sessao.modo : null;
  } catch {
    return null;
  }
}

export async function registerAudit(
  input: AuditInput,
  db: AuditDb = prisma,
): Promise<void> {
  await db.auditoria.create({
    data: {
      usuarioId: input.usuarioId,
      colegioId: input.colegioId,
      acao: input.acao,
      entidade: input.entidade,
      entidadeId: input.entidadeId,
      dadosAnteriores: input.dadosAnteriores,
      dadosNovos: input.dadosNovos,
      ip: input.metadata?.ip,
      userAgent: input.metadata?.userAgent,
      modo: input.modo ?? (await modoDaSessaoAtual(input.usuarioId)),
    },
  });
}
