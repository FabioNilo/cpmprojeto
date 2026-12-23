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

import { registrarAjusteSchema } from "../schemas/pontuacao-schemas";
import {
  restauracaoDevida,
  valorRestauracao,
  type SancaoRestauravel,
} from "../services/restauracao-rules";
import {
  JANELA_REPETICAO_MS,
  travarAluno,
} from "../services/trava-ocorrencia";
import { bloquearConflitoDeInteresse } from "@/modules/disciplina/services/conflito-interesse-guard";

export async function registrarAjusteAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await requirePermission(PERMISSIONS.PONTUACAO_MANAGE);
  const parsed = registrarAjusteSchema.safeParse({
    alunoId: formData.get("alunoId"),
    valor: formData.get("valor"),
    motivo: formData.get("motivo"),
  });
  if (!parsed.success) {
    return actionError("Confira o valor e o motivo do ajuste.");
  }

  const conflito = await bloquearConflitoDeInteresse(context, {
    alunoIds: [parsed.data.alunoId],
  });
  if (conflito) return conflito;

  try {
    const metadata = await getRequestMetadata();
    await prisma.$transaction(async (tx) => {
      await travarAluno(tx, parsed.data.alunoId);
      const vinculo = await tx.alunoVinculoColegio.findFirst({
        where: { alunoId: parsed.data.alunoId, colegioId: context.colegioId },
        select: { id: true },
      });
      if (!vinculo) {
        throw new Error("ALUNO_INVALIDO");
      }

      // Mesmo ajuste, pela mesma pessoa, segundos depois: clique repetido.
      const repetido = await tx.movimentoPontuacao.count({
        where: {
          alunoId: parsed.data.alunoId,
          colegioId: context.colegioId,
          origemTipo: "ajuste_manual",
          valor: parsed.data.valor,
          descricao: `Ajuste administrativo: ${parsed.data.motivo}`,
          registradoPorId: context.usuarioId,
          efetivadoEm: { gte: new Date(Date.now() - JANELA_REPETICAO_MS) },
        },
      });
      if (repetido > 0) {
        throw new Error("REPETIDO");
      }

      const movimento = await tx.movimentoPontuacao.create({
        data: {
          alunoId: parsed.data.alunoId,
          colegioId: context.colegioId,
          tipo: "AJUSTE_ADMINISTRATIVO",
          valor: parsed.data.valor,
          origemTipo: "ajuste_manual",
          descricao: `Ajuste administrativo: ${parsed.data.motivo}`,
          registradoPorId: context.usuarioId,
        },
      });

      await registerAudit(
        {
          usuarioId: context.usuarioId,
          colegioId: context.colegioId,
          acao: "AJUSTE_PONTUACAO",
          entidade: "movimentos_pontuacao",
          entidadeId: movimento.id,
          dadosNovos: { valor: parsed.data.valor, motivo: parsed.data.motivo },
          metadata,
        },
        tx,
      );
    });

    revalidatePath(`/disciplina/comportamento/${parsed.data.alunoId}`);
    revalidatePath("/disciplina/comportamento");
    return actionSuccess("Ajuste registrado no histórico.");
  } catch (error) {
    if (error instanceof Error && error.message === "ALUNO_INVALIDO") {
      return actionError("Aluno sem vínculo no colégio.");
    }
    if (error instanceof Error && error.message === "REPETIDO") {
      return actionError(
        "Este ajuste acabou de ser registrado. Confira o histórico antes de repetir.",
      );
    }
    return actionError("Não foi possível registrar o ajuste.");
  }
}

// anexoA secao 9: restaurar (+impacto) toda sancao com mais de 1 ano que ainda
// nao foi restaurada. Idempotente. Deveria virar rotina agendada.
export async function processarRestauracoesAction(): Promise<ActionState> {
  const context = await requirePermission(PERMISSIONS.PONTUACAO_MANAGE);

  try {
    const metadata = await getRequestMetadata();
    const agora = new Date();

    const total = await prisma.$transaction(async (tx) => {
      // Uma restauracao por colegio de cada vez.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`restauracao:${context.colegioId}`}))`;
      // Trava as ocorrencias candidatas (sempre na mesma ordem) para que uma
      // anulacao ou suspensao nao aconteca no meio. 300 dias e folga sobre o
      // prazo de 1 ano; quem decide e restauracaoDevida.
      await tx.$queryRaw`
        SELECT o."id" FROM "ocorrencias" o
        WHERE o."colegio_id" = ${context.colegioId}::uuid AND EXISTS (
          SELECT 1 FROM "ocorrencia_alunos" p
          JOIN "sancoes" s ON s."ocorrencia_aluno_id" = p."id"
          WHERE p."ocorrencia_id" = o."id" AND s."impacto_pontos" < 0
            AND s."status" <> 'ANULADA'
            AND s."aplicada_em" < now() - interval '300 days'
        )
        ORDER BY o."id"
        FOR NO KEY UPDATE OF o`;

      const sancoes = await tx.sancao.findMany({
        where: {
          ocorrenciaAluno: { ocorrencia: { colegioId: context.colegioId } },
          impactoPontos: { lt: 0 },
          status: { not: "ANULADA" },
        },
        select: {
          id: true,
          impactoPontos: true,
          aplicadaEm: true,
          status: true,
          tipoSancaoCodigo: true,
          ocorrenciaAluno: { select: { alunoId: true } },
        },
      });

      const jaRestauradas = await tx.movimentoPontuacao.findMany({
        where: {
          colegioId: context.colegioId,
          origemTipo: "sancao_restauracao",
          origemId: { in: sancoes.map((s) => s.id) },
        },
        select: { origemId: true },
      });
      const restauradas = new Set(jaRestauradas.map((m) => m.origemId));

      let contador = 0;
      for (const sancao of sancoes) {
        const candidato: SancaoRestauravel = {
          id: sancao.id,
          impactoPontos: Number(sancao.impactoPontos),
          aplicadaEm: sancao.aplicadaEm,
          status: sancao.status,
          jaRestaurada: restauradas.has(sancao.id),
        };
        if (!restauracaoDevida(candidato, agora)) {
          continue;
        }

        await tx.movimentoPontuacao.create({
          data: {
            alunoId: sancao.ocorrenciaAluno.alunoId,
            colegioId: context.colegioId,
            tipo: "RESTAURACAO_SANCAO",
            valor: valorRestauracao(Number(sancao.impactoPontos)),
            origemTipo: "sancao_restauracao",
            origemId: sancao.id,
            descricao: `Restauração anual da sanção ${sancao.tipoSancaoCodigo}`,
            registradoPorId: context.usuarioId,
          },
        });
        contador += 1;
      }

      if (contador > 0) {
        await registerAudit(
          {
            usuarioId: context.usuarioId,
            colegioId: context.colegioId,
            acao: "PROCESSAMENTO_RESTAURACOES",
            entidade: "movimentos_pontuacao",
            dadosNovos: { restauracoes: contador },
            metadata,
          },
          tx,
        );
      }

      return contador;
    });

    revalidatePath("/disciplina/comportamento");
    return actionSuccess(
      total === 0
        ? "Nenhuma restauração devida no momento."
        : `${total} restauração(ões) lançada(s) no histórico.`,
    );
  } catch {
    return actionError("Não foi possível processar as restaurações.");
  }
}
