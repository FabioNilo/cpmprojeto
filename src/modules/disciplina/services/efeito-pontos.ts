import "server-only";

import type { Prisma } from "@prisma/client";

// Quanto uma sancao deve estar descontando agora, comparado com o que o
// historico mostra. Em vez de cada acao supor o estado anterior (e devolver ou
// descontar em dobro), lanca apenas a DIFERENCA:
// - sancao valendo e ainda nao restaurada: desconta o impacto;
// - suspensa, anulada ou ja restaurada apos 1 ano: nao desconta nada.
export async function ajustarPontosDaSancao(
  tx: Prisma.TransactionClient,
  dados: {
    sancaoId: string;
    alunoId: string;
    colegioId: string;
    impactoPontos: number;
    valendo: boolean;
    origemTipo: "sancao_anulacao" | "sancao_suspensao" | "sancao_retomada";
    descricao: string;
    registradoPorId: string;
  },
): Promise<void> {
  const movimentos = await tx.movimentoPontuacao.findMany({
    where: { colegioId: dados.colegioId, origemId: dados.sancaoId },
    select: { valor: true, origemTipo: true },
  });
  const lancado = movimentos.reduce((total, m) => total + Number(m.valor), 0);
  const restaurada = movimentos.some(
    (m) => m.origemTipo === "sancao_restauracao",
  );
  const alvo = dados.valendo && !restaurada ? dados.impactoPontos : 0;
  const diferenca = Math.round((alvo - lancado) * 100) / 100;
  if (diferenca === 0) {
    return;
  }

  await tx.movimentoPontuacao.create({
    data: {
      alunoId: dados.alunoId,
      colegioId: dados.colegioId,
      tipo: "AJUSTE_ADMINISTRATIVO",
      valor: diferenca,
      origemTipo: dados.origemTipo,
      origemId: dados.sancaoId,
      descricao: dados.descricao,
      registradoPorId: dados.registradoPorId,
    },
  });
}
