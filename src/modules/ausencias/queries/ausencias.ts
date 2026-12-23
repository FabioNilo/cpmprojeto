import "server-only";

import { prisma } from "@/db/prisma";

const selectAnexos = {
  where: { removidoEm: null },
  orderBy: { createdAt: "asc" },
  select: { id: true, nomeArquivo: true, contentType: true, tamanhoBytes: true },
} as const;

// Filhos do responsavel logado no colegio ativo (para o formulario).
export async function listFilhosDoResponsavel(usuarioId: string, colegioId: string) {
  const vinculos = await prisma.alunoResponsavel.findMany({
    where: {
      responsavel: { usuarioId },
      aluno: { vinculosColegio: { some: { colegioId } } },
    },
    orderBy: { aluno: { nome: "asc" } },
    select: { aluno: { select: { id: true, nome: true } } },
  });
  return vinculos.map((v) => v.aluno);
}

// Avisos dos filhos do responsavel (inclusive os enviados pelo outro
// responsavel do mesmo aluno), mais recentes primeiro.
export async function listAvisosDoResponsavel(usuarioId: string, colegioId: string) {
  return prisma.avisoAusencia.findMany({
    where: {
      colegioId,
      aluno: { responsaveis: { some: { responsavel: { usuarioId } } } },
    },
    orderBy: { criadoEm: "desc" },
    take: 30,
    select: {
      id: true,
      tipo: true,
      dataInicio: true,
      dataFim: true,
      horaChegada: true,
      motivo: true,
      status: true,
      parecer: true,
      criadoEm: true,
      analisadoEm: true,
      aluno: { select: { nome: true } },
      anexos: selectAnexos,
    },
  });
}

export type FiltroAvisos = {
  status: "PENDENTE" | "TODOS";
  busca?: string;
  // Conflito de interesse (PM-pai em modo servico): filhos do usuario.
  excluirAlunoIds?: string[];
};

export async function listAvisosEscola(colegioId: string, filtro: FiltroAvisos) {
  const busca = filtro.busca?.trim();
  return prisma.avisoAusencia.findMany({
    where: {
      colegioId,
      ...(filtro.excluirAlunoIds && filtro.excluirAlunoIds.length > 0
        ? { alunoId: { notIn: filtro.excluirAlunoIds } }
        : {}),
      ...(filtro.status === "PENDENTE" ? { status: "PENDENTE" as const } : {}),
      ...(busca
        ? { aluno: { nome: { contains: busca, mode: "insensitive" as const } } }
        : {}),
    },
    orderBy:
      filtro.status === "PENDENTE" ? { criadoEm: "asc" } : { criadoEm: "desc" },
    take: 200,
    select: {
      id: true,
      tipo: true,
      dataInicio: true,
      dataFim: true,
      horaChegada: true,
      motivo: true,
      status: true,
      parecer: true,
      criadoEm: true,
      analisadoEm: true,
      analisadoPor: { select: { nome: true } },
      aluno: {
        select: {
          id: true,
          nome: true,
          matriculaGeral: true,
          matriculas: {
            where: { colegioId, ativa: true },
            take: 1,
            select: { turma: { select: { nome: true } } },
          },
        },
      },
      responsavel: {
        select: { telefone: true, usuario: { select: { nome: true } } },
      },
      anexos: selectAnexos,
    },
  });
}

export async function contarAvisosPendentes(colegioId: string) {
  return prisma.avisoAusencia.count({ where: { colegioId, status: "PENDENTE" } });
}

export async function listAvisosDoAluno(alunoId: string, colegioId: string) {
  return prisma.avisoAusencia.findMany({
    where: { alunoId, colegioId },
    orderBy: { dataInicio: "desc" },
    take: 50,
    select: {
      id: true,
      tipo: true,
      dataInicio: true,
      dataFim: true,
      horaChegada: true,
      status: true,
      motivo: true,
    },
  });
}
