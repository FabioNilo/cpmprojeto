import { describe, expect, it } from "vitest";

import {
  construirNotificacaoRespostaAusencia,
  descreverPeriodo,
  hojeBahia,
  parseDataISO,
  podeAnalisarAviso,
  validarAviso,
} from "./ausencia-rules";

const hoje = parseDataISO("2026-11-27")!;
const d = (s: string) => parseDataISO(s)!;

describe("parseDataISO e hojeBahia", () => {
  it("aceita so datas reais AAAA-MM-DD", () => {
    expect(parseDataISO("2026-02-30")).toBeNull();
    expect(parseDataISO("27/11/2026")).toBeNull();
    expect(parseDataISO("2026-11-27")?.toISOString()).toBe("2026-11-27T00:00:00.000Z");
  });
  it("hoje usa o fuso da Bahia (UTC-3)", () => {
    // 01:00 UTC de 28/11 ainda e 27/11 na Bahia.
    expect(hojeBahia(new Date("2026-11-28T01:00:00Z")).toISOString()).toBe(
      "2026-11-27T00:00:00.000Z",
    );
  });
});

describe("validarAviso", () => {
  it("falta de um dia e periodo valido", () => {
    expect(validarAviso({ tipo: "FALTA", dataInicio: d("2026-11-25"), dataFim: null, horaChegada: null }, hoje)).toBeNull();
    expect(validarAviso({ tipo: "FALTA", dataInicio: d("2026-11-25"), dataFim: d("2026-11-27"), horaChegada: null }, hoje)).toBeNull();
  });
  it("recusa fim antes do inicio e periodo longo", () => {
    expect(validarAviso({ tipo: "FALTA", dataInicio: d("2026-11-25"), dataFim: d("2026-11-24"), horaChegada: null }, hoje)).toMatch(/antes/);
    expect(validarAviso({ tipo: "FALTA", dataInicio: d("2026-11-01"), dataFim: d("2026-12-10"), horaChegada: null }, hoje)).toMatch(/30 dias/);
  });
  it("recusa datas muito antigas ou muito a frente", () => {
    expect(validarAviso({ tipo: "FALTA", dataInicio: d("2026-09-01"), dataFim: null, horaChegada: null }, hoje)).toMatch(/anterior/);
    expect(validarAviso({ tipo: "FALTA", dataInicio: d("2027-01-15"), dataFim: null, horaChegada: null }, hoje)).toMatch(/frente/);
  });
  it("atraso exige hora e e de um dia", () => {
    expect(validarAviso({ tipo: "ATRASO", dataInicio: d("2026-11-27"), dataFim: null, horaChegada: "07:40" }, hoje)).toBeNull();
    expect(validarAviso({ tipo: "ATRASO", dataInicio: d("2026-11-27"), dataFim: null, horaChegada: null }, hoje)).toMatch(/horário/);
    expect(validarAviso({ tipo: "ATRASO", dataInicio: d("2026-11-27"), dataFim: null, horaChegada: "25:00" }, hoje)).toMatch(/horário/);
    expect(validarAviso({ tipo: "ATRASO", dataInicio: d("2026-11-26"), dataFim: d("2026-11-27"), horaChegada: "07:40" }, hoje)).toMatch(/um dia/);
  });
});

describe("analise e textos", () => {
  it("so analisa pendente", () => {
    expect(podeAnalisarAviso("PENDENTE")).toBe(true);
    expect(podeAnalisarAviso("ACEITA")).toBe(false);
    expect(podeAnalisarAviso("NAO_ACEITA")).toBe(false);
  });
  it("descreve o periodo sem deslocar o dia", () => {
    expect(descreverPeriodo({ tipo: "FALTA", dataInicio: d("2026-11-25"), dataFim: d("2026-11-27"), horaChegada: null })).toBe("25/11/2026 a 27/11/2026");
    expect(descreverPeriodo({ tipo: "ATRASO", dataInicio: d("2026-11-27"), dataFim: null, horaChegada: "07:40" })).toBe("27/11/2026, chegada às 07:40");
  });
  it("notificacao de resposta", () => {
    const n = construirNotificacaoRespostaAusencia({ tipo: "FALTA", status: "NAO_ACEITA", alunoNome: "Ana", periodo: "25/11/2026" });
    expect(n.titulo).toBe("Justificativa de falta não aceita");
    expect(n.mensagem).toContain("Ana");
  });
});
