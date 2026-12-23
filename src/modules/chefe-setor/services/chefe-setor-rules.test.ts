import { describe, expect, it } from "vitest";

import { PERMISSIONS, ROLE_CODES } from "@/modules/rbac/permissions";
import { ROLE_PERMISSION_MATRIX } from "@/modules/rbac/role-permission-matrix";
import { PERFIS_COM_PERMISSOES_TRAVADAS } from "@/modules/rbac/services/rbac-admin-rules";

import {
  PERMISSOES_NAO_DELEGAVEIS,
  permissoesDelegaveis,
  permissoesEfetivas,
  validarConcessao,
} from "./chefe-setor-rules";

const catalogo = Object.values(PERMISSIONS);
const base = {
  autorId: "autor",
  alvoId: "alvo",
  permissoesDoAutor: Object.values(PERMISSIONS) as string[],
  catalogo,
};

describe("matriz do chefe de setor", () => {
  it("o perfil nasce so com o inicio (menor privilegio)", () => {
    expect(ROLE_PERMISSION_MATRIX[ROLE_CODES.CHEFE_DE_SETOR]).toEqual([
      PERMISSIONS.DASHBOARD_ACCESS,
    ]);
  });

  it("as permissoes do perfil ficam travadas na tela de perfis", () => {
    expect(PERFIS_COM_PERMISSOES_TRAVADAS).toContain(ROLE_CODES.CHEFE_DE_SETOR);
  });

  it("nao delega gestao de usuarios, perfis, colegios nem troca de colegio", () => {
    const delegaveis = permissoesDelegaveis(catalogo);
    for (const p of PERMISSOES_NAO_DELEGAVEIS) {
      expect(delegaveis).not.toContain(p);
    }
    expect(delegaveis).toContain(PERMISSIONS.ALUNOS_READ);
  });
});

describe("validarConcessao (anti-escalada)", () => {
  it("aceita permissoes dentro da alcada do autor", () => {
    const r = validarConcessao({
      ...base,
      solicitadas: [PERMISSIONS.ALUNOS_READ, PERMISSIONS.TURMAS_READ],
    });
    expect(r).toEqual({
      ok: true,
      permissoes: [PERMISSIONS.ALUNOS_READ, PERMISSIONS.TURMAS_READ],
    });
  });

  it("sem nenhuma permissao marcada e valido", () => {
    expect(validarConcessao({ ...base, solicitadas: [] })).toEqual({
      ok: true,
      permissoes: [],
    });
  });

  it("recusa autoconcessao", () => {
    const r = validarConcessao({
      ...base,
      alvoId: "autor",
      solicitadas: [PERMISSIONS.ALUNOS_READ],
    });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.motivo).toBe("AUTO_CONCESSAO");
  });

  it("recusa permissao que o autor nao tem", () => {
    const r = validarConcessao({
      ...base,
      permissoesDoAutor: [PERMISSIONS.ALUNOS_READ],
      solicitadas: [PERMISSIONS.ALUNOS_READ, PERMISSIONS.SANCOES_APPLY],
    });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.motivo).toBe("ACIMA_DA_ALCADA");
    expect(!r.ok && r.permissoes).toEqual([PERMISSIONS.SANCOES_APPLY]);
  });

  it("recusa permissao nao delegavel mesmo para quem a possui", () => {
    const r = validarConcessao({
      ...base,
      solicitadas: [PERMISSIONS.USUARIOS_MANAGE],
    });
    expect(!r.ok && r.motivo).toBe("NAO_DELEGAVEL");
  });

  it("recusa codigo fora do catalogo", () => {
    const r = validarConcessao({ ...base, solicitadas: ["root.all"] });
    expect(!r.ok && r.motivo).toBe("PERMISSAO_DESCONHECIDA");
  });
});

describe("permissoesEfetivas", () => {
  it("chefe de setor soma as concedidas ao perfil", () => {
    const r = permissoesEfetivas({
      perfis: [ROLE_CODES.CHEFE_DE_SETOR],
      doPerfil: [PERMISSIONS.DASHBOARD_ACCESS],
      concedidas: [PERMISSIONS.ALUNOS_READ],
    });
    expect(r.sort()).toEqual(
      [PERMISSIONS.ALUNOS_READ, PERMISSIONS.DASHBOARD_ACCESS].sort(),
    );
  });

  it("sem concessao so ve o inicio", () => {
    expect(
      permissoesEfetivas({
        perfis: [ROLE_CODES.CHEFE_DE_SETOR],
        doPerfil: [PERMISSIONS.DASHBOARD_ACCESS],
        concedidas: [],
      }),
    ).toEqual([PERMISSIONS.DASHBOARD_ACCESS]);
  });

  it("concessoes orfas de quem nao e chefe ficam dormentes", () => {
    expect(
      permissoesEfetivas({
        perfis: [ROLE_CODES.MILITAR],
        doPerfil: [PERMISSIONS.DASHBOARD_ACCESS],
        concedidas: [PERMISSIONS.SANCOES_APPLY],
      }),
    ).toEqual([PERMISSIONS.DASHBOARD_ACCESS]);
  });

  it("ignora nao delegavel gravado direto no banco", () => {
    expect(
      permissoesEfetivas({
        perfis: [ROLE_CODES.CHEFE_DE_SETOR],
        doPerfil: [PERMISSIONS.DASHBOARD_ACCESS],
        concedidas: [PERMISSIONS.USUARIOS_MANAGE],
      }),
    ).toEqual([PERMISSIONS.DASHBOARD_ACCESS]);
  });
});
