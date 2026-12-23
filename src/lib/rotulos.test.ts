import { describe, expect, it } from "vitest";

import { rotulo, ROTULOS_STATUS_OCORRENCIA } from "./rotulos";

describe("rotulo", () => {
  it("traduz codigos conhecidos", () => {
    expect(rotulo("statusOcorrencia", "ENVIADA")).toBe("Enviada");
    expect(rotulo("statusOcorrencia", "AGUARDANDO_MANIFESTACAO")).toBe(
      "Aguardando manifestação",
    );
    expect(rotulo("statusProcesso", "PENDENTE")).toBe("Aguardando análise");
    expect(rotulo("tipoOcorrencia", "DISCIPLINAR")).toBe("Disciplinar");
    expect(rotulo("tipoOcorrencia", "FALTA_ESCOLAR")).toBe("Falta escolar");
    expect(rotulo("statusSindicancia", "EM_ANDAMENTO")).toBe("Em andamento");
  });

  it("o mesmo codigo muda conforme o tipo", () => {
    expect(rotulo("statusReconsideracao", "PENDENTE")).toBe("Aguardando decisão");
    expect(rotulo("statusProcesso", "ARQUIVADO")).toBe("Arquivado");
  });

  it("codigo desconhecido vira texto legivel, sem sublinhado", () => {
    expect(rotulo("statusOcorrencia", "EM_REVISAO")).toBe("Em revisao");
  });

  it("vazio ou nulo vira traco", () => {
    expect(rotulo("statusOcorrencia", null)).toBe("-");
    expect(rotulo("statusOcorrencia", undefined)).toBe("-");
    expect(rotulo("statusOcorrencia", "")).toBe("-");
  });

  it("nenhum rotulo conhecido contem sublinhado ou fica em caixa alta", () => {
    for (const texto of Object.values(ROTULOS_STATUS_OCORRENCIA)) {
      expect(texto).not.toMatch(/_/);
      expect(texto).not.toBe(texto.toUpperCase());
    }
  });
});
