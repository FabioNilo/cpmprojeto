import type { Prisma, PrismaClient } from "@prisma/client";

import { prisma } from "@/db/prisma";
import { registerAudit } from "@/modules/auditoria/services/audit-service";

import { somarDias } from "./dias-letivos";

type Db = Prisma.TransactionClient | PrismaClient;

export const MOTIVO_ENCERRAMENTO_AUTOMATICO =
  "Prazo de dias letivos concluído (encerramento automático).";

/** Dias sem aula cadastrados pela direcao entre `desde` e `desde + dias`. */
export async function carregarDiasNaoLetivos(
  db: Db,
  colegioId: string,
  desde: string,
  dias = 120,
): Promise<Set<string>> {
  const linhas = await db.diaNaoLetivo.findMany({
    where: {
      colegioId,
      data: {
        gte: new Date(`${desde}T00:00:00.000Z`),
        lte: new Date(`${somarDias(desde, dias)}T00:00:00.000Z`),
      },
    },
    select: { data: true },
  });
  return new Set(linhas.map((l) => l.data.toISOString().slice(0, 10)));
}

/**
 * O afastamento termina sozinho ao fim do prazo (resposta da empresa). Nao ha
 * rotina agendada: quem abre a tela ou age sobre afastamentos fecha os
 * vencidos do colegio, com registro na auditoria. Idempotente.
 */
export async function encerrarAfastamentosVencidos(
  colegioId: string,
  agora: Date = new Date(),
): Promise<number> {
  const vencidos = await prisma.afastamentoCautelar.findMany({
    where: {
      colegioId,
      OR: [
        { status: "ATIVO", fimPrevisto: { lt: agora } },
        { status: "PRORROGADO", fimProrrogado: { lt: agora } },
      ],
    },
    select: { id: true, status: true, fimPrevisto: true, fimProrrogado: true },
  });

  let encerrados = 0;
  for (const a of vencidos) {
    const fim = a.status === "PRORROGADO" ? a.fimProrrogado : a.fimPrevisto;
    const { count } = await prisma.afastamentoCautelar.updateMany({
      where: { id: a.id, status: a.status },
      data: {
        status: "ENCERRADO",
        encerradoEm: fim ?? agora,
        motivoEncerramento: MOTIVO_ENCERRAMENTO_AUTOMATICO,
      },
    });
    if (count === 1) {
      encerrados += 1;
      await registerAudit({
        colegioId,
        acao: "AFASTAMENTO_CAUTELAR_ENCERRADO_AUTOMATICO",
        entidade: "afastamentos_cautelares",
        entidadeId: a.id,
      });
    }
  }
  return encerrados;
}
