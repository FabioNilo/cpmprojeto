import "server-only";

import type { Prisma } from "@prisma/client";

// Fase 2 (ADR-0001): quem vai mudar um processo trava primeiro a LINHA DA
// OCORRENCIA. A segunda pessoa espera a primeira terminar e, so entao, le o
// estado ja atualizado. Chamar como PRIMEIRA instrucao da transacao, antes de
// qualquer leitura que decida o que sera gravado. Ordem das travas: ocorrencia
// e depois o contador de numeracao (nunca o contrario).
//
// Vale porque o banco usa READ COMMITTED: cada consulta feita depois da trava
// enxerga o que ja foi confirmado pelos outros.

// Janela em que um lancamento identico e tratado como clique repetido.
export const JANELA_REPETICAO_MS = 60_000;

type Alvo =
  | { ocorrenciaId: string }
  | { ocorrenciaAlunoId: string }
  | { sancaoId: string }
  | { reconsideracaoId: string }
  | { conselhoId: string }
  | { sindicanciaId: string }
  | { afastamentoId: string };

export async function travarOcorrencia(
  tx: Prisma.TransactionClient,
  alvo: Alvo,
): Promise<void> {
  if ("ocorrenciaId" in alvo) {
    await tx.$queryRaw`
      SELECT 1 FROM "ocorrencias" WHERE "id" = ${alvo.ocorrenciaId}::uuid
      FOR NO KEY UPDATE`;
  } else if ("ocorrenciaAlunoId" in alvo) {
    await tx.$queryRaw`
      SELECT 1 FROM "ocorrencias" o
      JOIN "ocorrencia_alunos" p ON p."ocorrencia_id" = o."id"
      WHERE p."id" = ${alvo.ocorrenciaAlunoId}::uuid
      FOR NO KEY UPDATE OF o`;
  } else if ("sancaoId" in alvo) {
    await tx.$queryRaw`
      SELECT 1 FROM "ocorrencias" o
      JOIN "ocorrencia_alunos" p ON p."ocorrencia_id" = o."id"
      JOIN "sancoes" x ON x."ocorrencia_aluno_id" = p."id"
      WHERE x."id" = ${alvo.sancaoId}::uuid
      FOR NO KEY UPDATE OF o`;
  } else if ("reconsideracaoId" in alvo) {
    await tx.$queryRaw`
      SELECT 1 FROM "ocorrencias" o
      JOIN "ocorrencia_alunos" p ON p."ocorrencia_id" = o."id"
      JOIN "reconsideracoes" x ON x."ocorrencia_aluno_id" = p."id"
      WHERE x."id" = ${alvo.reconsideracaoId}::uuid
      FOR NO KEY UPDATE OF o`;
  } else if ("conselhoId" in alvo) {
    await tx.$queryRaw`
      SELECT 1 FROM "ocorrencias" o
      JOIN "ocorrencia_alunos" p ON p."ocorrencia_id" = o."id"
      JOIN "conselhos_disciplinares" x ON x."ocorrencia_aluno_id" = p."id"
      WHERE x."id" = ${alvo.conselhoId}::uuid
      FOR NO KEY UPDATE OF o`;
  } else if ("sindicanciaId" in alvo) {
    await tx.$queryRaw`
      SELECT 1 FROM "ocorrencias" o
      JOIN "sindicancias" x ON x."ocorrencia_id" = o."id"
      WHERE x."id" = ${alvo.sindicanciaId}::uuid
      FOR NO KEY UPDATE OF o`;
  } else {
    await tx.$queryRaw`
      SELECT 1 FROM "ocorrencias" o
      JOIN "ocorrencia_alunos" p ON p."ocorrencia_id" = o."id"
      JOIN "afastamentos_cautelares" x ON x."ocorrencia_aluno_id" = p."id"
      WHERE x."id" = ${alvo.afastamentoId}::uuid
      FOR NO KEY UPDATE OF o`;
  }
}

// Mesma ideia para operacoes que giram em torno do aluno (transferencia,
// pontuacao, ficha).
export async function travarAluno(
  tx: Prisma.TransactionClient,
  alunoId: string,
): Promise<void> {
  await tx.$queryRaw`
    SELECT 1 FROM "alunos" WHERE "id" = ${alunoId}::uuid FOR NO KEY UPDATE`;
}
