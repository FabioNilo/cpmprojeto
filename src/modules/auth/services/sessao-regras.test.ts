import { describe, expect, it } from "vitest";

import {
  caminhoLoginExpirado,
  fimDaSessao,
  formatarContador,
  lerMarcadorFim,
  restanteMs,
  SESSAO_DURACAO_MS,
  sessaoValida,
  sessaoVencida,
} from "./sessao-regras";

const login = new Date("2026-12-23T12:00:00.000Z");
const minutos = (n: number) => new Date(login.getTime() + n * 60_000);

function sessao(over: Partial<{ expiresAt: Date; revokedAt: Date | null }> = {}) {
  return {
    createdAt: login,
    expiresAt: fimDaSessao(login),
    revokedAt: null,
    ...over,
  };
}

describe("sessao de 30 minutos (tempo absoluto)", () => {
  it("dura 30 minutos", () => {
    expect(SESSAO_DURACAO_MS).toBe(30 * 60 * 1000);
    expect(fimDaSessao(login)).toEqual(minutos(30));
  });

  it("nao expira antes dos 30 minutos", () => {
    expect(sessaoValida(sessao(), minutos(0))).toBe(true);
    expect(sessaoValida(sessao(), minutos(29))).toBe(true);
    expect(
      sessaoValida(sessao(), new Date(minutos(30).getTime() - 1)),
    ).toBe(true);
  });

  it("expira exatamente aos 30 minutos (borda)", () => {
    expect(sessaoVencida(sessao(), minutos(30))).toBe(true);
    expect(sessaoValida(sessao(), minutos(30))).toBe(false);
  });

  it("expira depois dos 30 minutos", () => {
    expect(sessaoValida(sessao(), minutos(31))).toBe(false);
  });

  it("sessao antiga de 8 dias no banco tambem cai aos 30 minutos", () => {
    const antiga = sessao({
      expiresAt: new Date(login.getTime() + 8 * 24 * 3600_000),
    });
    expect(sessaoValida(antiga, minutos(10))).toBe(true);
    expect(sessaoValida(antiga, minutos(31))).toBe(false);
  });

  it("expiresAt do banco menor que 30 min prevalece", () => {
    const curta = sessao({ expiresAt: minutos(5) });
    expect(sessaoValida(curta, minutos(6))).toBe(false);
  });

  it("sessao revogada nunca vale", () => {
    expect(sessaoValida(sessao({ revokedAt: minutos(1) }), minutos(2))).toBe(
      false,
    );
  });

  it("calcula o tempo restante sem passar de zero", () => {
    expect(restanteMs(sessao(), minutos(25))).toBe(5 * 60_000);
    expect(restanteMs(sessao(), minutos(40))).toBe(0);
  });
});

describe("cookie auxiliar de fim de sessao", () => {
  it("aceita um instante em milissegundos", () => {
    expect(lerMarcadorFim("1798027200000")).toBe(1798027200000);
  });

  it("ignora valor adulterado ou ilegivel", () => {
    expect(lerMarcadorFim(undefined)).toBeNull();
    expect(lerMarcadorFim("")).toBeNull();
    expect(lerMarcadorFim("abc")).toBeNull();
    expect(lerMarcadorFim("-1798027200000")).toBeNull();
    expect(lerMarcadorFim("1798027200000; admin=1")).toBeNull();
    expect(lerMarcadorFim("1e15")).toBeNull();
    expect(lerMarcadorFim("99999999999999999999")).toBeNull();
  });
});

describe("contador e redirecionamento", () => {
  it("formata mm:ss", () => {
    expect(formatarContador(SESSAO_DURACAO_MS)).toBe("30:00");
    expect(formatarContador(65_000)).toBe("01:05");
    expect(formatarContador(300)).toBe("00:01");
    expect(formatarContador(-5)).toBe("00:00");
  });

  it("monta o login com motivo e destino codificado", () => {
    expect(caminhoLoginExpirado("/disciplina/ocorrencias?a=1&b=2")).toBe(
      "/login?motivo=expirada&next=%2Fdisciplina%2Focorrencias%3Fa%3D1%26b%3D2",
    );
    expect(caminhoLoginExpirado()).toBe("/login?motivo=expirada");
  });
});
