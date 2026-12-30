import { describe, expect, it } from "vitest";

import {
  calcularFimInicial,
  calcularFimProrrogado,
  ehDiaLetivo,
  feriadosPadrao,
  fimDoDia,
  proximosDiasLetivos,
} from "./dias-letivos";

const nenhum = new Set<string>();

describe("feriados padrao", () => {
  it("inclui nacionais, 2 de julho e Sexta-feira Santa", () => {
    const f = feriadosPadrao(2026);
    expect(f.get("2026-01-01")).toBeDefined();
    expect(f.get("2026-07-02")).toBe("Independência da Bahia");
    expect(f.get("2026-11-20")).toBe("Consciência Negra");
    // Pascoa 2026: 5 de abril -> Sexta-feira Santa 3 de abril.
    expect(f.get("2026-04-03")).toBe("Sexta-feira Santa");
  });

  it("calcula a Sexta-feira Santa de outros anos", () => {
    // Pascoa 2027: 28/03 -> sexta 26/03. Pascoa 2025: 20/04 -> sexta 18/04.
    expect(feriadosPadrao(2027).get("2027-03-26")).toBe("Sexta-feira Santa");
    expect(feriadosPadrao(2025).get("2025-04-18")).toBe("Sexta-feira Santa");
  });
});

describe("dia letivo", () => {
  it("segunda a sexta sao letivos; sabado e domingo nao", () => {
    expect(ehDiaLetivo("2026-12-30", nenhum)).toBe(true); // quarta
    expect(ehDiaLetivo("2026-12-26", nenhum)).toBe(false); // sabado
    expect(ehDiaLetivo("2026-12-27", nenhum)).toBe(false); // domingo
  });

  it("feriado e dia cadastrado pela direcao nao sao letivos", () => {
    expect(ehDiaLetivo("2026-12-25", nenhum)).toBe(false); // Natal, sexta
    expect(ehDiaLetivo("2026-12-30", new Set(["2026-12-30"]))).toBe(false);
  });
});

describe("afastamento de 5 dias letivos", () => {
  it("semana limpa: segunda a sexta", () => {
    const { ultimoDia, fim } = calcularFimInicial("2026-08-03", nenhum);
    expect(ultimoDia).toBe("2026-08-07");
    expect(fim).toEqual(fimDoDia("2026-08-07"));
    expect(fim.toISOString()).toBe("2026-08-08T02:59:59.999Z");
  });

  it("comeca no sabado: o primeiro dia letivo e a segunda", () => {
    expect(calcularFimInicial("2026-08-01", nenhum).ultimoDia).toBe("2026-08-07");
  });

  it("comeca na quarta: atravessa o fim de semana", () => {
    expect(calcularFimInicial("2026-08-05", nenhum).ultimoDia).toBe("2026-08-11");
  });

  it("pula feriado no meio (7 de setembro, segunda)", () => {
    // 04/09 sex conta; 07/09 seg e feriado; 08..11 contam => 5o dia = 11/09.
    expect(calcularFimInicial("2026-09-04", nenhum).ultimoDia).toBe("2026-09-11");
  });

  it("pula dia nao letivo cadastrado", () => {
    const extras = new Set(["2026-08-05"]);
    expect(calcularFimInicial("2026-08-03", extras).ultimoDia).toBe("2026-08-10");
  });

  it("atravessa a virada do ano", () => {
    // 30/12 qua, 31/12 qui, 01/01 feriado, 02/01 sex, 05/01 seg, 06/01 ter.
    expect(calcularFimInicial("2026-12-30", nenhum).ultimoDia).toBe("2027-01-06");
  });

  it("prorrogacao: mais 5 dias letivos depois do ultimo dia", () => {
    const inicial = calcularFimInicial("2026-08-03", nenhum);
    expect(calcularFimProrrogado(inicial.ultimoDia, nenhum).ultimoDia).toBe(
      "2026-08-14",
    );
  });

  it("devolve os dias contados em ordem", () => {
    expect(proximosDiasLetivos("2026-08-07", 3, nenhum)).toEqual([
      "2026-08-07",
      "2026-08-10",
      "2026-08-11",
    ]);
  });
});
