import { describe, expect, it } from "vitest";

import {
  construirNotificacaoSolucao,
  podeConfirmarCienciaResultado,
  podeRegistrarSolucao,
  rotuloCiencia,
} from "./solucao-rules";

describe("podeRegistrarSolucao", () => {
  it("nao vale em rascunho nem arquivada", () => {
    expect(podeRegistrarSolucao("RASCUNHO")).toBe(false);
    expect(podeRegistrarSolucao("ARQUIVADA")).toBe(false);
  });
  it("vale do envio ate o encerramento", () => {
    for (const s of ["ENVIADA", "EM_ANALISE", "DECIDIDA", "ENCERRADA"] as const) {
      expect(podeRegistrarSolucao(s)).toBe(true);
    }
  });
});

describe("podeConfirmarCienciaResultado", () => {
  const base = {
    statusOcorrencia: "EM_ANALISE" as const,
    temSolucao: false,
    temDecisaoVigente: false,
    jaTemCienciaResultado: false,
  };
  it("exige solucao ou decisao", () => {
    expect(podeConfirmarCienciaResultado(base)).toBe(false);
    expect(podeConfirmarCienciaResultado({ ...base, temSolucao: true })).toBe(true);
    expect(podeConfirmarCienciaResultado({ ...base, temDecisaoVigente: true })).toBe(true);
  });
  it("so uma vez", () => {
    expect(
      podeConfirmarCienciaResultado({ ...base, temSolucao: true, jaTemCienciaResultado: true }),
    ).toBe(false);
  });
  it("nao em comunicacao arquivada", () => {
    expect(
      podeConfirmarCienciaResultado({ ...base, temSolucao: true, statusOcorrencia: "ARQUIVADA" }),
    ).toBe(false);
  });
});

describe("rotulos e notificacao", () => {
  it("DECISAO aparece como Resultado", () => {
    expect(rotuloCiencia("DECISAO")).toBe("Resultado");
    expect(rotuloCiencia("OCORRENCIA")).toBe("Comunicação");
  });
  it("notificacao cita o processo e o aluno", () => {
    const n = construirNotificacaoSolucao({ numeroProcesso: "X-2026-1", alunoNome: "Ana" });
    expect(n.titulo).toContain("X-2026-1");
    expect(n.mensagem).toContain("Ana");
  });
});
