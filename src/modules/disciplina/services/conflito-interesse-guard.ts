import "server-only";

import { prisma } from "@/db/prisma";
import { actionError, type ActionState } from "@/lib/actions/action-state";
import { getRequestMetadata } from "@/lib/http/request-metadata";
import { registerAudit } from "@/modules/auditoria/services/audit-service";

import {
  conflitaComAlunos,
  MENSAGEM_CONFLITO_INTERESSE,
} from "./conflito-interesse";

type Ctx = {
  usuarioId: string;
  colegioId: string;
  alunosImpedidos?: string[];
};

export type RefConflito = {
  alunoIds?: string[];
  ocorrenciaAlunoId?: string;
  ocorrenciaId?: string;
  sancaoId?: string;
  afastamentoId?: string;
  sindicanciaId?: string;
  conselhoId?: string;
  reconsideracaoId?: string;
};

async function resolverAlunos(ref: RefConflito): Promise<string[]> {
  const ids = new Set<string>(ref.alunoIds ?? []);
  const viaProcesso = (where: object) =>
    prisma.ocorrenciaAluno
      .findMany({ where, select: { alunoId: true } })
      .then((l) => l.forEach((x) => ids.add(x.alunoId)));

  if (ref.ocorrenciaAlunoId) await viaProcesso({ id: ref.ocorrenciaAlunoId });
  if (ref.ocorrenciaId) await viaProcesso({ ocorrenciaId: ref.ocorrenciaId });
  if (ref.sancaoId) await viaProcesso({ sancoes: { some: { id: ref.sancaoId } } });
  if (ref.afastamentoId)
    await viaProcesso({ afastamentos: { some: { id: ref.afastamentoId } } });
  if (ref.conselhoId)
    await viaProcesso({ conselhos: { some: { id: ref.conselhoId } } });
  if (ref.reconsideracaoId)
    await viaProcesso({ reconsideracoes: { some: { id: ref.reconsideracaoId } } });
  if (ref.sindicanciaId) {
    const s = await prisma.sindicancia.findUnique({
      where: { id: ref.sindicanciaId },
      select: { ocorrenciaId: true },
    });
    if (s) await viaProcesso({ ocorrenciaId: s.ocorrenciaId });
  }
  return [...ids];
}

// Retorna um ActionState de erro (e audita) quando ha conflito; null se liberado.
// Sem alunos impedidos (a imensa maioria dos usuarios) nao faz nenhuma consulta.
export async function bloquearConflitoDeInteresse(
  context: Ctx,
  ref: RefConflito,
): Promise<ActionState | null> {
  const impedidos = context.alunosImpedidos ?? [];
  if (impedidos.length === 0) return null;

  const alunos = await resolverAlunos(ref);
  if (!conflitaComAlunos(impedidos, alunos)) return null;

  await registerAudit({
    usuarioId: context.usuarioId,
    colegioId: context.colegioId,
    acao: "CONFLITO_INTERESSE_BLOQUEADO",
    entidade: "alunos",
    entidadeId: alunos.find((a) => impedidos.includes(a)),
    dadosNovos: { referencia: JSON.parse(JSON.stringify(ref)) },
    metadata: await getRequestMetadata(),
  });
  return actionError(MENSAGEM_CONFLITO_INTERESSE);
}
