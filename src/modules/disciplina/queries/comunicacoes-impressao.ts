import "server-only";

import type { Prisma } from "@prisma/client";

import { prisma } from "@/db/prisma";
import type { DadosComunicacao } from "@/lib/pdf/comunicacao-documento";
import { turmaWhere } from "@/modules/alunos/queries/search-alunos";
import { ROLE_CODES } from "@/modules/rbac/permissions";
import { parseTurmaNome } from "@/modules/turmas/services/turma-nome";

import type { StatusOcorrencia } from "../constants";

export const LIMITE_LOTE = 200;

// O cadastro do colegio nao guarda a cidade.
const CIDADE_POR_COLEGIO: Record<string, string> = { "CPM-BA-RG": "Ilhéus" };

export type FiltroImpressao = {
  status?: StatusOcorrencia;
  inicio?: Date;
  fimExclusivo?: Date;
  serie?: string;
  sala?: string;
};

// Uma linha por aluno (processo). Rascunho nunca; arquivada so se pedida.
export async function listarParaImpressao(
  escopo: Prisma.OcorrenciaWhereInput,
  colegioId: string,
  filtro: FiltroImpressao,
) {
  const matriculas = turmaWhere(colegioId, filtro.serie, filtro.sala);
  return prisma.ocorrenciaAluno.findMany({
    where: {
      numeroProcesso: { not: null },
      ocorrencia: {
        AND: [
          escopo,
          {
            status: filtro.status
              ? { equals: filtro.status, not: "RASCUNHO" }
              : { notIn: ["RASCUNHO", "ARQUIVADA"] },
            dataOcorrencia: {
              gte: filtro.inicio,
              lt: filtro.fimExclusivo,
            },
          },
        ],
      },
      ...(matriculas ? { aluno: { matriculas } } : {}),
    },
    orderBy: [
      { ocorrencia: { dataOcorrencia: "desc" } },
      { numeroProcesso: "desc" },
    ],
    take: LIMITE_LOTE + 1,
    select: {
      id: true,
      numeroProcesso: true,
      aluno: {
        select: {
          nome: true,
          matriculas: {
            where: { colegioId, ativa: true },
            select: { turma: { select: { nome: true } } },
            take: 1,
          },
        },
      },
      ocorrencia: {
        select: {
          status: true,
          dataOcorrencia: true,
          comunicante: { select: { nome: true } },
        },
      },
    },
  });
}

// Dados do formulario impresso. O escopo garante que ninguem imprime processo
// que nao pode ver, mesmo informando o id.
export async function carregarComunicacoes(
  ids: string[],
  escopo: Prisma.OcorrenciaWhereInput,
): Promise<DadosComunicacao[]> {
  const processos = await prisma.ocorrenciaAluno.findMany({
    where: {
      id: { in: ids },
      numeroProcesso: { not: null },
      ocorrencia: escopo,
    },
    select: {
      numeroProcesso: true,
      aluno: {
        select: {
          nome: true,
          matriculaGeral: true,
          matriculas: {
            where: { ativa: true },
            select: { colegioId: true, turma: { select: { nome: true } } },
          },
        },
      },
      enquadramentos: {
        where: { revogadoEm: null },
        select: { transgressao: { select: { descricao: true } } },
      },
      ocorrencia: {
        select: {
          colegioId: true,
          materia: true,
          dataOcorrencia: true,
          local: true,
          descricao: true,
          motivoSugerido: { select: { descricao: true } },
          comunicante: { select: { nome: true, posto: true } },
          colegio: { select: { nome: true, codigo: true } },
        },
      },
    },
  });
  if (processos.length === 0) return [];

  // So preenche o nome do Chefe do CA quando ha exatamente um ativo.
  const chefes = await prisma.usuario.findMany({
    where: {
      ativo: true,
      colegios: {
        some: {
          colegioId: processos[0].ocorrencia.colegioId,
          ativo: true,
          perfis: {
            some: { perfil: { codigo: ROLE_CODES.CHEFE_CORPO_ALUNOS } },
          },
        },
      },
    },
    select: { nome: true, posto: true },
    take: 2,
  });
  const chefeCA =
    chefes.length === 1
      ? [chefes[0].nome, chefes[0].posto].filter(Boolean).join(" - ")
      : null;

  return processos
    .map((p) => {
      const turmaNome = p.aluno.matriculas.find(
        (m) => m.colegioId === p.ocorrencia.colegioId,
      )?.turma.nome;
      const partes = turmaNome ? parseTurmaNome(turmaNome) : null;
      const transgressao =
        p.enquadramentos.map((e) => e.transgressao.descricao).join("; ") ||
        p.ocorrencia.motivoSugerido?.descricao;
      return {
        unidade: p.ocorrencia.colegio.nome,
        cidade: CIDADE_POR_COLEGIO[p.ocorrencia.colegio.codigo] ?? null,
        numeroProcesso: p.numeroProcesso,
        materia: p.ocorrencia.materia,
        dataOcorrencia: p.ocorrencia.dataOcorrencia,
        local: p.ocorrencia.local,
        comunicante: p.ocorrencia.comunicante.nome,
        comunicantePosto: p.ocorrencia.comunicante.posto,
        aluno: p.aluno.nome,
        matricula: p.aluno.matriculaGeral,
        serie: partes?.serie,
        turma: partes?.sala,
        transgressao,
        descricao: p.ocorrencia.descricao,
        chefeCA,
      };
    })
    // Ordem de distribuicao: por turma e, dentro dela, por nome.
    .sort((a, b) =>
      `${a.serie} ${a.turma} ${a.aluno}`.localeCompare(
        `${b.serie} ${b.turma} ${b.aluno}`,
        "pt-BR",
        { numeric: true },
      ),
    );
}
