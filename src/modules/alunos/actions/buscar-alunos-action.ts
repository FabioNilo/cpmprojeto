"use server";

import { PERMISSIONS } from "@/modules/rbac/permissions";
import { getTenantContext } from "@/modules/tenancy/services/tenant-context";

import {
  listAlunosParaSelecao,
  type AlunoOpcao,
} from "../queries/search-alunos";
import {
  LIMITE_SELECAO_ALUNOS,
  recortarNoLimite,
} from "../services/selecao-alunos";

const PERMISSOES_PERMITIDAS = [
  PERMISSIONS.ALUNOS_READ,
  PERMISSIONS.OCORRENCIAS_CREATE,
  PERMISSIONS.MATRICULAS_MANAGE,
  PERMISSIONS.RESPONSAVEIS_MANAGE,
  PERMISSIONS.ALUNOS_TRANSFER,
];

export async function buscarAlunosParaSelecaoAction(input: {
  serie?: string;
  sala?: string;
  termo?: string;
}): Promise<{ alunos: AlunoOpcao[]; cortado: boolean }> {
  const context = await getTenantContext();
  if (
    !PERMISSOES_PERMITIDAS.some((p) => context.permissoes.includes(p))
  ) {
    return { alunos: [], cortado: false };
  }
  return recortarNoLimite(
    await listAlunosParaSelecao(
      context.colegioId,
      input,
      LIMITE_SELECAO_ALUNOS + 1,
    ),
  );
}
