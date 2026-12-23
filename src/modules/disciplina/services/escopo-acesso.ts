import type { Prisma } from "@prisma/client";

import { PERMISSIONS } from "@/modules/rbac/permissions";

type Contexto = {
  usuarioId: string;
  colegioId: string;
  permissoes: string[];
  // Conflito de interesse (PM-pai): alunos de quem o usuario e responsavel.
  alunosImpedidos?: string[];
};

function semConflito(ctx: Contexto): Prisma.OcorrenciaWhereInput {
  return ctx.alunosImpedidos && ctx.alunosImpedidos.length > 0
    ? { NOT: { alunos: { some: { alunoId: { in: ctx.alunosImpedidos } } } } }
    : {};
}

// Quem le a escola ve tudo do colegio ativo; os demais, so o que comunicaram.
export function escopoOcorrencia(ctx: Contexto): Prisma.OcorrenciaWhereInput {
  return ctx.permissoes.includes(PERMISSIONS.OCORRENCIAS_READ_SCHOOL)
    ? { colegioId: ctx.colegioId, ...semConflito(ctx) }
    : {
        colegioId: ctx.colegioId,
        comunicanteId: ctx.usuarioId,
        ...semConflito(ctx),
      };
}

// Anexos que o usuario pode abrir. "anexos.manage" sozinha nao libera leitura:
// o responsavel usa a rota do portal, restrita aos filhos dele.
export function filtroAnexoLegivel(ctx: Contexto): Prisma.AnexoWhereInput {
  const regras: Prisma.AnexoWhereInput[] = [];
  if (ctx.permissoes.includes(PERMISSIONS.OCORRENCIAS_READ_SCHOOL)) {
    regras.push({ avisoAusenciaId: null });
  }
  if (ctx.permissoes.includes(PERMISSIONS.AUSENCIAS_READ)) {
    regras.push({ avisoAusenciaId: { not: null } });
  }
  if (ctx.permissoes.includes(PERMISSIONS.OCORRENCIAS_READ_OWN)) {
    regras.push({ ocorrencia: { comunicanteId: ctx.usuarioId } });
  }
  if (regras.length === 0) {
    return { colegioId: ctx.colegioId, id: { in: [] } };
  }
  const impedidos = ctx.alunosImpedidos ?? [];
  return {
    colegioId: ctx.colegioId,
    OR: regras,
    // Conflito de interesse: anexo de processo, manifestacao ou aviso de
    // ausencia de um filho do usuario nao abre em modo servico.
    ...(impedidos.length > 0
      ? {
          NOT: {
            OR: [
              { ocorrencia: { alunos: { some: { alunoId: { in: impedidos } } } } },
              { ocorrenciaAluno: { alunoId: { in: impedidos } } },
              { manifestacao: { ocorrenciaAluno: { alunoId: { in: impedidos } } } },
              { avisoAusencia: { alunoId: { in: impedidos } } },
            ],
          },
        }
      : {}),
  };
}

// Sem leitura da escola, so remove o que ele mesmo enviou na propria comunicacao.
export function filtroAnexoRemovivel(ctx: Contexto): Prisma.AnexoWhereInput {
  return ctx.permissoes.includes(PERMISSIONS.OCORRENCIAS_READ_SCHOOL)
    ? { colegioId: ctx.colegioId }
    : {
        colegioId: ctx.colegioId,
        enviadoPorId: ctx.usuarioId,
        ocorrencia: { comunicanteId: ctx.usuarioId },
      };
}
