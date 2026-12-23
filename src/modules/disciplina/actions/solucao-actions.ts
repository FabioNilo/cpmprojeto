"use server";

import { revalidatePath } from "next/cache";

import { prisma } from "@/db/prisma";
import {
  actionError,
  actionSuccess,
  type ActionState,
} from "@/lib/actions/action-state";
import { getRequestMetadata } from "@/lib/http/request-metadata";
import { registerAudit } from "@/modules/auditoria/services/audit-service";
import { PERMISSIONS } from "@/modules/rbac/permissions";
import { requirePermission } from "@/modules/rbac/services/rbac-service";

import { registrarSolucaoSchema } from "../schemas/solucao-schemas";
import {
  construirNotificacaoSolucao,
  podeRegistrarSolucao,
} from "../services/solucao-rules";
import { travarOcorrencia } from "../services/trava-ocorrencia";
import { bloquearConflitoDeInteresse } from "@/modules/disciplina/services/conflito-interesse-guard";

// Registra ou edita a solucao do Corpo de Alunos de um processo (por aluno).
// Editar nao apaga nada: o texto anterior vai para dadosAnteriores da
// auditoria. Na primeira solucao, os responsaveis do aluno sao notificados.
export async function registrarSolucaoAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await requirePermission(PERMISSIONS.SOLUCOES_REGISTRAR);
  const parsed = registrarSolucaoSchema.safeParse({
    ocorrenciaAlunoId: formData.get("ocorrenciaAlunoId"),
    solucao: formData.get("solucao"),
  });
  if (!parsed.success) {
    return actionError("Descreva a solução (mínimo de 5 caracteres).");
  }

  const conflito = await bloquearConflitoDeInteresse(context, {
    ocorrenciaAlunoId: parsed.data.ocorrenciaAlunoId,
  });
  if (conflito) return conflito;

  try {
    const metadata = await getRequestMetadata();
    const resultado = await prisma.$transaction(async (tx) => {
      await travarOcorrencia(tx, { ocorrenciaAlunoId: parsed.data.ocorrenciaAlunoId });
      const processo = await tx.ocorrenciaAluno.findFirst({
        where: {
          id: parsed.data.ocorrenciaAlunoId,
          ocorrencia: { colegioId: context.colegioId },
        },
        select: {
          id: true,
          ocorrenciaId: true,
          numeroProcesso: true,
          solucao: true,
          ocorrencia: { select: { status: true } },
          aluno: {
            select: {
              nome: true,
              responsaveis: { select: { responsavelId: true } },
            },
          },
        },
      });
      if (!processo) {
        throw new Error("PROCESSO_NAO_ENCONTRADO");
      }
      if (!podeRegistrarSolucao(processo.ocorrencia.status)) {
        throw new Error("SOLUCAO_INDISPONIVEL");
      }
      if (processo.solucao === parsed.data.solucao) {
        return { ocorrenciaId: processo.ocorrenciaId, alterou: false, primeira: false };
      }

      const primeira = processo.solucao === null;
      await tx.ocorrenciaAluno.update({
        where: { id: processo.id },
        data: {
          solucao: parsed.data.solucao,
          solucaoRegistradaPorId: context.usuarioId,
          solucaoRegistradaEm: new Date(),
        },
      });

      if (primeira && processo.aluno.responsaveis.length > 0) {
        const { titulo, mensagem } = construirNotificacaoSolucao({
          numeroProcesso: processo.numeroProcesso,
          alunoNome: processo.aluno.nome,
        });
        await tx.notificacaoResponsavel.createMany({
          data: processo.aluno.responsaveis.map(({ responsavelId }) => ({
            responsavelId,
            colegioId: context.colegioId,
            tipo: "COMUNICACAO_DISCIPLINAR" as const,
            ocorrenciaAlunoId: processo.id,
            titulo,
            mensagem,
            criadoPorId: context.usuarioId,
          })),
        });
      }

      await registerAudit(
        {
          usuarioId: context.usuarioId,
          colegioId: context.colegioId,
          acao: "REGISTRO_SOLUCAO",
          entidade: "ocorrencia_alunos",
          entidadeId: processo.id,
          dadosAnteriores: processo.solucao === null ? undefined : { solucao: processo.solucao },
          dadosNovos: { solucao: parsed.data.solucao },
          metadata,
        },
        tx,
      );

      return { ocorrenciaId: processo.ocorrenciaId, alterou: true, primeira };
    });

    revalidatePath(`/disciplina/ocorrencias/${resultado.ocorrenciaId}`);
    if (!resultado.alterou) {
      return actionSuccess("Nada mudou na solução.");
    }
    return actionSuccess(
      resultado.primeira
        ? "Solução registrada. Os responsáveis foram avisados no portal."
        : "Solução atualizada (a versão anterior fica no histórico).",
    );
  } catch (error) {
    const mensagens: Record<string, string> = {
      PROCESSO_NAO_ENCONTRADO: "Processo não encontrado no colégio ativo.",
      SOLUCAO_INDISPONIVEL:
        "A solução só pode ser registrada depois do envio e antes do arquivamento.",
    };
    if (error instanceof Error && mensagens[error.message]) {
      return actionError(mensagens[error.message]);
    }
    console.error("[registrarSolucaoAction]", error);
    return actionError("Não foi possível registrar a solução.");
  }
}
