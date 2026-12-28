import { describe, expect, it } from "vitest";

import {
  caminhoLoginExpirado,
  fimDaSessao,
  novoPrazoPorAtividade,
  formatarContador,
  lerMarcadorFim,
  restanteMs,
  SESSAO_DURACAO_MS,
  sessaoValida,
  sessaoVencida,
  tetoDaSessao,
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

describe("sessao de 30 minutos sem atividade", () => {
  it("dura 30 minutos a partir do ultimo uso", () => {
    expect(SESSAO_DURACAO_MS).toBe(30 * 60 * 1000);
    expect(fimDaSessao(login)).toEqual(minutos(30));
  });

  it("nao expira antes dos 30 minutos", () => {
    expect(sessaoValida(sessao(), minutos(0))).toBe(true);
    expect(sessaoValida(sessao(), minutos(29))).toBe(true);
    expect(sessaoValida(sessao(), new Date(minutos(30).getTime() - 1))).toBe(true);
  });

  it("expira exatamente aos 30 minutos sem uso (borda)", () => {
    expect(sessaoVencida(sessao(), minutos(30))).toBe(true);
    expect(sessaoValida(sessao(), minutos(31))).toBe(false);
  });

  it("uso renova o prazo", () => {
    const novo = novoPrazoPorAtividade(sessao(), minutos(20));
    expect(novo).toEqual(minutos(50));
    const renovada = sessao({ expiresAt: novo as Date });
    expect(sessaoValida(renovada, minutos(45))).toBe(true);
    expect(sessaoValida(renovada, minutos(50))).toBe(false);
  });

  it("nao regrava o banco por renovacao com menos de 1 minuto de ganho", () => {
    expect(novoPrazoPorAtividade(sessao(), minutos(0))).toBeNull();
    expect(novoPrazoPorAtividade(sessao(), new Date(login.getTime() + 30_000))).toBeNull();
    expect(novoPrazoPorAtividade(sessao(), minutos(1))).toEqual(minutos(31));
  });

  it("teto de 12 h desde o login: nao renova alem dele", () => {
    const teto = tetoDaSessao(login);
    expect(teto).toEqual(new Date(login.getTime() + 12 * 3600_000));
    const quaseTeto = new Date(teto.getTime() - 10 * 60_000);
    const sessaoLonga = sessao({ expiresAt: new Date(teto.getTime() - 5 * 60_000) });
    expect(novoPrazoPorAtividade(sessaoLonga, quaseTeto)).toEqual(teto);
    const noTeto = sessao({ expiresAt: teto });
    expect(novoPrazoPorAtividade(noTeto, quaseTeto)).toBeNull();
    // Mesmo com expiresAt maior no banco, o teto vence.
    const antiga = sessao({ expiresAt: new Date(login.getTime() + 8 * 24 * 3600_000) });
    expect(sessaoValida(antiga, new Date(teto.getTime() - 1))).toBe(true);
    expect(sessaoValida(antiga, teto)).toBe(false);
  });

  it("expiresAt do banco menor prevalece", () => {
    expect(sessaoValida(sessao({ expiresAt: minutos(5) }), minutos(6))).toBe(false);
  });

  it("sessao revogada nunca vale", () => {
    expect(sessaoValida(sessao({ revokedAt: minutos(1) }), minutos(2))).toBe(false);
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
