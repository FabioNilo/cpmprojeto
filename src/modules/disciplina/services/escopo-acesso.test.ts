import { describe, expect, it } from "vitest";

import { PERMISSIONS } from "@/modules/rbac/permissions";
import { ROLE_PERMISSION_MATRIX } from "@/modules/rbac/role-permission-matrix";

import {
  escopoOcorrencia,
  filtroAnexoLegivel,
  filtroAnexoRemovivel,
} from "./escopo-acesso";

const ctx = (perfil: string) => ({
  usuarioId: "u1",
  colegioId: "c1",
  permissoes: ROLE_PERMISSION_MATRIX[perfil],
});

describe("escopo-acesso", () => {
  it("militar so alcanca as proprias comunicacoes e anexos", () => {
    expect(escopoOcorrencia(ctx("MILITAR"))).toEqual({
      colegioId: "c1",
      comunicanteId: "u1",
    });
    expect(filtroAnexoLegivel(ctx("MILITAR"))).toEqual({
      colegioId: "c1",
      OR: [{ ocorrencia: { comunicanteId: "u1" } }],
    });
    expect(filtroAnexoRemovivel(ctx("MILITAR"))).toMatchObject({
      enviadoPorId: "u1",
    });
  });

  it("responsavel nao abre anexo pela rota interna, mesmo com anexos.manage", () => {
    expect(ctx("RESPONSAVEL").permissoes).toContain(PERMISSIONS.ANEXOS_MANAGE);
    expect(filtroAnexoLegivel(ctx("RESPONSAVEL"))).toEqual({
      colegioId: "c1",
      id: { in: [] },
    });
  });

  it("chefe do corpo de alunos alcanca o colegio inteiro", () => {
    expect(escopoOcorrencia(ctx("CHEFE_CORPO_ALUNOS"))).toEqual({
      colegioId: "c1",
    });
    expect(filtroAnexoRemovivel(ctx("CHEFE_CORPO_ALUNOS"))).toEqual({
      colegioId: "c1",
    });
  });
});
