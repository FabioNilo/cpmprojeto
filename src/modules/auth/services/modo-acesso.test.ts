import { describe, expect, it } from "vitest";

import { ROLE_CODES } from "@/modules/rbac/permissions";

import { perfisDoModo, resolverModo } from "./modo-acesso";

describe("resolverModo", () => {
  it("conta de servico comum (as 14 do Corpo de Alunos): sem escolha", () => {
    expect(
      resolverModo({
        perfis: [ROLE_CODES.MILITAR],
        temRegistroResponsavel: false,
        modoSessao: null,
      }),
    ).toEqual({
      modo: "SERVICO",
      modosDisponiveis: ["SERVICO"],
      precisaEscolher: false,
    });
  });

  it("responsavel puro continua indo para o portal", () => {
    const r = resolverModo({
      perfis: [ROLE_CODES.RESPONSAVEL],
      temRegistroResponsavel: true,
      modoSessao: null,
    });
    expect(r.modo).toBe("RESPONSAVEL");
    expect(r.precisaEscolher).toBe(false);
  });

  it("PM-pai sem modo na sessao precisa escolher", () => {
    const r = resolverModo({
      perfis: [ROLE_CODES.MILITAR, ROLE_CODES.RESPONSAVEL],
      temRegistroResponsavel: true,
      modoSessao: null,
    });
    expect(r.precisaEscolher).toBe(true);
    expect(r.modo).toBeNull();
    expect(r.modosDisponiveis).toHaveLength(2);
  });

  it("PM-pai com modo escolhido usa o modo da sessao; valor invalido nao vale", () => {
    const dupla = [ROLE_CODES.MILITAR, ROLE_CODES.RESPONSAVEL];
    expect(
      resolverModo({ perfis: dupla, temRegistroResponsavel: true, modoSessao: "SERVICO" }).modo,
    ).toBe("SERVICO");
    expect(
      resolverModo({ perfis: dupla, temRegistroResponsavel: true, modoSessao: "ADMIN" }).precisaEscolher,
    ).toBe(true);
  });
});

describe("perfisDoModo (isolamento)", () => {
  const perfis = [ROLE_CODES.MILITAR, ROLE_CODES.RESPONSAVEL];
  it("servico nao enxerga o perfil de responsavel", () => {
    expect(perfisDoModo(perfis, "SERVICO")).toEqual([ROLE_CODES.MILITAR]);
  });
  it("responsavel nao enxerga perfil de servico", () => {
    expect(perfisDoModo(perfis, "RESPONSAVEL")).toEqual([ROLE_CODES.RESPONSAVEL]);
  });
  it("sem modo nao ha perfil nenhum", () => {
    expect(perfisDoModo(perfis, null)).toEqual([]);
  });
});
