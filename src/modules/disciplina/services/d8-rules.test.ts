import { describe, expect, it } from "vitest";

import {
  formatarNumeroConselho,
  formatarNumeroSindicancia,
  podeAvancarSindicancia,
  podeConcluirConselho,
  podeConcluirSindicancia,
  podeEncerrarAfastamento,
  podeInstaurarConselho,
  podeInstaurarSindicancia,
  permiteAfastamentoPorNatureza,
  podeProrrogarAfastamento,
} from "./d8-rules";

describe("d8-rules", () => {
  it("afastamento so em falta de natureza eliminatoria (motivo sugerido ou enquadramento vigente)", () => {
    const vazio = { motivoSugeridoNatureza: null, enquadramentos: [] };
    expect(permiteAfastamentoPorNatureza(vazio)).toBe(false);
    expect(
      permiteAfastamentoPorNatureza({ ...vazio, motivoSugeridoNatureza: "GRAVE" }),
    ).toBe(false);
    expect(
      permiteAfastamentoPorNatureza({ ...vazio, motivoSugeridoNatureza: "ELIMINATORIA" }),
    ).toBe(true);
    expect(
      permiteAfastamentoPorNatureza({
        motivoSugeridoNatureza: "LEVE",
        enquadramentos: [{ natureza: "ELIMINATORIA", revogadoEm: null }],
      }),
    ).toBe(true);
    expect(
      permiteAfastamentoPorNatureza({
        motivoSugeridoNatureza: null,
        enquadramentos: [{ natureza: "ELIMINATORIA", revogadoEm: new Date() }],
      }),
    ).toBe(false);
  });

  it("afastamento: prorroga so quando ATIVO; encerra ATIVO ou PRORROGADO", () => {
    expect(podeProrrogarAfastamento("ATIVO")).toBe(true);
    expect(podeProrrogarAfastamento("PRORROGADO")).toBe(false);
    expect(podeEncerrarAfastamento("PRORROGADO")).toBe(true);
    expect(podeEncerrarAfastamento("ENCERRADO")).toBe(false);
  });

  it("sindicancia e conselho: transicoes", () => {
    expect(podeAvancarSindicancia("INSTAURADA")).toBe(true);
    expect(podeAvancarSindicancia("EM_ANDAMENTO")).toBe(false);
    expect(podeConcluirSindicancia("EM_ANDAMENTO")).toBe(true);
    expect(podeConcluirSindicancia("CONCLUIDA")).toBe(false);
    expect(podeConcluirConselho("EM_SESSAO")).toBe(true);
    expect(podeConcluirConselho("CONCLUIDO")).toBe(false);
  });

  it("numeracao de sindicancia e conselho", () => {
    expect(formatarNumeroSindicancia("CPM-BA-RG", 2026, 1)).toBe(
      "CPM-BA-RG-SIND/2026/0001",
    );
    expect(formatarNumeroConselho("CPM-BA-RG", 2026, 4)).toBe(
      "CPM-BA-RG-CD/2026/0004",
    );
  });
});

describe("sindicancia unica e conselho depois da sindicancia", () => {
  it("permite instaurar sindicancia so quando o caso ainda nao tem nenhuma", () => {
    expect(podeInstaurarSindicancia([])).toBe(true);
    for (const status of ["INSTAURADA", "EM_ANDAMENTO", "CONCLUIDA", "ARQUIVADA"] as const) {
      expect(podeInstaurarSindicancia([{ status }])).toBe(false);
    }
  });

  it("permite conselho somente com sindicancia concluida", () => {
    expect(podeInstaurarConselho([])).toBe(false);
    expect(podeInstaurarConselho([{ status: "INSTAURADA" }])).toBe(false);
    expect(podeInstaurarConselho([{ status: "EM_ANDAMENTO" }])).toBe(false);
    expect(podeInstaurarConselho([{ status: "ARQUIVADA" }])).toBe(false);
    expect(podeInstaurarConselho([{ status: "CONCLUIDA" }])).toBe(true);
  });
});
